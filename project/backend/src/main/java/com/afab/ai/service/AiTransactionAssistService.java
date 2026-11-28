package com.afab.ai.service;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiTransactionParseRequest;
import com.afab.ai.dto.AiTransactionParseResponseDTO;
import com.afab.ai.dto.AiTransactionSuggestRequest;
import com.afab.ai.dto.AiTransactionSuggestResponseDTO;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayMessage;
import com.afab.ai.service.AiLanguageResolver.AiLanguage;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.domain.Category;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.CategoryRepository;
import com.afab.finance.repository.TransactionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Polyglot transaction parser (Derja / Arabizi / FR / AR / EN) & ambient zero-chat form suggester.
 * Strictly read-only: NEVER writes transactions to the database.
 */
@Service
public class AiTransactionAssistService {

    private static final Logger log = LoggerFactory.getLogger(AiTransactionAssistService.class);

    private static final Pattern ISO_DATE_PATTERN = Pattern.compile("\\b(20\\d{2}-\\d{2}-\\d{2})\\b");
    private static final Pattern SLASH_DATE_PATTERN = Pattern.compile("\\b(\\d{1,2})/(\\d{1,2})/(20\\d{2})\\b");
    private static final Pattern THOUSANDS_AMOUNT_PATTERN = Pattern.compile("\\b\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,4})?\\b");
    private static final Pattern COMMA_DECIMAL_PATTERN = Pattern.compile("\\b\\d+,\\d{1,3}(?!\\d)");
    private static final Pattern STANDARD_AMOUNT_PATTERN = Pattern.compile("\\b\\d+(?:\\.\\d{1,4})?\\b");

    private static final List<String> INCOME_TRIGGERS = List.of(
            "received", "earned", "income", "invoiced", "deposit", "sold", "revenue",
            "got paid", "salary", "refund from", "client paid", "payment from",
            "reçu", "recu", "encaissement", "encaissé", "encaisse", "facture payée", "facture payee", "vente",
            "استلمت", "إيراد", "ايراد", "دخل", "دفعة عميل", "قبضت", "مبيعات",
            "5allasni", "khalasni", "khallasni", "be3t", "bi3t", "dakhalt", "da5alt", "jenni flous"
    );

    private static final Map<String, List<String>> MULTILINGUAL_CATEGORY_KEYWORDS = Map.ofEntries(
            Map.entry("Fuel", List.of("essence", "mazout", "gasoil", "carburant", "fuel", "petrol", "total", "shell", "agil", "ola energy", "بنزين")),
            Map.entry("Utilities", List.of("steg", "sonede", "topnet", "ooredoo", "orange", "tunisie telecom", "electricity", "water", "internet", "wifi", "gaz", "كهرباء", "ماء", "انترنت")),
            Map.entry("Software", List.of("figma", "github", "slack", "zoom", "adobe", "google", "notion", "linear", "jira", "subscription", "saas", "chatgpt", "claude")),
            Map.entry("Hosting", List.of("aws", "cloud", "server", "digitalocean", "vercel", "hosting", "azure", "ovh", "hetzner")),
            Map.entry("Transport", List.of("livraison", "delivery", "transport", "taxi", "bolt", "indrive", "aramex", "dhl", "shipping", "freight", "توصيل", "نقل")),
            Map.entry("Rent", List.of("loyer", "rent", "kira", "kera", "bureau", "office lease", "إيجار", "كراء")),
            Map.entry("Salaries", List.of("salaire", "salary", "payroll", "paie", "chahriya", "شهري", "راتب", "رواتب")),
            Map.entry("Inventory", List.of("stock", "marchandise", "fournisseur", "supplier", "wholesale", "sel3a", "مخزون", "بضاعة")),
            Map.entry("Marketing", List.of("ads", "facebook", "meta", "google ads", "marketing", "promo", "tiktok", "instagram", "pub", "publicité", "إعلان", "تسويق")),
            Map.entry("Office Supplies", List.of("office", "desk", "paper", "stationery", "printer", "toner", "chaise", "مكتبية", "قرطاسية")),
            Map.entry("Meals", List.of("lunch", "dinner", "food", "restaurant", "coffee", "cafe", "café", "repas", "ftour", "مطعم", "غداء", "قهوة")),
            Map.entry("Sales", List.of("client", "customer", "project", "consulting", "service", "vente", "facture", "مشروع", "عميل"))
    );

    private final CurrentBusinessService currentBusinessService;
    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final BusinessMemoryRepository memoryRepository;
    private final AiLanguageResolver languageResolver;
    private final AiModelGateway modelGateway;
    private final AiProperties properties;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    public AiTransactionAssistService(
            CurrentBusinessService currentBusinessService,
            CategoryRepository categoryRepository,
            TransactionRepository transactionRepository,
            BusinessMemoryRepository memoryRepository
    ) {
        this(
                currentBusinessService, categoryRepository, transactionRepository,
                memoryRepository, new AiLanguageResolver(), null, null
        );
    }

    @Autowired
    public AiTransactionAssistService(
            CurrentBusinessService currentBusinessService,
            CategoryRepository categoryRepository,
            TransactionRepository transactionRepository,
            BusinessMemoryRepository memoryRepository,
            @Autowired(required = false) AiLanguageResolver languageResolver,
            @Autowired(required = false) AiModelGateway modelGateway,
            @Autowired(required = false) AiProperties properties
    ) {
        this.currentBusinessService = currentBusinessService;
        this.categoryRepository = categoryRepository;
        this.transactionRepository = transactionRepository;
        this.memoryRepository = memoryRepository;
        this.languageResolver = languageResolver != null ? languageResolver : new AiLanguageResolver();
        this.modelGateway = modelGateway;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public AiTransactionParseResponseDTO parse(String userEmail, AiTransactionParseRequest request) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        String defaultCurrency = business.getCurrency() != null && !business.getCurrency().isBlank()
                ? business.getCurrency().toUpperCase(Locale.ROOT)
                : "USD";

        String rawText = request.getText() != null ? request.getText().trim() : "";
        String lower = rawText.toLowerCase(Locale.ROOT);
        AiLanguage detectedLang = languageResolver.resolveLanguage(rawText, null, request.getLocale());

        String type = detectType(lower);
        AmountExtraction extracted = extractAmount(rawText);
        BigDecimal amount = extracted.amount();
        String currency = detectCurrency(rawText, lower, defaultCurrency);
        LocalDate txDate = detectDate(rawText, lower, LocalDate.now());
        String paymentMethod = detectPaymentMethod(lower);
        boolean taxDeductible = detectTaxDeductible(lower);
        String cleanDesc = cleanDescription(rawText, extracted.matchedToken());
        String parserSource = "DETERMINISTIC";

        // Optional Gemma 4 fallback only when deterministic extraction could not extract a positive amount
        if ((amount == null || amount.compareTo(BigDecimal.ZERO) <= 0)
                && Boolean.TRUE.equals(request.getAllowModelFallback())
                && modelGateway != null
                && properties != null
                && properties.isEnabled()
                && modelGateway.checkHealth(false).chatModelReady()) {
            AiTransactionParseResponseDTO llmDraft = tryModelParseFallback(
                    rawText, defaultCurrency, detectedLang, business
            );
            if (llmDraft != null) {
                return llmDraft;
            }
        }

        List<Category> categories = categoryRepository.findAllForBusiness(business.getId());
        SuggestionSignals signals = evaluateSignals(business, type, cleanDesc, amount, txDate, categories, taxDeductible);

        List<String> missingFields = new ArrayList<>();
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) missingFields.add("amount");
        if (cleanDesc.isBlank()) missingFields.add("description");
        if (signals.categoryId() == null) missingFields.add("category");

        String confidence = amount != null && amount.compareTo(BigDecimal.ZERO) > 0 && signals.categoryId() != null
                ? "HIGH"
                : amount != null && amount.compareTo(BigDecimal.ZERO) > 0
                ? "MEDIUM"
                : "LOW";

        return new AiTransactionParseResponseDTO(
                type,
                amount,
                currency,
                cleanDesc.isBlank() ? rawText : cleanDesc,
                txDate.toString(),
                paymentMethod,
                signals.categoryId(),
                signals.categoryName(),
                signals.categoryReason(),
                signals.taxDeductible(),
                confidence,
                parserSource,
                detectedLang.name(),
                missingFields,
                signals.duplicateWarning(),
                signals.outlierWarning()
        );
    }

    @Transactional(readOnly = true)
    public AiTransactionSuggestResponseDTO suggest(String userEmail, AiTransactionSuggestRequest request) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        String type = request.getType() != null && "INCOME".equalsIgnoreCase(request.getType().trim())
                ? "INCOME"
                : "EXPENSE";
        String description = request.getDescription() != null ? request.getDescription().trim() : "";
        LocalDate txDate = parseIsoDateOrDefault(request.getTransactionDate(), LocalDate.now());
        boolean inputTaxHint = detectTaxDeductible(description.toLowerCase(Locale.ROOT));

        List<Category> categories = categoryRepository.findAllForBusiness(business.getId());
        SuggestionSignals signals = evaluateSignals(
                business, type, description, request.getAmount(), txDate, categories, inputTaxHint
        );

        return new AiTransactionSuggestResponseDTO(
                signals.categoryId(),
                signals.categoryName(),
                signals.categoryReason(),
                signals.taxDeductible(),
                signals.duplicateWarning(),
                signals.outlierWarning()
        );
    }

    private SuggestionSignals evaluateSignals(
            Business business,
            String type,
            String description,
            BigDecimal amount,
            LocalDate txDate,
            List<Category> allCategories,
            boolean initialTaxDeductible
    ) {
        UUID bizId = business.getId();
        List<Category> scopedCategories = allCategories.stream()
                .filter(c -> c.getType() != null && c.getType().equalsIgnoreCase(type))
                .toList();

        UUID matchedCatId = null;
        String matchedCatName = null;
        String categoryReason = null;
        boolean taxDeductible = initialTaxDeductible;
        String descLower = description != null ? description.toLowerCase(Locale.ROOT) : "";

        // 1. Direct category name mention in description
        if (!descLower.isBlank()) {
            for (Category c : scopedCategories) {
                if (c.getName() != null && !c.getName().isBlank()
                        && descLower.contains(c.getName().trim().toLowerCase(Locale.ROOT))) {
                    matchedCatId = c.getId();
                    matchedCatName = c.getName();
                    categoryReason = "Matched category name";
                    break;
                }
            }
        }

        // 2. Approved Business Memory CATEGORIZATION_PREFERENCE / SUPPLIER_PATTERN
        if (matchedCatId == null && !descLower.isBlank()) {
            List<BusinessMemory> memories = memoryRepository.findByBusinessIdAndStatus(bizId, "APPROVED");
            for (BusinessMemory mem : memories) {
                if (!"CATEGORIZATION_PREFERENCE".equalsIgnoreCase(mem.getMemoryType())
                        && !"SUPPLIER_PATTERN".equalsIgnoreCase(mem.getMemoryType())) {
                    continue;
                }
                String combined = ((mem.getTitle() != null ? mem.getTitle() : "") + " "
                        + (mem.getContent() != null ? mem.getContent() : "")).toLowerCase(Locale.ROOT);
                AiCategoryLearningService.MerchantKey mk = AiCategoryLearningService.extractMerchantKey(description);
                boolean tokenHit = (mk != null && combined.contains(mk.normalized()))
                        || descMatchesAnyToken(descLower, combined);
                if (!tokenHit) continue;

                for (Category c : scopedCategories) {
                    if (c.getName() != null && combined.contains(c.getName().trim().toLowerCase(Locale.ROOT))) {
                        matchedCatId = c.getId();
                        matchedCatName = c.getName();
                        categoryReason = "Business Memory rule";
                        break;
                    }
                }
                if (matchedCatId != null) break;
            }
        }

        // 3. Past merchant categorization pattern in ledger
        if (matchedCatId == null && !descLower.isBlank()) {
            AiCategoryLearningService.MerchantKey mk = AiCategoryLearningService.extractMerchantKey(description);
            String searchToken = mk != null ? mk.searchToken() : firstMeaningfulWord(description);
            if (searchToken != null && searchToken.length() >= 3) {
                List<Transaction> past = transactionRepository.searchTransactionsWithCategory(
                        bizId, type, null, null, searchToken, PageRequest.of(0, 15)
                );
                Map<UUID, Long> counts = new HashMap<>();
                Map<UUID, Category> catLookup = new HashMap<>();
                long taxTrueCount = 0;
                for (Transaction t : past) {
                    if (t.getTaxDeductible()) taxTrueCount++;
                    if (t.getCategory() != null) {
                        counts.merge(t.getCategory().getId(), 1L, Long::sum);
                        catLookup.put(t.getCategory().getId(), t.getCategory());
                    }
                }
                if (taxTrueCount >= 2) taxDeductible = true;
                Optional<Map.Entry<UUID, Long>> top = counts.entrySet().stream()
                        .max(Map.Entry.comparingByValue());
                if (top.isPresent() && top.get().getValue() >= 1) {
                    Category winner = catLookup.get(top.get().getKey());
                    if (winner != null) {
                        matchedCatId = winner.getId();
                        matchedCatName = winner.getName();
                        categoryReason = "Used " + top.get().getValue() + "x for \"" + searchToken + "\"";
                    }
                }
            }
        }

        // 4. Multilingual SME keyword fallback (EN / FR / AR / Tunisian Derja / Arabizi)
        if (matchedCatId == null && !descLower.isBlank()) {
            for (Map.Entry<String, List<String>> entry : MULTILINGUAL_CATEGORY_KEYWORDS.entrySet()) {
                boolean hit = entry.getValue().stream().anyMatch(kw -> containsKeyword(descLower, kw));
                if (!hit) continue;
                String targetLower = entry.getKey().toLowerCase(Locale.ROOT);
                for (Category c : scopedCategories) {
                    String cName = c.getName() != null ? c.getName().toLowerCase(Locale.ROOT) : "";
                    if (cName.contains(targetLower) || entry.getValue().stream().anyMatch(cName::contains)) {
                        matchedCatId = c.getId();
                        matchedCatName = c.getName();
                        categoryReason = "Smart keyword match";
                        break;
                    }
                }
                if (matchedCatId != null) break;
            }
        }

        // 5. Duplicate check within +/- 3 days
        String duplicateWarning = null;
        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0 && description != null && !description.isBlank()) {
            LocalDate from = txDate.minusDays(3);
            LocalDate to = txDate.plusDays(3);
            List<Transaction> dups = transactionRepository.findPotentialDuplicates(
                    bizId, null, amount, description, from, to
            );
            if (!dups.isEmpty()) {
                Transaction first = dups.get(0);
                duplicateWarning = "Possible duplicate: " + first.getAmount().setScale(2, RoundingMode.HALF_UP)
                        + " (" + first.getTransactionDate() + ")";
            }
        }

        // 6. Outlier check against past category/type spend
        String outlierWarning = null;
        if ("EXPENSE".equals(type) && amount != null && amount.compareTo(new BigDecimal("50")) >= 0) {
            List<Transaction> recent = transactionRepository.searchTransactionsWithCategory(
                    bizId, "EXPENSE", txDate.minusDays(90), txDate, null, PageRequest.of(0, 40)
            );
            UUID filterCatId = matchedCatId;
            List<BigDecimal> samples = recent.stream()
                    .filter(t -> t.getAmount() != null && t.getAmount().compareTo(BigDecimal.ZERO) > 0)
                    .filter(t -> filterCatId == null || (t.getCategory() != null && filterCatId.equals(t.getCategory().getId())))
                    .map(Transaction::getAmount)
                    .toList();
            if (samples.size() >= 4) {
                BigDecimal sum = samples.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                BigDecimal avg = sum.divide(BigDecimal.valueOf(samples.size()), 2, RoundingMode.HALF_UP);
                if (avg.compareTo(BigDecimal.TEN) > 0
                        && amount.compareTo(avg.multiply(new BigDecimal("2.5"))) >= 0) {
                    outlierWarning = "Unusually high vs typical avg (" + avg.toPlainString() + ")";
                }
            }
        }

        return new SuggestionSignals(
                matchedCatId, matchedCatName, categoryReason, taxDeductible, duplicateWarning, outlierWarning
        );
    }

    private AiTransactionParseResponseDTO tryModelParseFallback(
            String rawText,
            String defaultCurrency,
            AiLanguage detectedLang,
            Business business
    ) {
        try {
            String system = """
                    Extract a transaction draft from the user's text in any language (English, French, Arabic, Tunisian Derja, Arabizi).
                    Return ONLY compact JSON with keys:
                    {"type":"EXPENSE|INCOME","amount":number|null,"currency":"3-letter code","description":"short clean merchant/title","transactionDate":"YYYY-MM-DD","paymentMethod":"CASH|CARD|CREDIT_CARD|BANK_TRANSFER|OTHER","taxDeductible":boolean}
                    Today is %s. Default currency is %s.
                    """.formatted(LocalDate.now(), defaultCurrency);

            GatewayChatRequest chatReq = new GatewayChatRequest(
                    properties.getChatModel(),
                    List.of(GatewayMessage.system(system), GatewayMessage.user(rawText)),
                    List.of(),
                    2048,
                    220,
                    false
            );
            GatewayChatResponse resp = modelGateway.chat(chatReq);
            String json = extractJsonObject(resp.content());
            if (json == null) return null;

            JsonNode node = objectMapper.readTree(json);
            String type = "INCOME".equalsIgnoreCase(node.path("type").asText()) ? "INCOME" : "EXPENSE";
            BigDecimal amount = node.hasNonNull("amount") && node.get("amount").isNumber()
                    ? node.get("amount").decimalValue()
                    : null;
            String curr = node.path("currency").asText(defaultCurrency).toUpperCase(Locale.ROOT);
            if (curr.length() != 3) curr = defaultCurrency;
            String desc = node.path("description").asText(rawText).trim();
            LocalDate date = parseIsoDateOrDefault(node.path("transactionDate").asText(), LocalDate.now());
            String pm = normalizePaymentMethod(node.path("paymentMethod").asText("BANK_TRANSFER"));
            boolean tax = node.path("taxDeductible").asBoolean(false);

            List<Category> cats = categoryRepository.findAllForBusiness(business.getId());
            SuggestionSignals sig = evaluateSignals(business, type, desc, amount, date, cats, tax);

            List<String> missing = new ArrayList<>();
            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) missing.add("amount");
            if (desc.isBlank()) missing.add("description");
            if (sig.categoryId() == null) missing.add("category");

            return new AiTransactionParseResponseDTO(
                    type,
                    amount,
                    curr,
                    desc.isBlank() ? rawText : desc,
                    date.toString(),
                    pm,
                    sig.categoryId(),
                    sig.categoryName(),
                    sig.categoryReason(),
                    sig.taxDeductible(),
                    amount != null && amount.compareTo(BigDecimal.ZERO) > 0 ? "MEDIUM" : "LOW",
                    "GEMMA4",
                    detectedLang.name(),
                    missing,
                    sig.duplicateWarning(),
                    sig.outlierWarning()
            );
        } catch (Exception e) {
            log.debug("Model fallback parse skipped: {}", e.getMessage());
            return null;
        }
    }

    private String detectType(String lower) {
        for (String kw : INCOME_TRIGGERS) {
            if (lower.contains(kw)) return "INCOME";
        }
        return "EXPENSE";
    }

    private AmountExtraction extractAmount(String input) {
        Matcher m1 = THOUSANDS_AMOUNT_PATTERN.matcher(input);
        if (m1.find()) {
            String tok = m1.group(0);
            try {
                return new AmountExtraction(new BigDecimal(tok.replace(",", "")), tok);
            } catch (NumberFormatException ignored) {}
        }
        Matcher m2 = COMMA_DECIMAL_PATTERN.matcher(input);
        if (m2.find()) {
            String tok = m2.group(0);
            try {
                return new AmountExtraction(new BigDecimal(tok.replace(",", ".")), tok);
            } catch (NumberFormatException ignored) {}
        }
        Matcher m3 = STANDARD_AMOUNT_PATTERN.matcher(input);
        while (m3.find()) {
            String tok = m3.group(0);
            // Skip 4-digit years like 2026 inside ISO dates
            if (tok.length() == 4 && (tok.startsWith("20") || tok.startsWith("19"))) {
                int start = m3.start();
                int end = m3.end();
                boolean partOfDate = (start > 0 && input.charAt(start - 1) == '-')
                        || (end < input.length() && input.charAt(end) == '-');
                if (partOfDate) continue;
            }
            try {
                BigDecimal val = new BigDecimal(tok);
                if (val.compareTo(BigDecimal.ZERO) > 0) {
                    return new AmountExtraction(val, tok);
                }
            } catch (NumberFormatException ignored) {}
        }
        return new AmountExtraction(null, null);
    }

    private String detectCurrency(String raw, String lower, String defaultCurrency) {
        List<String> codes = List.of("TND", "USD", "EUR", "GBP", "AED", "SAR", "MAD", "CAD", "CHF", "QAR", "KWD", "JPY");
        for (String code : codes) {
            if (Pattern.compile("\\b" + code + "\\b", Pattern.CASE_INSENSITIVE).matcher(raw).find()) {
                return code;
            }
        }
        if (Pattern.compile("\\bdt\\b", Pattern.CASE_INSENSITIVE).matcher(raw).find()
                || raw.contains("د.ت")
                || lower.contains("dinar")
                || lower.contains("دينار")) {
            return "TND";
        }
        if (raw.contains("€") || lower.contains("euro")) return "EUR";
        if (raw.contains("£")) return "GBP";
        if (raw.contains("¥")) return "JPY";
        if (raw.contains("$") || lower.contains("dollar")) return "USD";
        return defaultCurrency;
    }

    private LocalDate detectDate(String raw, String lower, LocalDate today) {
        Matcher iso = ISO_DATE_PATTERN.matcher(raw);
        if (iso.find()) {
            return parseIsoDateOrDefault(iso.group(1), today);
        }
        Matcher slash = SLASH_DATE_PATTERN.matcher(raw);
        if (slash.find()) {
            try {
                int d = Integer.parseInt(slash.group(1));
                int m = Integer.parseInt(slash.group(2));
                int y = Integer.parseInt(slash.group(3));
                return LocalDate.of(y, m, d);
            } catch (Exception ignored) {}
        }
        if (lower.contains("avant-hier") || lower.contains("أول أمس")) {
            return today.minusDays(2);
        }
        if (lower.contains("yesterday") || lower.contains("hier")
                || lower.contains("lbereh") || lower.contains("lberah")
                || lower.contains("lbara7") || lower.contains("bareh")
                || lower.contains("أمس") || lower.contains("امس") || lower.contains("البارح") || lower.contains("لبارح")) {
            return today.minusDays(1);
        }
        if (lower.contains("last week") || lower.contains("semaine dernière")
                || lower.contains("الأسبوع الماضي")) {
            return today.minusDays(7);
        }
        return today;
    }

    private String detectPaymentMethod(String lower) {
        if (lower.contains("credit card") || lower.contains("carte de crédit") || lower.contains("بطاقة ائتمان")) {
            return "CREDIT_CARD";
        }
        if (lower.contains("cash") || lower.contains("espèces") || lower.contains("especes")
                || lower.contains("flous") || lower.contains("كاش") || lower.contains("نقد")) {
            return "CASH";
        }
        if (lower.contains("card") || lower.contains("carte") || lower.contains("visa")
                || lower.contains("mastercard") || lower.contains("بطاقة")) {
            return "CARD";
        }
        if (lower.contains("virement") || lower.contains("wire") || lower.contains("transfer")
                || lower.contains("bank") || lower.contains("تحويل") || lower.contains("بنك")) {
            return "BANK_TRANSFER";
        }
        if (lower.contains("cheque") || lower.contains("chèque") || lower.contains("شيك")
                || lower.contains("paypal") || lower.contains("stripe") || lower.contains("flouci") || lower.contains("d17")) {
            return "OTHER";
        }
        return "BANK_TRANSFER";
    }

    private boolean detectTaxDeductible(String lower) {
        return lower.contains("tax deductible") || lower.contains("deductible")
                || lower.contains("tva") || lower.contains("vat")
                || lower.contains("ضريبة") || lower.contains("ضريبي");
    }

    private String cleanDescription(String raw, String matchedAmountToken) {
        String s = raw;
        if (matchedAmountToken != null && !matchedAmountToken.isBlank()) {
            s = s.replaceFirst(Pattern.quote(matchedAmountToken), " ");
        }
        s = ISO_DATE_PATTERN.matcher(s).replaceAll(" ");
        s = SLASH_DATE_PATTERN.matcher(s).replaceAll(" ");
        s = s.replaceAll("(\\$|€|£|¥|د\\.ت|\\b(?:USD|EUR|GBP|TND|AED|SAR|KWD|MAD|CAD|CHF|QAR|JPY|DT|dinars?|euros?|dollars?)\\b)", " ");
        s = s.replaceAll("(?i)\\b(?:paid|spent|bought|cost|received|earned|khalast|5alast|chrit|sraft|lbereh|lberah|lbara7|bareh|lyoum|yesterday|today|hier|avant-hier|aujourd'hui|via|with|for|to|from|pour|par|en|avec|b|ala|mte3|mta3|cash|espèces|especes|virement|transfer|bank|card|carte|credit card)\\b", " ");
        s = s.replaceAll("(صرفت|خلصت|شريت|أمس|البارح|لبارح|اليوم|نقداً|نقدا|دينار|بطاقة|تحويل)", " ");
        s = s.replaceAll("\\s+", " ").trim();
        s = s.replaceAll("^[\\s,.;:\\-–]+|[\\s,.;:\\-–]+$", "").trim();
        if (s.isBlank()) return "";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private boolean descMatchesAnyToken(String descLower, String memoryTextLower) {
        for (String token : descLower.split("\\s+")) {
            String cleaned = token.replaceAll("[^\\p{L}\\p{N}]", "");
            if (cleaned.length() >= 4 && memoryTextLower.contains(cleaned)) {
                return true;
            }
        }
        return false;
    }

    private String firstMeaningfulWord(String text) {
        for (String token : text.trim().split("\\s+")) {
            String cleaned = token.replaceAll("[^\\p{L}\\p{N}]", "");
            if (cleaned.length() >= 3) return cleaned;
        }
        return null;
    }

    private boolean containsKeyword(String descLower, String kw) {
        if (kw.chars().allMatch(c -> Character.isLetterOrDigit(c) && c < 128)) {
            return Pattern.compile("\\b" + Pattern.quote(kw) + "\\b", Pattern.CASE_INSENSITIVE)
                    .matcher(descLower).find();
        }
        return descLower.contains(kw);
    }

    private LocalDate parseIsoDateOrDefault(String raw, LocalDate fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private String normalizePaymentMethod(String pm) {
        if (pm == null) return "BANK_TRANSFER";
        String up = pm.trim().toUpperCase(Locale.ROOT);
        return switch (up) {
            case "CASH", "CARD", "CREDIT_CARD", "BANK_TRANSFER", "OTHER" -> up;
            default -> "BANK_TRANSFER";
        };
    }

    private String extractJsonObject(String raw) {
        if (raw == null) return null;
        int start = raw.indexOf('{');
        int end = raw.lastIndexOf('}');
        if (start >= 0 && end > start) {
            return raw.substring(start, end + 1);
        }
        return null;
    }

    private record AmountExtraction(BigDecimal amount, String matchedToken) {}

    private record SuggestionSignals(
            UUID categoryId,
            String categoryName,
            String categoryReason,
            boolean taxDeductible,
            String duplicateWarning,
            String outlierWarning
    ) {}
}
