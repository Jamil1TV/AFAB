package com.afab.ai;

import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.service.AiCategoryLearningService;
import com.afab.business.Business;
import com.afab.finance.domain.Category;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.user.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiCategoryLearningServiceTest {

    @Mock private TransactionRepository transactionRepository;
    @Mock private BusinessMemoryRepository memoryRepository;

    @Test
    void proposesMemoryRuleAfterConsistentCategorizations() {
        AiCategoryLearningService service = new AiCategoryLearningService(transactionRepository, memoryRepository);

        User owner = new User("Alice", "Owner", "alice@test.io", "hash");
        Business biz = new Business(owner, "Bakery", "TND");
        biz.setId(UUID.randomUUID());

        Category cat = new Category("Utilities", "EXPENSE", "zap", "#0ea5e9");
        cat.setId(UUID.randomUUID());
        cat.setBusiness(biz);

        UUID txId = UUID.randomUUID();
        Transaction tx1 = new Transaction();
        tx1.setId(txId);
        tx1.setBusiness(biz);
        tx1.setType("EXPENSE");
        tx1.setDescription("STEG Electricity Office");
        tx1.setCategory(cat);

        Transaction tx2 = new Transaction();
        tx2.setId(UUID.randomUUID());
        tx2.setBusiness(biz);
        tx2.setType("EXPENSE");
        tx2.setDescription("STEG Electricity Branch");
        tx2.setCategory(cat);

        when(transactionRepository.findActiveById(txId)).thenReturn(Optional.of(tx1));
        when(transactionRepository.searchTransactionsWithCategory(eq(biz.getId()), eq("EXPENSE"), isNull(), isNull(), eq("STEG"), any()))
                .thenReturn(List.of(tx1, tx2));
        when(memoryRepository.findAllVisibleByBusinessId(biz.getId())).thenReturn(List.of());

        service.observeTransaction(biz.getId(), txId);

        ArgumentCaptor<BusinessMemory> captor = ArgumentCaptor.forClass(BusinessMemory.class);
        verify(memoryRepository).save(captor.capture());
        BusinessMemory saved = captor.getValue();
        assertThat(saved.getMemoryType()).isEqualTo("CATEGORIZATION_PREFERENCE");
        assertThat(saved.getStatus()).isEqualTo("PROPOSED");
        assertThat(saved.getSourceType()).isEqualTo("OBSERVED_PATTERN");
        assertThat(saved.getTitle()).contains("Utilities");
    }
}
