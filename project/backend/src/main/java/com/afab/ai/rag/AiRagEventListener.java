package com.afab.ai.rag;

import com.afab.ai.service.AiCategoryLearningService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Automatically indexes or removes individual records in pgvector + FTS after DB transaction commits,
 * and feeds closed-loop category pattern observation for transactions.
 */
@Component
public class AiRagEventListener {

    private static final Logger log = LoggerFactory.getLogger(AiRagEventListener.class);

    private final AiRagIndexService ragIndexService;
    private final AiCategoryLearningService categoryLearningService;

    public AiRagEventListener(AiRagIndexService ragIndexService) {
        this(ragIndexService, null);
    }

    @Autowired
    public AiRagEventListener(
            AiRagIndexService ragIndexService,
            @Autowired(required = false) AiCategoryLearningService categoryLearningService
    ) {
        this.ragIndexService = ragIndexService;
        this.categoryLearningService = categoryLearningService;
    }

    @Async("aiIndexExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onEntityChanged(AiEntityChangedEvent event) {
        if (event == null || event.businessId() == null || event.sourceId() == null || event.sourceType() == null) {
            return;
        }
        try {
            if (event.deleted()) {
                ragIndexService.deleteSingleRecord(event.businessId(), event.sourceType(), event.sourceId());
            } else {
                ragIndexService.upsertSingleRecord(event.businessId(), event.sourceType(), event.sourceId());
                if (categoryLearningService != null && "TRANSACTION".equalsIgnoreCase(event.sourceType())) {
                    categoryLearningService.observeTransaction(event.businessId(), event.sourceId());
                }
            }
        } catch (Exception e) {
            log.debug("Async Auto-RAG sync skipped for {} {}: {}", event.sourceType(), event.sourceId(), e.getMessage());
        }
    }
}
