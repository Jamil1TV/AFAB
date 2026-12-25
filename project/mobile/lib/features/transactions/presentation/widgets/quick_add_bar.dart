import 'package:afab_mobile/core/error/app_failure.dart';
import 'package:afab_mobile/core/l10n/l10n_extension.dart';
import 'package:afab_mobile/core/money/money_formatter.dart';
import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/presentation/widgets/voice_dictation_button.dart';
import 'package:afab_mobile/features/business/domain/business_providers.dart';
import 'package:afab_mobile/features/categories/domain/category_providers.dart';
import 'package:afab_mobile/features/transactions/data/transaction_dtos.dart';
import 'package:afab_mobile/features/transactions/data/transaction_repository.dart';
import 'package:afab_mobile/features/transactions/domain/nlp_transaction_parser.dart';
import 'package:afab_mobile/features/transactions/domain/transaction_providers.dart';
import 'package:afab_mobile/features/transactions/presentation/widgets/transaction_list_card.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:decimal/decimal.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' as intl;
import 'package:lucide_icons_flutter/lucide_icons.dart';

class QuickAddBar extends ConsumerStatefulWidget {
  const QuickAddBar({super.key});

  @override
  ConsumerState<QuickAddBar> createState() => _QuickAddBarState();
}

class _QuickAddBarState extends ConsumerState<QuickAddBar> {
  final _ctrl = TextEditingController();
  bool _submitting = false;
  bool _aiParsing = false;
  AiTransactionParseDto? _aiResult;

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _runAiParse() async {
    final text = _ctrl.text.trim();
    if (text.length < 2 || _aiParsing) return;
    setState(() => _aiParsing = true);
    try {
      final res = await ref
          .read(aiRepositoryProvider)
          .parseTransaction(
            text: text,
            locale: Localizations.localeOf(context).languageCode,
          );
      if (mounted) setState(() => _aiResult = res);
    } on AppFailure catch (e) {
      if (mounted) AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _aiParsing = false);
    }
  }

  Future<void> _submit(
    ParsedNlpTransaction? parsed,
    String defaultCurrency,
  ) async {
    final l10n = context.l10n;
    var activeAi = _aiResult;
    if (activeAi?.amount == null && (parsed == null || !parsed.isValid)) {
      final text = _ctrl.text.trim();
      if (text.length >= 2) {
        setState(() => _aiParsing = true);
        try {
          activeAi = await ref
              .read(aiRepositoryProvider)
              .parseTransaction(
                text: text,
                locale: Localizations.localeOf(context).languageCode,
              );
          if (mounted) setState(() => _aiResult = activeAi);
        } on AppFailure {
          // Fall through to missing-amount message below.
        } finally {
          if (mounted) setState(() => _aiParsing = false);
        }
      }
    }

    final Decimal? finalAmount = activeAi?.amount ?? parsed?.amount;
    if (finalAmount == null || finalAmount <= Decimal.zero) {
      if (mounted) AfabToast.showError(context, l10n.txQuickAddNoAmount);
      return;
    }

    final today = intl.DateFormat('yyyy-MM-dd', 'en_US').format(DateTime.now());
    final finalType = activeAi != null
        ? TransactionType.fromApi(activeAi.type)
        : (parsed?.type ?? TransactionType.expense);
    final finalCurrency =
        (activeAi?.currency ?? parsed?.currency ?? defaultCurrency)
            .toUpperCase();
    final finalDesc =
        (activeAi?.description != null &&
            activeAi!.description!.trim().isNotEmpty)
        ? activeAi.description!.trim()
        : (parsed?.description ?? _ctrl.text.trim());
    final finalDate =
        activeAi?.transactionDate ?? parsed?.transactionDate ?? today;
    final finalCatId = activeAi?.categoryId ?? parsed?.categoryId;
    final finalPm = activeAi?.paymentMethod != null
        ? PaymentMethod.fromApi(activeAi!.paymentMethod)
        : (parsed?.paymentMethod ?? PaymentMethod.cash);
    final finalTax = activeAi != null
        ? activeAi.taxDeductible
        : (parsed?.taxDeductible ?? false);

    setState(() => _submitting = true);
    try {
      await ref
          .read(transactionRepositoryProvider)
          .createTransaction(
            CreateTransactionPayload(
              type: finalType,
              amount: finalAmount,
              originalCurrency: finalCurrency,
              description: finalDesc,
              transactionDate: finalDate,
              categoryId: finalCatId,
              paymentMethod: finalPm,
              status: TransactionStatus.completed,
              taxDeductible: finalTax,
            ),
          );
      _ctrl.clear();
      _aiResult = null;
      if (!mounted) return;
      invalidateFinanceLedgers(ref);
      AfabToast.showSuccess(context, l10n.txQuickAddSuccess);
      setState(() {});
    } on AppFailure catch (e) {
      if (!mounted) return;
      AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final defaultCurrency =
        ref.watch(activeBusinessProvider)?.currency ?? 'USD';
    final categories = ref.watch(categoryListProvider).value ?? const [];

    final parsed = _ctrl.text.trim().isNotEmpty
        ? NlpTransactionParser.parse(
            _ctrl.text,
            defaultCurrency: defaultCurrency,
            categories: categories,
          )
        : null;

    return AfabCard(
      padding: const EdgeInsets.all(14),
      borderColor: colors.primary.withValues(alpha: 0.25),
      backgroundColor: colors.secondaryBg.withValues(alpha: 0.35),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(LucideIcons.sparkles, size: 16, color: colors.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  l10n.txQuickAddTitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                    color: colors.primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (_ctrl.text.trim().length >= 3)
                TextButton.icon(
                  onPressed: (_submitting || _aiParsing) ? null : _runAiParse,
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  icon: _aiParsing
                      ? SizedBox(
                          width: 13,
                          height: 13,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: colors.primary,
                          ),
                        )
                      : Icon(
                          LucideIcons.wandSparkles,
                          size: 14,
                          color: colors.primary,
                        ),
                  label: Text(
                    _aiParsing
                        ? l10n.txQuickAddAiParsing
                        : l10n.txQuickAddAiParse,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 10),
          LayoutBuilder(
            builder: (context, constraints) {
              final narrow = constraints.maxWidth < 330;
              final inputField = TextFormField(
                controller: _ctrl,
                enabled: !_submitting,
                onChanged: (_) => setState(() => _aiResult = null),
                onFieldSubmitted: (_) {
                  if (_ctrl.text.trim().isNotEmpty) {
                    _submit(parsed, defaultCurrency);
                  }
                },
                textInputAction: TextInputAction.send,
                decoration: InputDecoration(
                  hintText: l10n.txQuickAddHint,
                  isDense: true,
                  suffixIcon: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (_ctrl.text.isNotEmpty)
                        IconButton(
                          constraints: const BoxConstraints.tightFor(
                            width: 32,
                            height: 32,
                          ),
                          padding: EdgeInsets.zero,
                          onPressed: () {
                            _ctrl.clear();
                            setState(() => _aiResult = null);
                          },
                          icon: const Icon(LucideIcons.x, size: 15),
                        ),
                      VoiceDictationButton(
                        uiLocale: Localizations.localeOf(context).languageCode,
                        disabled: _submitting || _aiParsing,
                        borderless: true,
                        onInterimChanged: (_) {},
                        onFinalTranscript: (transcript) {
                          final prev = _ctrl.text.trimRight();
                          _ctrl.text = prev.isEmpty
                              ? transcript
                              : '$prev $transcript';
                          setState(() => _aiResult = null);
                        },
                      ),
                    ],
                  ),
                ),
              );
              final submitBtn = AfabButton(
                label: l10n.txQuickAddSubmit,
                compact: true,
                isLoading: _submitting,
                onPressed: _ctrl.text.trim().isEmpty
                    ? null
                    : () => _submit(parsed, defaultCurrency),
              );
              if (narrow) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    inputField,
                    const SizedBox(height: 8),
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: submitBtn,
                    ),
                  ],
                );
              }
              return Row(
                children: [
                  Expanded(child: inputField),
                  const SizedBox(width: 8),
                  submitBtn,
                ],
              );
            },
          ),
          if (_aiResult != null || parsed != null) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  '${l10n.txQuickAddParsedAs}:',
                  style: Theme.of(context).textTheme.labelSmall,
                ),
                AfabStatusBadge(
                  label:
                      (_aiResult != null
                              ? TransactionType.fromApi(_aiResult!.type)
                              : parsed!.type) ==
                          TransactionType.income
                      ? l10n.txTypeIncome
                      : l10n.txTypeExpense,
                  variant:
                      (_aiResult != null
                              ? TransactionType.fromApi(_aiResult!.type)
                              : parsed!.type) ==
                          TransactionType.income
                      ? AfabBadgeVariant.success
                      : AfabBadgeVariant.primary,
                ),
                if ((_aiResult?.amount ?? parsed?.amount) != null)
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: AfabStatusBadge(
                      label: MoneyFormatter.formatDecimal(
                        (_aiResult?.amount ?? parsed?.amount)!,
                        currency:
                            (_aiResult?.currency ??
                                    parsed?.currency ??
                                    defaultCurrency)
                                .toUpperCase(),
                      ),
                      variant: AfabBadgeVariant.info,
                    ),
                  ),
                if ((_aiResult?.categoryName ?? parsed?.categoryName) != null)
                  AfabStatusBadge(
                    label: (_aiResult?.categoryName ?? parsed?.categoryName)!,
                    variant: AfabBadgeVariant.neutral,
                  ),
                AfabStatusBadge(
                  label: localizedPaymentMethodLabel(
                    context,
                    _aiResult?.paymentMethod != null
                        ? PaymentMethod.fromApi(_aiResult!.paymentMethod)
                        : (parsed?.paymentMethod ?? PaymentMethod.cash),
                  ),
                  variant: AfabBadgeVariant.neutral,
                ),
                if ((_aiResult?.transactionDate ?? parsed?.transactionDate) !=
                    null)
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: AfabStatusBadge(
                      label:
                          (_aiResult?.transactionDate ??
                          parsed?.transactionDate)!,
                      variant: AfabBadgeVariant.neutral,
                    ),
                  ),
                if (_aiResult?.taxDeductible == true ||
                    parsed?.taxDeductible == true)
                  AfabStatusBadge(
                    label: l10n.txBadgeTax,
                    variant: AfabBadgeVariant.info,
                  ),
                if (_aiResult?.duplicateWarning != null)
                  AfabStatusBadge(
                    label: _aiResult!.duplicateWarning!,
                    variant: AfabBadgeVariant.warning,
                  ),
                if (_aiResult?.outlierWarning != null)
                  AfabStatusBadge(
                    label: _aiResult!.outlierWarning!,
                    variant: AfabBadgeVariant.warning,
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
