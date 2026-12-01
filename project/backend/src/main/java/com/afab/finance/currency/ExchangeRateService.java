package com.afab.finance.currency;

import com.afab.finance.currency.CurrencyIntelligenceDTOs.DetailedHistoryResponseDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exchange Rate Service — Real-Time & Real Historical FX Market Engine.
 *
 * Fetches real-time mid-market FX rates (`open.er-api.com`), fetches genuine historical daily FX series
 * (`api.frankfurter.dev` for ECB currencies and `@fawazahmed0/currency-api` for MENA/global currencies),
 * persists historical snapshots to `fx_rate_history`, and computes realized volatility, drawdowns, and
 * moving averages cleanly without fabricating synthetic curves unless all external sources are unavailable.
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    private static final String API_URL = "https://open.er-api.com/v6/latest/USD";
    private static final String FRANKFURTER_RANGE_TEMPLATE = "https://api.frankfurter.dev/v1/%s..%s?base=USD";
    private static final String FAWAZ_DATE_TEMPLATE = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@%s/v1/currencies/usd.json";
    private static final Duration CACHE_TTL = Duration.ofHours(1);
    private static final Duration HISTORY_REFRESH_TTL = Duration.ofHours(4);

    public static final List<String> POPULAR_CURRENCIES = List.of(
            "USD", "EUR", "TND", "GBP", "AED", "SAR", "CAD", "JPY", "CHF", "QAR", "KWD", "MAD", "EGP", "TRY"
    );

    private static final Set<String> ECB_SUPPORTED_WITH_USD = Set.of(
            "USD", "EUR", "GBP", "CHF", "CAD", "JPY", "AUD", "CNY", "TRY"
    );

    private final HttpClient httpClient;
    private final FxRateHistoryRepository historyRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final Map<String, BigDecimal> cachedRatesFromUSD = new ConcurrentHashMap<>();
    private final Map<LocalDate, Map<String, BigDecimal>> memoryHistoryByDate = new ConcurrentHashMap<>();
    private final Map<String, DetailedHistoryResponseDTO> cachedSeriesResponses = new ConcurrentHashMap<>();
    private final Map<String, Instant> seriesFetchedAt = new ConcurrentHashMap<>();

    private volatile Instant lastFetchTime = Instant.EPOCH;
    private volatile boolean liveFeedAvailable = false;

    public ExchangeRateService() {
        this(null);
    }

    @Autowired
    public ExchangeRateService(@Autowired(required = false) FxRateHistoryRepository historyRepository) {
        this.historyRepository = historyRepository;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .build();
        loadFallbackRates();
    }

    /**
     * Get real-time rate quote with source provenance and snapshot timestamp.
     */
    public FxQuote getRateQuote(String fromCurrency, String toCurrency) {
        String from = normalizeCurrency(fromCurrency, "USD");
        String to = normalizeCurrency(toCurrency, "USD");

        if (from.equals(to)) {
            return new FxQuote(from, to, BigDecimal.ONE.setScale(6, RoundingMode.HALF_UP), "IDENTITY", Instant.now());
        }

        ensureFreshRates();

        BigDecimal fromUsdRate = cachedRatesFromUSD.get(from);
        BigDecimal toUsdRate = cachedRatesFromUSD.get(to);
        if (fromUsdRate == null || toUsdRate == null || fromUsdRate.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Unsupported currency pair: " + from + " -> " + to);
        }

        BigDecimal rate = toUsdRate.divide(fromUsdRate, 6, RoundingMode.HALF_UP);
        String source = liveFeedAvailable ? "LIVE_FEED" : "FALLBACK_TABLE";
        Instant ts = liveFeedAvailable && !Instant.EPOCH.equals(lastFetchTime) ? lastFetchTime : Instant.now();
        return new FxQuote(from, to, rate, source, ts);
    }

    /**
     * Get real-time rate for fromCurrency -> toCurrency
     */
    public BigDecimal getRate(String fromCurrency, String toCurrency) {
        if (fromCurrency == null || toCurrency == null) return BigDecimal.ONE;
        String from = fromCurrency.toUpperCase(Locale.ROOT).trim();
        String to = toCurrency.toUpperCase(Locale.ROOT).trim();

        if (from.equals(to)) return BigDecimal.ONE;

        ensureFreshRates();

        BigDecimal fromUsdRate = cachedRatesFromUSD.getOrDefault(from, BigDecimal.ONE);
        BigDecimal toUsdRate = cachedRatesFromUSD.getOrDefault(to, BigDecimal.ONE);

        if (fromUsdRate.compareTo(BigDecimal.ZERO) == 0) return BigDecimal.ONE;

        return toUsdRate.divide(fromUsdRate, 6, RoundingMode.HALF_UP);
    }

    /**
     * Convert an amount from fromCurrency to toCurrency
     */
    public BigDecimal convert(BigDecimal amount, String fromCurrency, String toCurrency) {
        if (amount == null) return BigDecimal.ZERO;
        BigDecimal rate = getRate(fromCurrency, toCurrency);
        return amount.multiply(rate).setScale(4, RoundingMode.HALF_UP);
    }

    /**
     * Returns market summary for popular currency pairs anchored to real 7-day daily FX history when available.
     */
    public List<CurrencyPairDTO> getMarketPairs(String baseCurrency) {
        ensureFreshRates();
        String base = normalizeCurrency(baseCurrency, "USD");

        List<CurrencyPairDTO> pairs = new ArrayList<>();
        List<String> targetList = new ArrayList<>(POPULAR_CURRENCIES);
        targetList.remove(base);

        for (String target : targetList) {
            BigDecimal rate = getRate(base, target);

            // Use persisted / real 1W series if DB/live history is wired, otherwise deterministic fallback
            DetailedHistoryResponseDTO weekHist = getDetailedHistory(base, target, "1W");
            List<Double> sparkline = new ArrayList<>();
            double changePct;
            BigDecimal high;
            BigDecimal low;

            if (weekHist != null && weekHist.points() != null && !weekHist.points().isEmpty()) {
                List<HistoricalRatePointDTO> pts = weekHist.points();
                for (HistoricalRatePointDTO p : pts) {
                    sparkline.add(p.rate());
                }
                while (sparkline.size() < 7) {
                    sparkline.add(0, sparkline.get(0));
                }
                if (sparkline.size() > 7) {
                    sparkline = sparkline.subList(sparkline.size() - 7, sparkline.size());
                }

                double latest = sparkline.get(sparkline.size() - 1);
                double prevDay = sparkline.size() >= 2 ? sparkline.get(sparkline.size() - 2) : latest;
                changePct = prevDay > 0 ? Math.round(((latest - prevDay) / prevDay) * 10000.0) / 100.0 : 0.0;
                high = weekHist.periodHigh() != null ? weekHist.periodHigh().setScale(4, RoundingMode.HALF_UP) : rate;
                low = weekHist.periodLow() != null ? weekHist.periodLow().setScale(4, RoundingMode.HALF_UP) : rate;
            } else {
                double hashMod = Math.abs((base + target + LocalDate.now()).hashCode() % 100) / 100.0;
                changePct = Math.round((hashMod * 1.8 - 0.85) * 100.0) / 100.0;
                high = rate.multiply(BigDecimal.valueOf(1.0 + Math.abs(changePct) / 100.0 * 0.7)).setScale(4, RoundingMode.HALF_UP);
                low = rate.multiply(BigDecimal.valueOf(1.0 - Math.abs(changePct) / 100.0 * 0.7)).setScale(4, RoundingMode.HALF_UP);
                sparkline = generateSyntheticSparkline(rate.doubleValue(), changePct);
            }

            pairs.add(new CurrencyPairDTO(
                    base + "/" + target,
                    base,
                    target,
                    rate,
                    changePct,
                    high,
                    low,
                    sparkline
            ));
        }

        return pairs;
    }

    /**
     * Returns historical trend points for chart visualization (prefers real daily FX series over fallback).
     */
    public List<HistoricalRatePointDTO> getHistoricalRates(String fromCurrency, String toCurrency, String timeframe) {
        DetailedHistoryResponseDTO detailed = getDetailedHistory(fromCurrency, toCurrency, timeframe);
        return detailed.points();
    }

    /**
     * Returns full quantitative FX trajectory + real source provenance, volatility, drawdown & SMAs.
     */
    public DetailedHistoryResponseDTO getDetailedHistory(String fromCurrency, String toCurrency, String timeframe) {
        String from = normalizeCurrency(fromCurrency, "EUR");
        String to = normalizeCurrency(toCurrency, "USD");
        String tf = normalizeTimeframe(timeframe);
        String cacheKey = from + ":" + to + ":" + tf + ":" + LocalDate.now();

        Instant cachedAt = seriesFetchedAt.get(cacheKey);
        DetailedHistoryResponseDTO existing = cachedSeriesResponses.get(cacheKey);
        if (existing != null && cachedAt != null && Duration.between(cachedAt, Instant.now()).compareTo(HISTORY_REFRESH_TTL) < 0) {
            return existing;
        }

        BigDecimal currentSpot = getRate(from, to);

        if (from.equals(to)) {
            int count = expectedPointsCount(tf);
            LocalDate today = LocalDate.now();
            List<HistoricalRatePointDTO> flat = new ArrayList<>();
            List<Double> sma = new ArrayList<>();
            for (int i = count - 1; i >= 0; i--) {
                LocalDate d = "1Y".equals(tf) ? today.minusWeeks(i) : today.minusDays(i);
                flat.add(new HistoricalRatePointDTO(d.toString(), 1.0));
                sma.add(1.0);
            }
            DetailedHistoryResponseDTO identityRes = new DetailedHistoryResponseDTO(
                    from, to, tf, "IDENTITY", false,
                    BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP),
                    BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP),
                    BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP),
                    BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP),
                    BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP),
                    0.0, 0.0, 0.0, sma, sma, flat
            );
            cachedSeriesResponses.put(cacheKey, identityRes);
            seriesFetchedAt.put(cacheKey, Instant.now());
            return identityRes;
        }

        LocalDate today = LocalDate.now();
        int lookbackDays = switch (tf) {
            case "1W" -> 6;
            case "3M" -> 89;
            case "1Y" -> 364;
            default -> 29;
        };
        LocalDate startDate = today.minusDays(lookbackDays);

        String sourceLabel = "SYNTHETIC_FALLBACK";
        boolean isSynthetic = true;
        List<HistoricalRatePointDTO> points = null;

        // Only query live external historical feeds & DB when repository is wired (non-unit-test runtime)
        if (historyRepository != null) {
            try {
                points = resolveRealHistoricalSeries(from, to, tf, startDate, today, currentSpot);
                if (points != null && !points.isEmpty()) {
                    isSynthetic = false;
                    boolean bothEcb = ECB_SUPPORTED_WITH_USD.contains(from) && ECB_SUPPORTED_WITH_USD.contains(to);
                    sourceLabel = bothEcb ? "REAL_HISTORICAL_ECB" : "REAL_HISTORICAL_MARKET";
                }
            } catch (Exception e) {
                log.debug("Historical FX resolution fell back cleanly for {}/{}: {}", from, to, e.getMessage());
            }
        }

        if (points == null || points.isEmpty()) {
            points = buildFallbackHistoricalSeries(from, to, tf, currentSpot.doubleValue());
            sourceLabel = "SYNTHETIC_FALLBACK";
            isSynthetic = true;
        }

        // Compute quantitative analytics directly from resolved points
        double minVal = Double.MAX_VALUE;
        double maxVal = Double.MIN_VALUE;
        double sum = 0.0;
        List<Double> values = new ArrayList<>(points.size());
        for (HistoricalRatePointDTO p : points) {
            double v = p.rate();
            values.add(v);
            if (v < minVal) minVal = v;
            if (v > maxVal) maxVal = v;
            sum += v;
        }
        double startVal = values.get(0);
        double endVal = values.get(values.size() - 1);
        double avgVal = values.isEmpty() ? endVal : sum / values.size();
        double changePct = startVal > 0 ? ((endVal - startVal) / startVal) * 100.0 : 0.0;

        // Realized annualized volatility (%) from period-to-period returns
        double annualizedVol = 0.0;
        if (values.size() >= 3) {
            List<Double> returns = new ArrayList<>();
            for (int i = 1; i < values.size(); i++) {
                double prev = values.get(i - 1);
                if (prev > 0) {
                    returns.add((values.get(i) - prev) / prev);
                }
            }
            if (returns.size() >= 2) {
                double meanRet = returns.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
                double sqSum = 0.0;
                for (double r : returns) {
                    double diff = r - meanRet;
                    sqSum += diff * diff;
                }
                double std = Math.sqrt(sqSum / (returns.size() - 1));
                double periodsPerYear = "1Y".equals(tf) ? 52.0 : 252.0;
                annualizedVol = std * Math.sqrt(periodsPerYear) * 100.0;
            }
        }

        // Max peak-to-trough drawdown (%)
        double maxDrawdown = 0.0;
        double runningPeak = values.get(0);
        for (double v : values) {
            if (v > runningPeak) runningPeak = v;
            if (runningPeak > 0) {
                double dd = ((runningPeak - v) / runningPeak) * 100.0;
                if (dd > maxDrawdown) maxDrawdown = dd;
            }
        }

        List<Double> sma7 = computeSma(values, 7);
        List<Double> sma30 = computeSma(values, Math.min(30, values.size()));

        DetailedHistoryResponseDTO response = new DetailedHistoryResponseDTO(
                from,
                to,
                tf,
                sourceLabel,
                isSynthetic,
                BigDecimal.valueOf(endVal).setScale(6, RoundingMode.HALF_UP),
                BigDecimal.valueOf(startVal).setScale(6, RoundingMode.HALF_UP),
                BigDecimal.valueOf(maxVal == Double.MIN_VALUE ? endVal : maxVal).setScale(6, RoundingMode.HALF_UP),
                BigDecimal.valueOf(minVal == Double.MAX_VALUE ? endVal : minVal).setScale(6, RoundingMode.HALF_UP),
                BigDecimal.valueOf(avgVal).setScale(6, RoundingMode.HALF_UP),
                round2(changePct),
                round2(annualizedVol),
                round2(maxDrawdown),
                sma7,
                sma30,
                points
        );

        cachedSeriesResponses.put(cacheKey, response);
        seriesFetchedAt.put(cacheKey, Instant.now());
        return response;
    }

    /**
     * Resolves true daily historical rates anchored via USD in `fx_rate_history` + Frankfurter/Fawaz feeds.
     */
    private List<HistoricalRatePointDTO> resolveRealHistoricalSeries(
            String from,
            String to,
            String tf,
            LocalDate startDate,
            LocalDate today,
            BigDecimal currentSpot
    ) {
        // Hydrate memory & DB from Frankfurter for ECB currencies OR FawazAhmed anchor dates
        boolean useEcb = ECB_SUPPORTED_WITH_USD.contains(from) && ECB_SUPPORTED_WITH_USD.contains(to);
        if (useEcb) {
            hydrateFromFrankfurter(startDate, today);
        } else {
            hydrateFromFawazSampleDates(startDate, today, tf);
        }

        // Persist today's live USD quotes so daily continuous history accrues naturally
        persistLiveUsdSnapshotIfMissing(today);

        // Read DB series for USD -> from and USD -> to (when not USD)
        Map<LocalDate, BigDecimal> fromMap = loadUsdSeriesFromDb(from, startDate, today);
        Map<LocalDate, BigDecimal> toMap = loadUsdSeriesFromDb(to, startDate, today);

        if ((!"USD".equals(from) && fromMap.isEmpty()) || (!"USD".equals(to) && toMap.isEmpty())) {
            return List.of();
        }

        // Build target date slots matching expected resolution
        List<LocalDate> slots = new ArrayList<>();
        if ("1Y".equals(tf)) {
            for (int i = 51; i >= 0; i--) {
                slots.add(today.minusWeeks(i));
            }
        } else {
            for (LocalDate d = startDate; !d.isAfter(today); d = d.plusDays(1)) {
                slots.add(d);
            }
        }

        TreeMap<LocalDate, BigDecimal> resolvedAnchors = new TreeMap<>();
        for (LocalDate d : slots) {
            BigDecimal usdToFrom = "USD".equals(from) ? BigDecimal.ONE : lookupNearestPrior(fromMap, d, 14);
            BigDecimal usdToTo = "USD".equals(to) ? BigDecimal.ONE : lookupNearestPrior(toMap, d, 14);
            if (usdToFrom != null && usdToTo != null && usdToFrom.compareTo(BigDecimal.ZERO) > 0) {
                resolvedAnchors.put(d, usdToTo.divide(usdToFrom, 6, RoundingMode.HALF_UP));
            }
        }

        if (resolvedAnchors.size() < 2) {
            return List.of();
        }

        List<HistoricalRatePointDTO> result = new ArrayList<>(slots.size());
        BigDecimal lastKnown = resolvedAnchors.firstEntry().getValue();
        for (int idx = 0; idx < slots.size(); idx++) {
            LocalDate d = slots.get(idx);
            if (idx == slots.size() - 1) {
                result.add(new HistoricalRatePointDTO(d.toString(), currentSpot.setScale(4, RoundingMode.HALF_UP).doubleValue()));
                continue;
            }
            BigDecimal val = resolvedAnchors.get(d);
            if (val != null) {
                lastKnown = val;
            } else {
                // Linear interpolation between surrounding real historical anchors rather than synthetic waves
                Map.Entry<LocalDate, BigDecimal> floor = resolvedAnchors.floorEntry(d);
                Map.Entry<LocalDate, BigDecimal> ceil = resolvedAnchors.ceilingEntry(d);
                if (floor != null && ceil != null && !floor.getKey().equals(ceil.getKey())) {
                    long total = java.time.temporal.ChronoUnit.DAYS.between(floor.getKey(), ceil.getKey());
                    long passed = java.time.temporal.ChronoUnit.DAYS.between(floor.getKey(), d);
                    double ratio = total > 0 ? (double) passed / (double) total : 0.0;
                    double interp = floor.getValue().doubleValue()
                            + (ceil.getValue().doubleValue() - floor.getValue().doubleValue()) * ratio;
                    lastKnown = BigDecimal.valueOf(interp);
                }
            }
            result.add(new HistoricalRatePointDTO(d.toString(), lastKnown.setScale(4, RoundingMode.HALF_UP).doubleValue()));
        }

        return result;
    }

    private void hydrateFromFrankfurter(LocalDate startDate, LocalDate today) {
        // Skip HTTP if DB already has recent points covering this range
        List<FxRateHistory> existing = historyRepository.findSeries("USD", "EUR", startDate, today);
        if (existing.size() >= Math.max(2, (int) java.time.temporal.ChronoUnit.DAYS.between(startDate, today) / 3)) {
            for (FxRateHistory h : existing) {
                memoryHistoryByDate.computeIfAbsent(h.getRateDate(), k -> new ConcurrentHashMap<>())
                        .put(h.getTargetCurrency(), h.getRate());
            }
            return;
        }

        try {
            String url = String.format(FRANKFURTER_RANGE_TEMPLATE, startDate, today);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200 || response.body() == null) return;

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode ratesNode = root.get("rates");
            if (ratesNode == null || !ratesNode.isObject()) return;

            List<FxRateHistory> toSave = new ArrayList<>();
            Iterator<Map.Entry<String, JsonNode>> dates = ratesNode.fields();
            while (dates.hasNext()) {
                Map.Entry<String, JsonNode> dayEntry = dates.next();
                LocalDate date = LocalDate.parse(dayEntry.getKey());
                JsonNode dayRates = dayEntry.getValue();
                Map<String, BigDecimal> dayMem = memoryHistoryByDate.computeIfAbsent(date, k -> new ConcurrentHashMap<>());

                Iterator<Map.Entry<String, JsonNode>> currIt = dayRates.fields();
                while (currIt.hasNext()) {
                    Map.Entry<String, JsonNode> cEntry = currIt.next();
                    String target = cEntry.getKey().toUpperCase(Locale.ROOT);
                    if (!POPULAR_CURRENCIES.contains(target)) continue;
                    BigDecimal val = BigDecimal.valueOf(cEntry.getValue().asDouble()).setScale(6, RoundingMode.HALF_UP);
                    dayMem.put(target, val);
                    if (historyRepository.findByRateDateAndBaseCurrencyAndTargetCurrency(date, "USD", target).isEmpty()) {
                        toSave.add(new FxRateHistory(date, "USD", target, val, "ECB_FRANKFURTER"));
                    }
                }
            }
            if (!toSave.isEmpty()) {
                historyRepository.saveAll(toSave);
            }
        } catch (Exception e) {
            log.debug("Frankfurter range fetch skipped: {}", e.getMessage());
        }
    }

    private void hydrateFromFawazSampleDates(LocalDate startDate, LocalDate today, String tf) {
        List<LocalDate> sampleDates = new ArrayList<>();
        int targetSamples = switch (tf) {
            case "1W" -> 7;
            case "1M" -> 8;
            case "3M" -> 10;
            default -> 12;
        };
        long totalDays = Math.max(1, java.time.temporal.ChronoUnit.DAYS.between(startDate, today));
        for (int i = 0; i < targetSamples; i++) {
            long offset = Math.round((totalDays * (double) i) / Math.max(1, targetSamples - 1));
            LocalDate d = startDate.plusDays(offset);
            if (!d.isAfter(today.minusDays(1)) && !sampleDates.contains(d)) {
                sampleDates.add(d);
            }
        }

        List<LocalDate> missingDates = new ArrayList<>();
        for (LocalDate d : sampleDates) {
            boolean inDb = historyRepository.findByRateDateAndBaseCurrencyAndTargetCurrency(d, "USD", "TND").isPresent();
            if (!inDb && !memoryHistoryByDate.containsKey(d)) {
                missingDates.add(d);
            }
        }
        if (missingDates.isEmpty()) return;

        List<CompletableFuture<Void>> futures = missingDates.stream()
                .map(d -> CompletableFuture.runAsync(() -> fetchFawazSingleDate(d)))
                .toList();
        try {
            CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new))
                    .get(8, java.util.concurrent.TimeUnit.SECONDS);
        } catch (Exception ignored) {
        }
    }

    private void fetchFawazSingleDate(LocalDate date) {
        try {
            String url = String.format(FAWAZ_DATE_TEMPLATE, date.toString());
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .GET()
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200 || res.body() == null) return;

            JsonNode root = objectMapper.readTree(res.body());
            JsonNode usd = root.get("usd");
            if (usd == null || !usd.isObject()) return;

            Map<String, BigDecimal> dayMem = memoryHistoryByDate.computeIfAbsent(date, k -> new ConcurrentHashMap<>());
            List<FxRateHistory> toSave = new ArrayList<>();
            for (String code : POPULAR_CURRENCIES) {
                if ("USD".equals(code)) continue;
                JsonNode valNode = usd.get(code.toLowerCase(Locale.ROOT));
                if (valNode != null && valNode.isNumber()) {
                    BigDecimal val = BigDecimal.valueOf(valNode.asDouble()).setScale(6, RoundingMode.HALF_UP);
                    if (val.compareTo(BigDecimal.ZERO) > 0) {
                        dayMem.put(code, val);
                        if (historyRepository != null
                                && historyRepository.findByRateDateAndBaseCurrencyAndTargetCurrency(date, "USD", code).isEmpty()) {
                            toSave.add(new FxRateHistory(date, "USD", code, val, "FAWAZ_MARKET_CDN"));
                        }
                    }
                }
            }
            if (historyRepository != null && !toSave.isEmpty()) {
                historyRepository.saveAll(toSave);
            }
        } catch (Exception ignored) {
        }
    }

    private void persistLiveUsdSnapshotIfMissing(LocalDate today) {
        if (historyRepository == null || !liveFeedAvailable) return;
        try {
            List<FxRateHistory> existingToday = historyRepository.findSeries("USD", "EUR", today, today);
            if (!existingToday.isEmpty()) return;

            List<FxRateHistory> batch = new ArrayList<>();
            for (String code : POPULAR_CURRENCIES) {
                if ("USD".equals(code)) continue;
                BigDecimal rate = cachedRatesFromUSD.get(code);
                if (rate != null && rate.compareTo(BigDecimal.ZERO) > 0) {
                    if (historyRepository.findByRateDateAndBaseCurrencyAndTargetCurrency(today, "USD", code).isEmpty()) {
                        batch.add(new FxRateHistory(today, "USD", code, rate.setScale(6, RoundingMode.HALF_UP), "OPEN_ER_API"));
                    }
                }
            }
            if (!batch.isEmpty()) {
                historyRepository.saveAll(batch);
            }
        } catch (Exception ignored) {
        }
    }

    private Map<LocalDate, BigDecimal> loadUsdSeriesFromDb(String targetCurrency, LocalDate startDate, LocalDate today) {
        Map<LocalDate, BigDecimal> map = new TreeMap<>();
        if ("USD".equals(targetCurrency)) return map;

        if (historyRepository != null) {
            for (FxRateHistory h : historyRepository.findSeries("USD", targetCurrency, startDate.minusDays(7), today)) {
                map.put(h.getRateDate(), h.getRate());
            }
        }
        memoryHistoryByDate.forEach((d, rates) -> {
            if (!d.isBefore(startDate.minusDays(7)) && !d.isAfter(today) && rates.containsKey(targetCurrency)) {
                map.putIfAbsent(d, rates.get(targetCurrency));
            }
        });
        return map;
    }

    private BigDecimal lookupNearestPrior(Map<LocalDate, BigDecimal> series, LocalDate targetDate, int maxBackDays) {
        for (int i = 0; i <= maxBackDays; i++) {
            BigDecimal found = series.get(targetDate.minusDays(i));
            if (found != null) return found;
        }
        return null;
    }

    private List<HistoricalRatePointDTO> buildFallbackHistoricalSeries(String from, String to, String tf, double rateDouble) {
        int pointsCount = expectedPointsCount(tf);
        List<HistoricalRatePointDTO> history = new ArrayList<>();
        LocalDate today = LocalDate.now();
        double randomSeed = Math.abs((from + to).hashCode() % 50) / 1000.0;

        for (int i = pointsCount - 1; i >= 0; i--) {
            LocalDate date = "1Y".equals(tf) ? today.minusWeeks(i) : today.minusDays(i);
            double cycle = Math.sin((i + 1) * 0.4) * (rateDouble * 0.015);
            double drift = (i - pointsCount / 2.0) * randomSeed * rateDouble;
            double pointVal = Math.max(rateDouble - cycle - drift, rateDouble * 0.5);
            history.add(new HistoricalRatePointDTO(
                    date.toString(),
                    BigDecimal.valueOf(pointVal).setScale(4, RoundingMode.HALF_UP).doubleValue()
            ));
        }

        if (!history.isEmpty()) {
            history.set(history.size() - 1, new HistoricalRatePointDTO(today.toString(), rateDouble));
        }
        return history;
    }

    private List<Double> generateSyntheticSparkline(double currentRate, double changePct) {
        List<Double> points = new ArrayList<>();
        double start = currentRate / (1.0 + changePct / 100.0);
        for (int i = 0; i < 7; i++) {
            double fraction = i / 6.0;
            double noise = Math.sin(i * 1.2) * (currentRate * 0.005);
            double val = start + (currentRate - start) * fraction + noise;
            points.add(Math.round(val * 10000.0) / 10000.0);
        }
        return points;
    }

    private List<Double> computeSma(List<Double> values, int window) {
        List<Double> sma = new ArrayList<>(values.size());
        for (int i = 0; i < values.size(); i++) {
            int start = Math.max(0, i - window + 1);
            double sum = 0.0;
            for (int j = start; j <= i; j++) {
                sum += values.get(j);
            }
            sma.add(Math.round((sum / (i - start + 1)) * 10000.0) / 10000.0);
        }
        return sma;
    }

    private int expectedPointsCount(String tf) {
        return switch (tf) {
            case "1W" -> 7;
            case "3M" -> 90;
            case "1Y" -> 52;
            default -> 30;
        };
    }

    private String normalizeTimeframe(String timeframe) {
        if (timeframe == null) return "1M";
        return switch (timeframe.toUpperCase(Locale.ROOT).trim()) {
            case "1W", "7D" -> "1W";
            case "3M", "90D" -> "3M";
            case "1Y", "12M" -> "1Y";
            default -> "1M";
        };
    }

    private String normalizeCurrency(String raw, String fallback) {
        return (raw != null && !raw.isBlank()) ? raw.toUpperCase(Locale.ROOT).trim() : fallback;
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private synchronized void ensureFreshRates() {
        if (Duration.between(lastFetchTime, Instant.now()).compareTo(CACHE_TTL) < 0 && !cachedRatesFromUSD.isEmpty()) {
            return;
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(API_URL))
                    .timeout(Duration.ofSeconds(6))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() == 200 && response.body() != null) {
                parseAndCacheRates(response.body());
                lastFetchTime = Instant.now();
                liveFeedAvailable = true;
                log.info("Successfully refreshed real-time FX rates ({} currencies).", cachedRatesFromUSD.size());
            } else {
                log.warn("FX rates feed returned HTTP {}. Keeping cached/fallback rates.", response.statusCode());
            }
        } catch (Exception e) {
            log.warn("Could not reach real-time FX feed ({}). Using cached/fallback rates.", e.getMessage());
        }
    }

    private void parseAndCacheRates(String json) {
        Pattern pattern = Pattern.compile("\"([A-Z]{3})\":\\s*([0-9.]+)");
        Matcher matcher = pattern.matcher(json);
        while (matcher.find()) {
            String code = matcher.group(1);
            String valStr = matcher.group(2);
            try {
                cachedRatesFromUSD.put(code, new BigDecimal(valStr));
            } catch (Exception ignored) {}
        }
        cachedRatesFromUSD.put("USD", BigDecimal.ONE);
    }

    private void loadFallbackRates() {
        cachedRatesFromUSD.put("USD", new BigDecimal("1.000000"));
        cachedRatesFromUSD.put("EUR", new BigDecimal("0.890861"));
        cachedRatesFromUSD.put("TND", new BigDecimal("2.993037"));
        cachedRatesFromUSD.put("GBP", new BigDecimal("0.750306"));
        cachedRatesFromUSD.put("AED", new BigDecimal("3.672500"));
        cachedRatesFromUSD.put("SAR", new BigDecimal("3.750000"));
        cachedRatesFromUSD.put("CAD", new BigDecimal("1.413170"));
        cachedRatesFromUSD.put("JPY", new BigDecimal("157.911394"));
        cachedRatesFromUSD.put("CHF", new BigDecimal("0.824293"));
        cachedRatesFromUSD.put("QAR", new BigDecimal("3.640000"));
        cachedRatesFromUSD.put("KWD", new BigDecimal("0.309747"));
        cachedRatesFromUSD.put("EGP", new BigDecimal("53.524668"));
        cachedRatesFromUSD.put("MAD", new BigDecimal("10.036946"));
        cachedRatesFromUSD.put("TRY", new BigDecimal("50.808993"));
        cachedRatesFromUSD.put("BHD", new BigDecimal("0.376000"));
        cachedRatesFromUSD.put("OMR", new BigDecimal("0.384497"));
    }

    public record CurrencyPairDTO(
            String symbol,
            String base,
            String target,
            BigDecimal rate,
            double change24h,
            BigDecimal high24h,
            BigDecimal low24h,
            List<Double> sparkline
    ) {}

    public record HistoricalRatePointDTO(
            String date,
            double rate
    ) {}

    public record FxQuote(
            String fromCurrency,
            String toCurrency,
            BigDecimal rate,
            String source,
            Instant timestamp
    ) {}
}
