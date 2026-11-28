package com.afab.ai;

import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiTransactionParseRequest;
import com.afab.ai.dto.AiTransactionParseResponseDTO;
import com.afab.ai.dto.AiTransactionSuggestRequest;
import com.afab.ai.dto.AiTransactionSuggestResponseDTO;
import com.afab.ai.service.AiTransactionAssistService;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.domain.Category;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.CategoryRepository;
import com.afab.finance.repository.TransactionRepository;
import com.afab.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiTransactionAssistServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private CategoryRepository categoryRepository;
    @Mock private TransactionRepository transactionRepository;
    @Mock private BusinessMemoryRepository memoryRepository;

    private AiTransactionAssistService service;
    private Business biz;
    private Category fuelCat;
    private Category utilCat;
    private Category salesCat;

    @BeforeEach
    void setUp() {
        service = new AiTransactionAssistService(
                currentBusinessService, categoryRepository, transactionRepository, memoryRepository
        );
        User owner = new User("Alice", "Owner", "alice@test.io", "hash");
        biz = new Business(owner, "Tunisia SME", "TND");
        biz.setId(UUID.randomUUID());

        fuelCat = new Category("Fuel & Transport", "EXPENSE", "fuel", "#f59e0b");
        fuelCat.setId(UUID.randomUUID());
        fuelCat.setBusiness(biz);
        utilCat = new Category("Utilities", "EXPENSE", "zap", "#0ea5e9");
        utilCat.setId(UUID.randomUUID());
        utilCat.setBusiness(biz);
        salesCat = new Category("Sales", "INCOME", "trending-up", "#10b981");
        salesCat.setId(UUID.randomUUID());
        salesCat.setBusiness(biz);

        when(currentBusinessService.getCurrentBusiness("alice@test.io")).thenReturn(biz);
        when(categoryRepository.findAllForBusiness(biz.getId())).thenReturn(List.of(fuelCat, utilCat, salesCat));
    }

    @Test
    @DisplayName("Parses Tunisian Derja / Arabizi expense with currency, relative date, payment method and category")
    void parsesDerjaArabiziExpense() {
        when(memoryRepository.findByBusinessIdAndStatus(biz.getId(), "APPROVED")).thenReturn(List.of());
        when(transactionRepository.searchTransactionsWithCategory(any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(transactionRepository.findPotentialDuplicates(any(), isNull(), any(), anyString(), any(), any())).thenReturn(List.of());

        AiTransactionParseRequest req = new AiTransactionParseRequest();
        req.setText("Khalast 145 dinar essence Total lbereh cash");

        AiTransactionParseResponseDTO res = service.parse("alice@test.io", req);

        assertThat(res.type()).isEqualTo("EXPENSE");
        assertThat(res.amount()).isEqualByComparingTo("145");
        assertThat(res.currency()).isEqualTo("TND");
        assertThat(res.transactionDate()).isEqualTo(LocalDate.now().minusDays(1).toString());
        assertThat(res.paymentMethod()).isEqualTo("CASH");
        assertThat(res.categoryId()).isEqualTo(fuelCat.getId());
        assertThat(res.detectedLanguage()).isEqualTo("AR_DERJA_ARABIZI");
    }

    @Test
    @DisplayName("Resolves category from approved Business Memory rule and warns on duplicate + outlier")
    void suggestsCategoryFromBusinessMemoryAndFlagsDuplicateOutlier() {
        BusinessMemory mem = new BusinessMemory();
        mem.setId(UUID.randomUUID());
        mem.setMemoryType("CATEGORIZATION_PREFERENCE");
        mem.setTitle("STEG billing");
        mem.setContent("Always classify STEG bills under Utilities.");
        when(memoryRepository.findByBusinessIdAndStatus(biz.getId(), "APPROVED")).thenReturn(List.of(mem));

        Transaction dupTx = new Transaction();
        dupTx.setAmount(new BigDecimal("420.00"));
        dupTx.setTransactionDate(LocalDate.now().minusDays(1));
        when(transactionRepository.findPotentialDuplicates(eq(biz.getId()), isNull(), eq(new BigDecimal("420.00")), eq("STEG facture"), any(), any()))
                .thenReturn(List.of(dupTx));

        List<Transaction> pastUtil = List.of(
                txWithAmount("90.00", utilCat),
                txWithAmount("95.00", utilCat),
                txWithAmount("100.00", utilCat),
                txWithAmount("95.00", utilCat)
        );
        when(transactionRepository.searchTransactionsWithCategory(eq(biz.getId()), eq("EXPENSE"), any(), any(), isNull(), any()))
                .thenReturn(pastUtil);

        AiTransactionSuggestRequest req = new AiTransactionSuggestRequest();
        req.setType("EXPENSE");
        req.setDescription("STEG facture");
        req.setAmount(new BigDecimal("420.00"));

        AiTransactionSuggestResponseDTO res = service.suggest("alice@test.io", req);

        assertThat(res.suggestedCategoryId()).isEqualTo(utilCat.getId());
        assertThat(res.categoryReason()).isEqualTo("Business Memory rule");
        assertThat(res.duplicateWarning()).contains("Possible duplicate");
        assertThat(res.outlierWarning()).contains("Unusually high");
    }

    private Transaction txWithAmount(String amt, Category cat) {
        Transaction t = new Transaction();
        t.setAmount(new BigDecimal(amt));
        t.setCategory(cat);
        return t;
    }
}
