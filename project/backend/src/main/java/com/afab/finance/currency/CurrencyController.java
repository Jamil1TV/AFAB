package com.afab.finance.currency;

import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.finance.currency.CurrencyConversionService.CurrencyChangePreviewDTO;
import com.afab.finance.currency.CurrencyConversionService.CurrencyChangeResultDTO;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.*;
import com.afab.finance.currency.ExchangeRateService.CurrencyPairDTO;
import com.afab.finance.currency.ExchangeRateService.HistoricalRatePointDTO;
import com.afab.user.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Currency Controller — Live FX Market Feeds, Historical Analytics,
 * Advanced Currency Intelligence, Custom Stress Tests, FX Alerts & Business Currency Migration.
 */
@RestController
@RequestMapping("/api/v1/currencies")
public class CurrencyController {

    private final ExchangeRateService exchangeRateService;
    private final CurrencyConversionService currencyConversionService;
    private final CurrentBusinessService currentBusinessService;
    private final CurrencyIntelligenceService currencyIntelligenceService;

    public CurrencyController(ExchangeRateService exchangeRateService,
                              CurrencyConversionService currencyConversionService,
                              CurrentBusinessService currentBusinessService) {
        this(exchangeRateService, currencyConversionService, currentBusinessService, null);
    }

    @Autowired
    public CurrencyController(ExchangeRateService exchangeRateService,
                              CurrencyConversionService currencyConversionService,
                              CurrentBusinessService currentBusinessService,
                              @Autowired(required = false) CurrencyIntelligenceService currencyIntelligenceService) {
        this.exchangeRateService = exchangeRateService;
        this.currencyConversionService = currencyConversionService;
        this.currentBusinessService = currentBusinessService;
        this.currencyIntelligenceService = currencyIntelligenceService;
    }

    /**
     * GET /api/v1/currencies/rates?base=USD — Live market pairs with 24h change & 7d sparklines
     */
    @GetMapping("/rates")
    public ResponseEntity<List<CurrencyPairDTO>> getMarketRates(
            Authentication authentication,
            @RequestParam(value = "base", required = false) String base
    ) {
        String baseCurrency = base;
        if (baseCurrency == null || baseCurrency.isBlank()) {
            if (authentication != null && authentication.isAuthenticated()) {
                try {
                    Business business = currentBusinessService.getCurrentBusiness(authentication.getName());
                    baseCurrency = business.getCurrency();
                } catch (ResourceNotFoundException ignored) {}
            }
        }
        if (baseCurrency == null || baseCurrency.isBlank()) {
            baseCurrency = "USD";
        }

        List<CurrencyPairDTO> pairs = exchangeRateService.getMarketPairs(baseCurrency);
        return ResponseEntity.ok(pairs);
    }

    /**
     * GET /api/v1/currencies/history?from=EUR&to=USD&timeframe=1M — Historical chart trajectory
     */
    @GetMapping("/history")
    public ResponseEntity<List<HistoricalRatePointDTO>> getHistoricalRates(
            @RequestParam(value = "from", defaultValue = "EUR") String from,
            @RequestParam(value = "to", defaultValue = "USD") String to,
            @RequestParam(value = "timeframe", defaultValue = "1M") String timeframe
    ) {
        List<HistoricalRatePointDTO> history = exchangeRateService.getHistoricalRates(from, to, timeframe);
        return ResponseEntity.ok(history);
    }

    /**
     * GET /api/v1/currencies/history/detailed?from=EUR&to=USD&timeframe=1M —
     * Real historical FX series with source provenance, annualized volatility, drawdown & SMAs.
     */
    @GetMapping("/history/detailed")
    public ResponseEntity<DetailedHistoryResponseDTO> getDetailedHistoricalRates(
            @RequestParam(value = "from", defaultValue = "EUR") String from,
            @RequestParam(value = "to", defaultValue = "USD") String to,
            @RequestParam(value = "timeframe", defaultValue = "1M") String timeframe
    ) {
        return ResponseEntity.ok(exchangeRateService.getDetailedHistory(from, to, timeframe));
    }

    /**
     * GET /api/v1/currencies/convert?from=EUR&to=USD&amount=100 — Real-time converter calculation
     */
    @GetMapping("/convert")
    public ResponseEntity<Map<String, Object>> convertCurrency(
            @RequestParam("from") String from,
            @RequestParam("to") String to,
            @RequestParam("amount") BigDecimal amount
    ) {
        BigDecimal rate = exchangeRateService.getRate(from, to);
        BigDecimal converted = exchangeRateService.convert(amount, from, to);

        return ResponseEntity.ok(Map.of(
                "from", from.toUpperCase(),
                "to", to.toUpperCase(),
                "amount", amount,
                "exchangeRate", rate,
                "convertedAmount", converted
        ));
    }

    /**
     * GET /api/v1/currencies/business/preview?newCurrency=USD — Preview changing business currency
     */
    @GetMapping("/business/preview")
    public ResponseEntity<CurrencyChangePreviewDTO> previewBusinessCurrencyChange(
            Authentication authentication,
            @RequestParam("newCurrency") String newCurrency
    ) {
        Business business = currentBusinessService.getCurrentBusiness(authentication.getName());
        CurrencyChangePreviewDTO preview = currencyConversionService.previewCurrencyChange(business, newCurrency);
        return ResponseEntity.ok(preview);
    }

    /**
     * POST /api/v1/currencies/business/change — Execute business currency change and convert transactions
     */
    @PostMapping("/business/change")
    public ResponseEntity<CurrencyChangeResultDTO> changeBusinessCurrency(
            Authentication authentication,
            @RequestBody ChangeCurrencyRequest request
    ) {
        User user = currentBusinessService.getCurrentUser(authentication.getName());
        Business business = currentBusinessService.requireAdminOrOwnerBusiness(authentication.getName());

        CurrencyChangeResultDTO result = currencyConversionService.changeBusinessCurrency(
                user,
                business,
                request.newCurrency(),
                request.convertExistingTransactions()
        );

        return ResponseEntity.ok(result);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Currency Intelligence & Server-Persisted FX Alerts
    // ═══════════════════════════════════════════════════════════════════════

    @GetMapping("/intelligence")
    public ResponseEntity<CurrencyIntelligenceResponseDTO> getIntelligence(
            Authentication authentication,
            @RequestParam(value = "lang", required = false) String lang,
            @RequestParam(value = "refreshAi", defaultValue = "false") boolean refreshAi,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.getIntelligence(
                authentication.getName(),
                resolveLang(lang, acceptLanguage),
                refreshAi
        ));
    }

    @PostMapping("/intelligence/stress-test")
    public ResponseEntity<FxStressTestResponseDTO> stressTest(
            Authentication authentication,
            @RequestBody FxStressTestRequest request,
            @RequestParam(value = "lang", required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.stressTest(
                authentication.getName(),
                request,
                resolveLang(lang, acceptLanguage)
        ));
    }

    @GetMapping("/intelligence/explain-transaction/{transactionId}")
    public ResponseEntity<TransactionFxExplanationDTO> explainTransactionFx(
            Authentication authentication,
            @PathVariable UUID transactionId,
            @RequestParam(value = "lang", required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.explainTransactionFx(
                authentication.getName(),
                transactionId,
                resolveLang(lang, acceptLanguage)
        ));
    }

    @GetMapping("/alerts")
    public ResponseEntity<List<FxAlertDTO>> listAlerts(Authentication authentication) {
        return ResponseEntity.ok(currencyIntelligenceService.listAlerts(authentication.getName()));
    }

    @PostMapping("/alerts")
    public ResponseEntity<FxAlertDTO> createAlert(
            Authentication authentication,
            @RequestBody CreateFxAlertRequest request
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.createAlert(authentication.getName(), request));
    }

    @PatchMapping("/alerts/{id}")
    public ResponseEntity<FxAlertDTO> toggleAlert(
            Authentication authentication,
            @PathVariable UUID id,
            @RequestBody ToggleAlertRequest request
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.toggleAlert(authentication.getName(), id, request.active()));
    }

    @DeleteMapping("/alerts/{id}")
    public ResponseEntity<Void> deleteAlert(
            Authentication authentication,
            @PathVariable UUID id
    ) {
        currencyIntelligenceService.deleteAlert(authentication.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/alerts/evaluate")
    public ResponseEntity<FxAlertEvaluationSummaryDTO> evaluateAlerts(
            Authentication authentication,
            @RequestParam(value = "lang", required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(currencyIntelligenceService.evaluateAlerts(
                authentication.getName(),
                resolveLang(lang, acceptLanguage)
        ));
    }

    private String resolveLang(String lang, String acceptLanguage) {
        return (lang != null && !lang.isBlank()) ? lang : acceptLanguage;
    }

    public record ChangeCurrencyRequest(
            String newCurrency,
            boolean convertExistingTransactions
    ) {}

    public record ToggleAlertRequest(boolean active) {}
}
