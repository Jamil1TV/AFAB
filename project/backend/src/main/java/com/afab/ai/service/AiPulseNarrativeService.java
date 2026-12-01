package com.afab.ai.service;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.AiInsight;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.dto.AiHealthGuardianDTO.HealthDimensionDTO;
import com.afab.ai.dto.AiWeeklyBriefingDTO.BriefingHighlight;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayHealth;
import com.afab.ai.gateway.AiModelGateway.GatewayMessage;
import com.afab.ai.rag.AiVectorRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Optional cached AI narration + deterministic approved Business Memory cross-checking
 * for AFAB Pulse v2 and Financial Health Guardian.
 *
 * Strictly preserves AFAB's Spec v1.2 rule: arithmetic and signal detection remain
 * 100% deterministic in Java; Gemma 4 is used only asynchronously as an optional
 * plain-language narration & memory-context synthesis layer with instant fallback.
 */
@Service
public class AiPulseNarrativeService {

    private static final Logger log = LoggerFactory.getLogger(AiPulseNarrativeService.class);
    private static final Duration CACHE_TTL = Duration.ofMinutes(15);
    private static final Pattern TOKEN_SPLIT = Pattern.compile("[\\p{P}\\s]+");
    private static final Pattern THINK_BLOCK = Pattern.compile("(?is)<think>.*?</think>");
    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "with", "this", "that", "from", "into", "over", "under",
            "more", "less", "than", "your", "have", "been", "were", "was", "are", "not",
            "avg", "average", "month", "months", "monthly", "days", "day", "week", "last", "prior",
            "usd", "tnd", "eur", "gbp", "sar", "aed", "mad", "needs", "review", "spend", "spent",
            "budget", "budgets", "expense", "expenses", "invoice", "invoices", "revenue", "income",
            "category", "categorized", "categorization", "rule", "pattern", "vendor", "supplier",
            "approval", "approved", "standard", "extra", "normal", "normally", "should", "usually",
            "transaction", "transactions", "records", "entry", "entries", "amount", "check",
            "في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه", "تم", "التي", "الذي", "خلال"
    );

    public record MemoryMatch(
            UUID memoryId,
            String memoryType,
            String memoryTitle,
            String annotation
    ) {}

    public record NarrativeResult(
            String text,
            String model,
            String status // READY | GENERATING | UNAVAILABLE
    ) {
        static NarrativeResult unavailable() {
            return new NarrativeResult(null, null, "UNAVAILABLE");
        }
    }

    private record CachedEntry(String text, String model, Instant expiresAt) {}

    private final BusinessMemoryRepository memoryRepository;
    private final AiModelGateway modelGateway;
    private final AiProperties aiProperties;
    private final StringRedisTemplate redisTemplate;
    private final Executor aiExecutor;

    private final Map<String, CachedEntry> localCache = new ConcurrentHashMap<>();
    private final Set<String> inFlight = ConcurrentHashMap.newKeySet();

    @Autowired
    public AiPulseNarrativeService(
            @Autowired(required = false) BusinessMemoryRepository memoryRepository,
            @Autowired(required = false) AiModelGateway modelGateway,
            @Autowired(required = false) AiProperties aiProperties,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) @Qualifier("aiIndexExecutor") Executor aiExecutor
    ) {
        this.memoryRepository = memoryRepository;
        this.modelGateway = modelGateway;
        this.aiProperties = aiProperties;
        this.redisTemplate = redisTemplate;
        this.aiExecutor = aiExecutor;
    }

    /**
     * Loads approved, non-expired Business Memory rows strictly scoped to `businessId`.
     */
    public List<BusinessMemory> loadApprovedMemories(UUID businessId) {
        if (memoryRepository == null || businessId == null) {
            return List.of();
        }
        Instant now = Instant.now();
        List<BusinessMemory> raw = memoryRepository.findByBusinessIdAndStatus(businessId, "APPROVED");
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        return raw.stream()
                .filter(m -> m.getBusiness() != null && businessId.equals(m.getBusiness().getId()))
                .filter(m -> m.getExpiresAt() == null || m.getExpiresAt().isAfter(now))
                .toList();
    }

    /**
     * Deterministically cross-checks a Pulse insight against approved tenant Business Memory.
     * Never invents rules or hides deterministic metrics; returns null when no clear match exists.
     */
    public MemoryMatch matchMemoryForInsight(
            AiInsight insight,
            Map<String, Object> calc,
            List<AiEvidenceItem> evidence,
            List<BusinessMemory> approvedMemories,
            boolean isAr
    ) {
        if (insight == null || approvedMemories == null || approvedMemories.isEmpty()) {
            return null;
        }
        Set<String> insightTokens = collectInsightTokens(insight, calc, evidence);
        List<String> anchorPhrases = collectAnchorPhrases(calc, evidence);
        String kind = insight.getKind() != null ? insight.getKind().toUpperCase(Locale.ROOT) : "";

        BusinessMemory best = null;
        int bestScore = 0;

        for (BusinessMemory m : approvedMemories) {
            String memText = ((m.getTitle() != null ? m.getTitle() : "") + " "
                    + (m.getContent() != null ? m.getContent() : "")).toLowerCase(Locale.ROOT);
            if (memText.isBlank()) continue;

            int score = 0;
            String memTitleLower = m.getTitle() != null ? m.getTitle().trim().toLowerCase(Locale.ROOT) : "";

            boolean phraseMatch = false;
            // Strong exact phrase matches (category, vendor, customer, budget name)
            for (String phrase : anchorPhrases) {
                if (phrase.length() >= 4 && memText.contains(phrase)) {
                    score += 6;
                    phraseMatch = true;
                }
            }
            if (memTitleLower.length() >= 5) {
                for (String phrase : anchorPhrases) {
                    if (phrase.contains(memTitleLower)) {
                        score += 6;
                        phraseMatch = true;
                    }
                }
            }

            Set<String> memTokens = tokenize(memText);
            int shared = 0;
            for (String tok : memTokens) {
                if (insightTokens.contains(tok)) {
                    shared++;
                }
            }
            score += shared * 2;

            // Require either a direct phrase match or >=2 meaningful shared domain tokens
            if (!phraseMatch && shared < 2) {
                continue;
            }

            // Bonus when memory type aligns semantically with insight signal
            String mType = m.getMemoryType() != null ? m.getMemoryType().toUpperCase(Locale.ROOT) : "";
            if ("CATEGORY_INCONSISTENCY".equals(kind) && "CATEGORIZATION_PREFERENCE".equals(mType)) {
                score += 2;
            } else if (("SPENDING_SPIKE".equals(kind) || "UNUSUAL_TRANSACTION".equals(kind) || "BUDGET_BURN".equals(kind))
                    && ("SUPPLIER_PATTERN".equals(mType) || "TRANSACTION_CONTEXT".equals(mType) || "OPERATIONAL_CONSTRAINT".equals(mType))) {
                score += 2;
            } else if ("OVERDUE_INVOICES".equals(kind) && ("DECISION_HISTORY".equals(mType) || "OPERATIONAL_CONSTRAINT".equals(mType))) {
                score += 2;
            }

            if (score >= 5 && score > bestScore) {
                bestScore = score;
                best = m;
            }
        }

        if (best == null) {
            return null;
        }
        String mType = best.getMemoryType() != null ? best.getMemoryType() : "BUSINESS_PROFILE";
        String mTitle = best.getTitle() != null ? best.getTitle() : "";
        String content = best.getContent() != null ? best.getContent().trim() : "";
        String snippet = content.length() > 140 ? content.substring(0, 137) + "..." : content;
        String typeLabel = memoryTypeLabel(mType, isAr);

        String annotation = isAr
                ? ("يتطابق مع قاعدة معتمدة (" + typeLabel + "): " + mTitle + (snippet.isBlank() ? "" : " — " + snippet))
                : ("Matches approved memory (" + typeLabel + "): " + mTitle + (snippet.isBlank() ? "" : " — " + snippet));

        return new MemoryMatch(best.getId(), mType, mTitle, annotation);
    }

    /**
     * Resolves an optional cached Gemma 4 executive narrative for Weekly Briefing.
     * Returns immediately (< 10ms) with cached text if ready, or triggers async generation when Ollama is up.
     */
    public NarrativeResult resolveWeeklyNarrative(
            UUID bizId,
            String bizName,
            String currency,
            LocalDate weekStart,
            LocalDate today,
            BigDecimal weekRev,
            BigDecimal prevRev,
            BigDecimal weekExp,
            BigDecimal prevExp,
            BigDecimal weekNet,
            int overdueCount,
            BigDecimal overdueTotal,
            String topCat,
            int highAlerts,
            List<BriefingHighlight> highlights,
            List<BusinessMemory> memories,
            boolean isAr,
            boolean forceRefresh
    ) {
        String lang = isAr ? "ar" : "en";
        String memSig = memoryDigest(memories);
        String signature = bizId + "|" + weekStart + "|" + today + "|"
                + weekRev + "|" + prevRev + "|" + weekExp + "|" + prevExp + "|" + weekNet + "|"
                + overdueCount + "|" + overdueTotal + "|" + topCat + "|" + highAlerts + "|"
                + memSig + "|" + lang;
        String hash = AiVectorRepository.sha256Hex(signature).substring(0, 24);
        String cacheKey = "afab:ai:pulse-narrative:v1:" + bizId + ":" + lang + ":" + hash;

        if (!forceRefresh) {
            CachedEntry hit = readCache(cacheKey);
            if (hit != null) {
                return new NarrativeResult(hit.text(), hit.model(), "READY");
            }
        } else {
            evictCache(cacheKey);
        }

        if (!isGatewayReady()) {
            return NarrativeResult.unavailable();
        }

        String model = aiProperties.getChatModel();
        if (inFlight.add(cacheKey)) {
            String sysPrompt = isAr
                    ? "أنت المستشار المالي الذكي في منصة AFAB لشركة " + safeStr(bizName, "AFAB")
                    + ". اكتب ملخصاً تنفيذياً موجزاً (2 إلى 3 جمل قصيرة، وتوصية عملية واحدة واضحة) باللغة العربية الفصحى الواضحة. "
                    + "التزم حرفياً بالأرقام المؤكدة فقط ولا تخترع أي رقم أو رصيد بنكي أو استشارة ضريبية أو قانونية. "
                    + "اربط النتائج بسياق ذاكرة العمل المعتمدة إن وُجدت صلة."
                    : "You are AFAB's concise executive financial narrator for " + safeStr(bizName, "this business")
                    + ". Write a crisp 2-3 sentence executive synthesis plus 1 concrete recommended action. "
                    + "ONLY cite the verified numbers below; NEVER invent figures, bank balances, or regulated tax/legal advice. "
                    + "Connect shifts to approved Business Memory context where relevant.";

            StringBuilder user = new StringBuilder();
            user.append("Currency: ").append(currency)
                    .append("\nPeriod: ").append(weekStart).append(" to ").append(today)
                    .append("\n7d Revenue: ").append(weekRev).append(" (prior 7d: ").append(prevRev).append(")")
                    .append("\n7d Expenses: ").append(weekExp).append(" (prior 7d: ").append(prevExp).append(")")
                    .append("\n7d Net Cashflow: ").append(weekNet)
                    .append("\nOverdue Invoices: ").append(overdueCount).append(" totaling ").append(overdueTotal).append(" ").append(currency)
                    .append("\nTop Spend Category: ").append(safeStr(topCat, "N/A"))
                    .append("\nActive High Alerts: ").append(highAlerts);

            if (highlights != null && !highlights.isEmpty()) {
                user.append("\nKey Signals:");
                for (BriefingHighlight h : highlights) {
                    user.append("\n- [").append(h.severity()).append("] ").append(h.headline()).append(": ").append(h.detail());
                }
            }
            appendMemoriesContext(user, memories, 6);

            dispatchGeneration(cacheKey, model, sysPrompt, user.toString());
        }

        return new NarrativeResult(null, model, "GENERATING");
    }

    /**
     * Resolves an optional cached Gemma 4 executive synthesis for Financial Health Guardian.
     * Strictly non-blocking: returns immediately on cache miss and generates via aiIndexExecutor if Ollama is ready.
     */
    public NarrativeResult resolveHealthDiagnosis(
            UUID bizId,
            String bizName,
            String currency,
            String overallStatus,
            int covered,
            int total,
            List<HealthDimensionDTO> dimensions,
            List<BusinessMemory> memories,
            boolean isAr,
            boolean forceRefresh
    ) {
        String lang = isAr ? "ar" : "en";
        StringBuilder sig = new StringBuilder();
        sig.append(bizId).append("|").append(overallStatus).append("|").append(covered).append("/").append(total);
        if (dimensions != null) {
            for (HealthDimensionDTO d : dimensions) {
                sig.append("|").append(d.key()).append(":").append(d.status()).append(":").append(d.headlineValue());
            }
        }
        sig.append("|").append(memoryDigest(memories)).append("|").append(lang);
        String hash = AiVectorRepository.sha256Hex(sig.toString()).substring(0, 24);
        String cacheKey = "afab:ai:health-diagnosis:v1:" + bizId + ":" + lang + ":" + hash;

        if (!forceRefresh) {
            CachedEntry hit = readCache(cacheKey);
            if (hit != null) {
                return new NarrativeResult(hit.text(), hit.model(), "READY");
            }
        } else {
            evictCache(cacheKey);
        }

        if (!isGatewayReady()) {
            return NarrativeResult.unavailable();
        }

        String model = aiProperties.getChatModel();
        if (inFlight.add(cacheKey)) {
            String sysPrompt = isAr
                    ? "أنت محلل الصحة المالية في منصة AFAB لشركة " + safeStr(bizName, "AFAB")
                    + ". قدّم خلاصة استرشادية مكثفة من 2 إلى 3 جمل باللغة العربية تشرح الصورة الكاملة للأبعاد الستة مع خطوة أولوية واحدة. "
                    + "التزم حرفياً بالأرقام والتغطية المذكورة ولا تقدّم نصيحة ضريبية أو تمويلية منظمة ولا تخترع أرقاماً غير موجودة."
                    : "You are AFAB's Financial Health Guardian synthesizer for " + safeStr(bizName, "this business")
                    + ". Provide a crisp 2-3 sentence informational observation synthesizing the covered dimensions and 1 priority focus area. "
                    + "Strictly rely on the provided observations/coverage caveats; NEVER invent figures or offer regulated tax/lending advice.";

            StringBuilder user = new StringBuilder();
            user.append("Currency: ").append(currency)
                    .append("\nOverall Condition: ").append(overallStatus)
                    .append(" (").append(covered).append("/").append(total).append(" dimensions covered)");
            if (dimensions != null) {
                for (HealthDimensionDTO d : dimensions) {
                    user.append("\n- ").append(d.key())
                            .append(" [").append(d.status()).append(" / ").append(d.dataCoverage()).append("]: ")
                            .append(d.headlineValue()).append(" — ").append(d.summary());
                }
            }
            appendMemoriesContext(user, memories, 5);

            dispatchGeneration(cacheKey, model, sysPrompt, user.toString());
        }

        return new NarrativeResult(null, model, "GENERATING");
    }

    private void dispatchGeneration(String cacheKey, String model, String systemPrompt, String userPrompt) {
        Runnable task = () -> {
            try {
                GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                        model,
                        List.of(GatewayMessage.system(systemPrompt), GatewayMessage.user(userPrompt)),
                        List.of(),
                        4096,
                        360,
                        false
                ));
                String clean = sanitizeModelText(res != null ? res.content() : null);
                String usedModel = res != null && res.model() != null && !res.model().isBlank()
                        ? res.model()
                        : model;
                if (clean != null && !clean.isBlank()) {
                    writeCache(cacheKey, new CachedEntry(clean, usedModel, Instant.now().plus(CACHE_TTL)));
                }
            } catch (Exception e) {
                log.debug("Optional AI Pulse/Health narrative generation skipped: {}", e.getMessage());
            } finally {
                inFlight.remove(cacheKey);
            }
        };

        if (aiExecutor != null) {
            try {
                aiExecutor.execute(task);
            } catch (Exception ex) {
                inFlight.remove(cacheKey);
                log.debug("Could not schedule AI Pulse/Health narrative task: {}", ex.getMessage());
            }
        } else {
            task.run();
        }
    }

    private boolean isGatewayReady() {
        if (modelGateway == null || aiProperties == null || !aiProperties.isEnabled()) {
            return false;
        }
        try {
            GatewayHealth h = modelGateway.checkHealth(false);
            return h != null && h.reachable() && h.chatModelReady();
        } catch (Exception e) {
            return false;
        }
    }

    private CachedEntry readCache(String key) {
        CachedEntry mem = localCache.get(key);
        if (mem != null) {
            if (mem.expiresAt().isAfter(Instant.now())) {
                return mem;
            }
            localCache.remove(key);
        }
        if (redisTemplate != null) {
            try {
                String packed = redisTemplate.opsForValue().get(key);
                if (packed != null && !packed.isBlank()) {
                    int sep = packed.indexOf('\n');
                    if (sep > 0) {
                        String model = packed.substring(0, sep);
                        String text = packed.substring(sep + 1);
                        if (!text.isBlank()) {
                            CachedEntry entry = new CachedEntry(text, model, Instant.now().plus(CACHE_TTL));
                            localCache.put(key, entry);
                            return entry;
                        }
                    }
                }
            } catch (Exception ignored) {
                // Fail open if Redis is unavailable
            }
        }
        return null;
    }

    private void writeCache(String key, CachedEntry entry) {
        localCache.put(key, entry);
        if (localCache.size() > 500) {
            Instant now = Instant.now();
            localCache.entrySet().removeIf(e -> e.getValue().expiresAt().isBefore(now));
        }
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(key, entry.model() + "\n" + entry.text(), CACHE_TTL);
            } catch (Exception ignored) {
                // Local cache remains active
            }
        }
    }

    private void evictCache(String key) {
        localCache.remove(key);
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(key);
            } catch (Exception ignored) {}
        }
    }

    private static String sanitizeModelText(String raw) {
        if (raw == null) return null;
        String cleaned = THINK_BLOCK.matcher(raw).replaceAll("")
                .replace("**", "")
                .replace("__", "")
                .trim();
        if (cleaned.length() > 1400) {
            cleaned = cleaned.substring(0, 1397).trim() + "...";
        }
        return cleaned;
    }

    private static String memoryDigest(List<BusinessMemory> memories) {
        if (memories == null || memories.isEmpty()) return "none";
        StringBuilder sb = new StringBuilder();
        memories.stream()
                .sorted(Comparator.comparing(m -> m.getId() != null ? m.getId().toString() : ""))
                .forEach(m -> sb.append(m.getId()).append(':').append(m.getContentHash()).append(';'));
        return AiVectorRepository.sha256Hex(sb.toString()).substring(0, 16);
    }

    private static void appendMemoriesContext(StringBuilder sb, List<BusinessMemory> memories, int limit) {
        if (memories == null || memories.isEmpty()) return;
        sb.append("\nApproved Business Memory Context:");
        int count = 0;
        for (BusinessMemory m : memories) {
            if (count >= limit) break;
            sb.append("\n- [").append(safeStr(m.getMemoryType(), "RULE")).append("] ")
                    .append(safeStr(m.getTitle(), "")).append(": ")
                    .append(safeStr(m.getContent(), ""));
            count++;
        }
    }

    private static Set<String> collectInsightTokens(
            AiInsight insight,
            Map<String, Object> calc,
            List<AiEvidenceItem> evidence
    ) {
        StringBuilder raw = new StringBuilder();
        if (insight.getTitle() != null) raw.append(' ').append(insight.getTitle());
        if (insight.getSummary() != null) raw.append(' ').append(insight.getSummary());
        if (calc != null) {
            for (Object v : calc.values()) {
                if (v != null) raw.append(' ').append(v);
            }
        }
        if (evidence != null) {
            for (AiEvidenceItem ev : evidence) {
                if (ev.title() != null) raw.append(' ').append(ev.title());
                if (ev.subtitle() != null) raw.append(' ').append(ev.subtitle());
            }
        }
        return tokenize(raw.toString());
    }

    private static List<String> collectAnchorPhrases(Map<String, Object> calc, List<AiEvidenceItem> evidence) {
        List<String> phrases = new ArrayList<>();
        if (calc != null) {
            for (String key : List.of("category", "budgetName", "transactionDescription", "description",
                    "currentCategory", "historicalCategory", "topCustomerName")) {
                Object val = calc.get(key);
                if (val != null) {
                    String s = String.valueOf(val).trim().toLowerCase(Locale.ROOT);
                    if (!s.isBlank()) phrases.add(s);
                }
            }
        }
        if (evidence != null) {
            for (AiEvidenceItem ev : evidence) {
                if (ev.title() != null && !ev.title().isBlank()) {
                    phrases.add(ev.title().trim().toLowerCase(Locale.ROOT));
                }
                if (ev.subtitle() != null && !ev.subtitle().isBlank()) {
                    phrases.add(ev.subtitle().trim().toLowerCase(Locale.ROOT));
                }
            }
        }
        return phrases;
    }

    private static Set<String> tokenize(String raw) {
        if (raw == null || raw.isBlank()) return Set.of();
        String[] parts = TOKEN_SPLIT.split(raw.toLowerCase(Locale.ROOT));
        Set<String> tokens = new HashSet<>();
        for (String p : parts) {
            if (p.length() < 3) continue;
            if (STOP_WORDS.contains(p)) continue;
            if (p.chars().allMatch(Character::isDigit)) continue;
            tokens.add(p);
        }
        return tokens;
    }

    private static String memoryTypeLabel(String type, boolean isAr) {
        return switch (type.toUpperCase(Locale.ROOT)) {
            case "SUPPLIER_PATTERN" -> isAr ? "نمط مورد" : "Supplier Pattern";
            case "TRANSACTION_CONTEXT" -> isAr ? "سياق معاملة" : "Transaction Context";
            case "CATEGORIZATION_PREFERENCE" -> isAr ? "قاعدة تصنيف" : "Category Rule";
            case "DECISION_HISTORY" -> isAr ? "سجل قرار" : "Decision History";
            case "OPERATIONAL_CONSTRAINT" -> isAr ? "قيد تشغيلي" : "Constraint";
            default -> isAr ? "ملف العمل" : "Business Profile";
        };
    }

    private static String safeStr(String s, String fallback) {
        return (s != null && !s.isBlank()) ? s.trim() : fallback;
    }
}
