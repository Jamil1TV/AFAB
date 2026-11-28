package com.afab.ai.service;

import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.rag.AiVectorRepository;
import com.afab.business.Business;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Closed-loop self-learning observer.
 * Watches newly saved/updated transactions and proposes (never auto-approves) a
 * CATEGORIZATION_PREFERENCE Business Memory rule once a merchant pattern reaches
 * >= 2 consistent categorizations within the same business.
 */
@Service
public class AiCategoryLearningService {

    private static final Logger log = LoggerFactory.getLogger(AiCategoryLearningService.class);
    private static final Pattern SPLIT_TOKENS = Pattern.compile("[^\\p{L}\\p{N}]+");
    private static final Set<String> STOPWORDS = Set.of(
            "paid", "spent", "bought", "payment", "invoice", "facture", "recu", "reçu",
            "pour", "avec", "dans", "from", "with", "cash", "card", "bank", "transfer",
            "virement", "espece", "especes", "dinars", "dinar", "tnd", "usd", "eur",
            "lbereh", "hier", "today", "yesterday", "khalast", "chrit"
    );

    private final TransactionRepository transactionRepository;
    private final BusinessMemoryRepository memoryRepository;

    public AiCategoryLearningService(
            TransactionRepository transactionRepository,
            BusinessMemoryRepository memoryRepository
    ) {
        this.transactionRepository = transactionRepository;
        this.memoryRepository = memoryRepository;
    }

    @Transactional
    public void observeTransaction(UUID businessId, UUID transactionId) {
        if (businessId == null || transactionId == null) return;

        Transaction tx = transactionRepository.findActiveById(transactionId).orElse(null);
        if (tx == null || tx.getBusiness() == null || !businessId.equals(tx.getBusiness().getId())) {
            return;
        }
        if (tx.getCategory() == null || tx.getDescription() == null || tx.getDescription().isBlank()) {
            return;
        }
        if (tx.getParentTransaction() != null) {
            return;
        }

        MerchantKey merchant = extractMerchantKey(tx.getDescription());
        if (merchant == null) {
            return;
        }

        List<Transaction> matching = transactionRepository.searchTransactionsWithCategory(
                businessId,
                tx.getType(),
                null,
                null,
                merchant.searchToken(),
                PageRequest.of(0, 20)
        );
        if (matching.size() < 2) {
            return;
        }

        UUID targetCategoryId = tx.getCategory().getId();
        String targetCategoryName = tx.getCategory().getName();
        long sameCategoryCount = matching.stream()
                .filter(m -> m.getCategory() != null && targetCategoryId.equals(m.getCategory().getId()))
                .count();
        long categorizedCount = matching.stream()
                .filter(m -> m.getCategory() != null)
                .count();

        if (sameCategoryCount < 2 || categorizedCount == 0 || (sameCategoryCount * 100 / categorizedCount) < 75) {
            return;
        }

        List<BusinessMemory> existing = memoryRepository.findAllVisibleByBusinessId(businessId);
        String normLower = merchant.normalized().toLowerCase(Locale.ROOT);
        for (BusinessMemory m : existing) {
            if (!"CATEGORIZATION_PREFERENCE".equalsIgnoreCase(m.getMemoryType())) continue;
            String titleLower = (m.getTitle() != null ? m.getTitle() : "").toLowerCase(Locale.ROOT);
            String contentLower = (m.getContent() != null ? m.getContent() : "").toLowerCase(Locale.ROOT);
            if (titleLower.contains(normLower) || contentLower.contains(normLower)) {
                return;
            }
        }

        Business business = tx.getBusiness();
        String title = truncate("Category rule: " + merchant.display() + " → " + targetCategoryName, 160);
        String content = "Transactions mentioning '" + merchant.display() + "' were categorized as '"
                + targetCategoryName + "' (" + tx.getType() + ") " + sameCategoryCount + " time(s).";

        BusinessMemory proposal = new BusinessMemory();
        proposal.setBusiness(business);
        proposal.setMemoryType("CATEGORIZATION_PREFERENCE");
        proposal.setTitle(title);
        proposal.setContent(content);
        proposal.setContentHash(AiVectorRepository.sha256Hex(title + "\n" + content));
        proposal.setSourceType("OBSERVED_PATTERN");
        proposal.setSourceId(tx.getId());
        proposal.setStatus("PROPOSED");
        proposal.setVisibility("BUSINESS");
        memoryRepository.save(proposal);
        log.debug("Proposed BusinessMemory categorization rule '{}' for business {}", title, businessId);
    }

    public static MerchantKey extractMerchantKey(String description) {
        if (description == null || description.isBlank()) return null;
        String[] rawTokens = SPLIT_TOKENS.split(description.trim());
        List<String> kept = new ArrayList<>();
        for (String tok : rawTokens) {
            if (tok.isBlank()) continue;
            if (tok.chars().allMatch(Character::isDigit)) continue;
            String lower = tok.toLowerCase(Locale.ROOT);
            if (lower.length() < 3 || STOPWORDS.contains(lower)) continue;
            kept.add(tok);
            if (kept.size() >= 3) break;
        }
        if (kept.isEmpty()) return null;
        String display = String.join(" ", kept);
        String normalized = display.toLowerCase(Locale.ROOT);
        if (normalized.length() < 3) return null;
        return new MerchantKey(display, normalized, kept.get(0));
    }

    private String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max - 3) + "...";
    }

    public record MerchantKey(String display, String normalized, String searchToken) {}
}
