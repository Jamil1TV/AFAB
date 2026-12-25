import 'package:afab_mobile/core/money/money_formatter.dart';
import 'package:decimal/decimal.dart';
import 'package:flutter/foundation.dart';

enum CurrencyRegion { all, major, mena, asia }

@immutable
class CurrencyCatalogEntry {
  const CurrencyCatalogEntry({
    required this.code,
    required this.symbol,
    required this.name,
    required this.region,
  });

  final String code;
  final String symbol;
  final String name;
  final CurrencyRegion region;
}

abstract final class CurrencyCatalog {
  /// Full 16-currency coverage across Converter, Risk Simulator, and Directory.
  static const List<CurrencyCatalogEntry> core16 = [
    CurrencyCatalogEntry(
      code: 'USD',
      symbol: '\$',
      name: 'US Dollar',
      region: CurrencyRegion.major,
    ),
    CurrencyCatalogEntry(
      code: 'EUR',
      symbol: '€',
      name: 'Euro',
      region: CurrencyRegion.major,
    ),
    CurrencyCatalogEntry(
      code: 'TND',
      symbol: 'DT',
      name: 'Tunisian Dinar',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'QAR',
      symbol: 'QR',
      name: 'Qatari Riyal',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'GBP',
      symbol: '£',
      name: 'British Pound',
      region: CurrencyRegion.major,
    ),
    CurrencyCatalogEntry(
      code: 'AED',
      symbol: 'DH',
      name: 'UAE Dirham',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'SAR',
      symbol: 'SR',
      name: 'Saudi Riyal',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'CAD',
      symbol: 'C\$',
      name: 'Canadian Dollar',
      region: CurrencyRegion.major,
    ),
    CurrencyCatalogEntry(
      code: 'JPY',
      symbol: '¥',
      name: 'Japanese Yen',
      region: CurrencyRegion.asia,
    ),
    CurrencyCatalogEntry(
      code: 'CHF',
      symbol: 'CHF',
      name: 'Swiss Franc',
      region: CurrencyRegion.major,
    ),
    CurrencyCatalogEntry(
      code: 'KWD',
      symbol: 'KD',
      name: 'Kuwaiti Dinar',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'MAD',
      symbol: 'MAD',
      name: 'Moroccan Dirham',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'TRY',
      symbol: '₺',
      name: 'Turkish Lira',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'EGP',
      symbol: 'E£',
      name: 'Egyptian Pound',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'AUD',
      symbol: 'A\$',
      name: 'Australian Dollar',
      region: CurrencyRegion.asia,
    ),
    CurrencyCatalogEntry(
      code: 'CNY',
      symbol: '¥',
      name: 'Chinese Yuan',
      region: CurrencyRegion.asia,
    ),
  ];

  /// Extended targets for business currency migration (`INT-02`).
  static const List<CurrencyCatalogEntry> migrationTargets = [
    ...core16,
    CurrencyCatalogEntry(
      code: 'BHD',
      symbol: 'BD',
      name: 'Bahraini Dinar',
      region: CurrencyRegion.mena,
    ),
    CurrencyCatalogEntry(
      code: 'OMR',
      symbol: 'OR',
      name: 'Omani Rial',
      region: CurrencyRegion.mena,
    ),
  ];

  static CurrencyCatalogEntry? findByCode(String code) {
    final upper = code.toUpperCase();
    for (final entry in migrationTargets) {
      if (entry.code == upper) return entry;
    }
    return null;
  }

  static CurrencyRegion regionOf(String code) =>
      findByCode(code)?.region ?? CurrencyRegion.major;
}

@immutable
class CurrencyPairDto {
  const CurrencyPairDto({
    required this.symbol,
    required this.base,
    required this.target,
    required this.rate,
    required this.change24h,
    required this.high24h,
    required this.low24h,
    this.sparkline = const [],
  });

  final String symbol;
  final String base;
  final String target;
  final Decimal rate;
  final double change24h;
  final Decimal high24h;
  final Decimal low24h;
  final List<double> sparkline;

  bool matchesRegion(CurrencyRegion region) {
    if (region == CurrencyRegion.all) return true;
    return CurrencyCatalog.regionOf(target) == region;
  }

  factory CurrencyPairDto.fromJson(Map<String, dynamic> json) {
    final rawSpark = json['sparkline'] as List<dynamic>? ?? const [];
    return CurrencyPairDto(
      symbol: (json['symbol'] ?? '').toString(),
      base: (json['base'] ?? 'USD').toString().toUpperCase(),
      target: (json['target'] ?? 'EUR').toString().toUpperCase(),
      rate: MoneyFormatter.parseDecimal(json['rate']),
      change24h: (json['change24h'] as num?)?.toDouble() ?? 0.0,
      high24h: MoneyFormatter.parseDecimal(json['high24h']),
      low24h: MoneyFormatter.parseDecimal(json['low24h']),
      sparkline: rawSpark.whereType<num>().map((e) => e.toDouble()).toList(),
    );
  }
}

@immutable
class HistoricalRatePointDto {
  const HistoricalRatePointDto({required this.date, required this.rate});

  final String date;
  final double rate;

  factory HistoricalRatePointDto.fromJson(Map<String, dynamic> json) {
    return HistoricalRatePointDto(
      date: (json['date'] ?? '').toString(),
      rate: (json['rate'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

@immutable
class CurrencyConversionResultDto {
  const CurrencyConversionResultDto({
    required this.from,
    required this.to,
    required this.amount,
    required this.exchangeRate,
    required this.convertedAmount,
  });

  final String from;
  final String to;
  final Decimal amount;
  final Decimal exchangeRate;
  final Decimal convertedAmount;

  factory CurrencyConversionResultDto.fromJson(Map<String, dynamic> json) {
    return CurrencyConversionResultDto(
      from: (json['from'] ?? 'USD').toString().toUpperCase(),
      to: (json['to'] ?? 'EUR').toString().toUpperCase(),
      amount: MoneyFormatter.parseDecimal(json['amount']),
      exchangeRate: MoneyFormatter.parseDecimal(json['exchangeRate']),
      convertedAmount: MoneyFormatter.parseDecimal(json['convertedAmount']),
    );
  }
}

@immutable
class CurrencyChangePreviewDto {
  const CurrencyChangePreviewDto({
    required this.oldCurrency,
    required this.newCurrency,
    required this.exchangeRate,
    required this.transactionsCount,
    required this.currentNetBalance,
    required this.projectedNetBalance,
  });

  final String oldCurrency;
  final String newCurrency;
  final Decimal exchangeRate;
  final int transactionsCount;
  final Decimal currentNetBalance;
  final Decimal projectedNetBalance;

  factory CurrencyChangePreviewDto.fromJson(Map<String, dynamic> json) {
    return CurrencyChangePreviewDto(
      oldCurrency: (json['oldCurrency'] ?? 'USD').toString().toUpperCase(),
      newCurrency: (json['newCurrency'] ?? 'EUR').toString().toUpperCase(),
      exchangeRate: MoneyFormatter.parseDecimal(json['exchangeRate']),
      transactionsCount: (json['transactionsCount'] as num?)?.toInt() ?? 0,
      currentNetBalance: MoneyFormatter.parseDecimal(json['currentNetBalance']),
      projectedNetBalance: MoneyFormatter.parseDecimal(
        json['projectedNetBalance'],
      ),
    );
  }
}

@immutable
class CurrencyChangeResultDto {
  const CurrencyChangeResultDto({
    required this.oldCurrency,
    required this.newCurrency,
    required this.exchangeRate,
    required this.convertedTransactionsCount,
    required this.preservedHistoricalTransactionsCount,
    required this.success,
    required this.message,
  });

  final String oldCurrency;
  final String newCurrency;
  final Decimal exchangeRate;
  final int convertedTransactionsCount;
  final int preservedHistoricalTransactionsCount;
  final bool success;
  final String message;

  factory CurrencyChangeResultDto.fromJson(Map<String, dynamic> json) {
    return CurrencyChangeResultDto(
      oldCurrency: (json['oldCurrency'] ?? 'USD').toString().toUpperCase(),
      newCurrency: (json['newCurrency'] ?? 'EUR').toString().toUpperCase(),
      exchangeRate: MoneyFormatter.parseDecimal(json['exchangeRate']),
      convertedTransactionsCount:
          (json['convertedTransactionsCount'] as num?)?.toInt() ?? 0,
      preservedHistoricalTransactionsCount:
          (json['preservedHistoricalTransactionsCount'] as num?)?.toInt() ?? 0,
      success: json['success'] as bool? ?? false,
      message: (json['message'] ?? '').toString(),
    );
  }
}

@immutable
class FxRateAlert {
  const FxRateAlert({
    required this.id,
    required this.pair,
    required this.base,
    required this.target,
    required this.condition,
    required this.targetRate,
    this.active = true,
    required this.createdAt,
  });

  final String id;
  final String pair;
  final String base;
  final String target;
  final String condition; // 'above' | 'below'
  final Decimal targetRate;
  final bool active;
  final String createdAt;

  bool isTriggered(Decimal? currentRate) {
    if (!active || currentRate == null) return false;
    return condition == 'above'
        ? currentRate >= targetRate
        : currentRate <= targetRate;
  }

  FxRateAlert copyWith({bool? active}) {
    return FxRateAlert(
      id: id,
      pair: pair,
      base: base,
      target: target,
      condition: condition,
      targetRate: targetRate,
      active: active ?? this.active,
      createdAt: createdAt,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'pair': pair,
    'base': base,
    'target': target,
    'condition': condition,
    'targetRate': targetRate.toString(),
    'active': active,
    'createdAt': createdAt,
  };

  factory FxRateAlert.fromJson(Map<String, dynamic> json) {
    return FxRateAlert(
      id: (json['id'] ?? '').toString(),
      pair: (json['pair'] ?? '').toString(),
      base: (json['base'] ?? 'USD').toString().toUpperCase(),
      target: (json['target'] ?? 'EUR').toString().toUpperCase(),
      condition: (json['condition'] ?? 'above').toString(),
      targetRate: MoneyFormatter.parseDecimal(json['targetRate']),
      active: json['active'] as bool? ?? true,
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }
}

@immutable
class FxRiskScenario {
  const FxRiskScenario({
    required this.shiftPct,
    required this.effectiveRate,
    required this.projectedValue,
    required this.deltaValue,
  });

  final double shiftPct;
  final Decimal effectiveRate;
  final Decimal projectedValue;
  final Decimal deltaValue;
}

abstract final class FxRiskCalculator {
  static const List<double> defaultShiftsPct = [3.0, 1.5, 0.0, -1.5, -3.0];

  static List<FxRiskScenario> calculate({
    required Decimal foreignAmount,
    required Decimal spotRate,
    required int paymentTermsDays,
  }) {
    final spotValue = (foreignAmount * spotRate).round(scale: 4);
    final termScale = paymentTermsDays >= 90
        ? 1.5
        : (paymentTermsDays >= 60
              ? 1.25
              : (paymentTermsDays <= 15 ? 0.7 : 1.0));

    return [
      for (final baseShift in defaultShiftsPct)
        _buildScenario(
          shiftPct: baseShift == 0.0
              ? 0.0
              : double.parse((baseShift * termScale).toStringAsFixed(2)),
          foreignAmount: foreignAmount,
          spotRate: spotRate,
          spotValue: spotValue,
        ),
    ];
  }

  static FxRiskScenario _buildScenario({
    required double shiftPct,
    required Decimal foreignAmount,
    required Decimal spotRate,
    required Decimal spotValue,
  }) {
    final multiplier = Decimal.parse(
      (1.0 + shiftPct / 100.0).toStringAsFixed(6),
    );
    final effRate = (spotRate * multiplier).round(scale: 6);
    final projected = (foreignAmount * effRate).round(scale: 4);
    final delta = (projected - spotValue).round(scale: 4);
    return FxRiskScenario(
      shiftPct: shiftPct,
      effectiveRate: effRate,
      projectedValue: projected,
      deltaValue: delta,
    );
  }
}

// ---------------------------------------------------------------------------
// Advanced Currency Intelligence & Server-Synced FX Alerts DTOs
// ---------------------------------------------------------------------------

@immutable
class DetailedHistoryDto {
  const DetailedHistoryDto({
    required this.fromCurrency,
    required this.toCurrency,
    required this.timeframe,
    required this.source,
    this.isSynthetic = false,
    required this.currentRate,
    required this.changePercent,
    required this.annualizedVolatilityPct,
    required this.maxDrawdownPct,
  });

  final String fromCurrency;
  final String toCurrency;
  final String timeframe;
  final String source;
  final bool isSynthetic;
  final double currentRate;
  final double changePercent;
  final double annualizedVolatilityPct;
  final double maxDrawdownPct;

  factory DetailedHistoryDto.fromJson(Map<String, dynamic> json) {
    return DetailedHistoryDto(
      fromCurrency: (json['fromCurrency'] ?? '').toString(),
      toCurrency: (json['toCurrency'] ?? '').toString(),
      timeframe: (json['timeframe'] ?? '1M').toString(),
      source: (json['source'] ?? 'LIVE_FEED').toString(),
      isSynthetic: json['isSynthetic'] as bool? ?? false,
      currentRate: (json['currentRate'] as num?)?.toDouble() ?? 1.0,
      changePercent: (json['changePercent'] as num?)?.toDouble() ?? 0.0,
      annualizedVolatilityPct:
          (json['annualizedVolatilityPct'] as num?)?.toDouble() ?? 0.0,
      maxDrawdownPct: (json['maxDrawdownPct'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

@immutable
class FxShockPointDto {
  const FxShockPointDto({
    required this.shockLabel,
    required this.shockPercent,
    required this.shockedRate,
    required this.openReceivablesImpactBase,
    required this.annualRecurringNetImpactBase,
    required this.totalForwardImpactBase,
    required this.settledReferenceDeltaBase,
  });

  final String shockLabel;
  final double shockPercent;
  final Decimal shockedRate;
  final Decimal openReceivablesImpactBase;
  final Decimal annualRecurringNetImpactBase;
  final Decimal totalForwardImpactBase;
  final Decimal settledReferenceDeltaBase;

  factory FxShockPointDto.fromJson(Map<String, dynamic> json) {
    return FxShockPointDto(
      shockLabel: (json['shockLabel'] ?? '').toString(),
      shockPercent: (json['shockPercent'] as num?)?.toDouble() ?? 0.0,
      shockedRate: MoneyFormatter.parseDecimal(json['shockedRate']),
      openReceivablesImpactBase: MoneyFormatter.parseDecimal(
        json['openReceivablesImpactBase'],
      ),
      annualRecurringNetImpactBase: MoneyFormatter.parseDecimal(
        json['annualRecurringNetImpactBase'],
      ),
      totalForwardImpactBase: MoneyFormatter.parseDecimal(
        json['totalForwardImpactBase'],
      ),
      settledReferenceDeltaBase: MoneyFormatter.parseDecimal(
        json['settledReferenceDeltaBase'],
      ),
    );
  }
}

@immutable
class CurrencyExposureItemDto {
  const CurrencyExposureItemDto({
    required this.currency,
    required this.spotRateToBase,
    required this.change30dPct,
    required this.annualizedVolatilityPct,
    required this.worst30dMovePct,
    required this.rateSource,
    required this.settledTxCount,
    required this.settledNetBase,
    required this.openInvoiceCount,
    required this.overdueInvoiceCount,
    required this.openInvoicesBase,
    required this.recurringAnnualNetBase,
    this.shockMatrix = const [],
  });

  final String currency;
  final Decimal spotRateToBase;
  final double change30dPct;
  final double annualizedVolatilityPct;
  final double worst30dMovePct;
  final String rateSource;
  final int settledTxCount;
  final Decimal settledNetBase;
  final int openInvoiceCount;
  final int overdueInvoiceCount;
  final Decimal openInvoicesBase;
  final Decimal recurringAnnualNetBase;
  final List<FxShockPointDto> shockMatrix;

  factory CurrencyExposureItemDto.fromJson(Map<String, dynamic> json) {
    final rawShocks = json['shockMatrix'] as List<dynamic>? ?? const [];
    return CurrencyExposureItemDto(
      currency: (json['currency'] ?? '').toString(),
      spotRateToBase: MoneyFormatter.parseDecimal(json['spotRateToBase']),
      change30dPct: (json['change30dPct'] as num?)?.toDouble() ?? 0.0,
      annualizedVolatilityPct:
          (json['annualizedVolatilityPct'] as num?)?.toDouble() ?? 0.0,
      worst30dMovePct: (json['worst30dMovePct'] as num?)?.toDouble() ?? 0.0,
      rateSource: (json['rateSource'] ?? '').toString(),
      settledTxCount: (json['settledTxCount'] as num?)?.toInt() ?? 0,
      settledNetBase: MoneyFormatter.parseDecimal(json['settledNetBase']),
      openInvoiceCount: (json['openInvoiceCount'] as num?)?.toInt() ?? 0,
      overdueInvoiceCount: (json['overdueInvoiceCount'] as num?)?.toInt() ?? 0,
      openInvoicesBase: MoneyFormatter.parseDecimal(json['openInvoicesBase']),
      recurringAnnualNetBase: MoneyFormatter.parseDecimal(
        json['recurringAnnualNetBase'],
      ),
      shockMatrix: rawShocks
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => FxShockPointDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

@immutable
class RecentFxTransactionDto {
  const RecentFxTransactionDto({
    required this.id,
    required this.type,
    required this.description,
    required this.transactionDate,
    required this.originalAmount,
    required this.originalCurrency,
    required this.convertedAmount,
    required this.baseCurrency,
    required this.bookedExchangeRate,
    required this.fxRateSource,
    required this.revaluationDeltaBase,
    required this.pctDiffVsSpot,
  });

  final String id;
  final String type;
  final String description;
  final String transactionDate;
  final Decimal originalAmount;
  final String originalCurrency;
  final Decimal convertedAmount;
  final String baseCurrency;
  final Decimal bookedExchangeRate;
  final String fxRateSource;
  final Decimal revaluationDeltaBase;
  final double pctDiffVsSpot;

  factory RecentFxTransactionDto.fromJson(Map<String, dynamic> json) {
    return RecentFxTransactionDto(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      transactionDate: (json['transactionDate'] ?? '').toString(),
      originalAmount: MoneyFormatter.parseDecimal(json['originalAmount']),
      originalCurrency: (json['originalCurrency'] ?? '').toString(),
      convertedAmount: MoneyFormatter.parseDecimal(json['convertedAmount']),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      bookedExchangeRate: MoneyFormatter.parseDecimal(
        json['bookedExchangeRate'],
      ),
      fxRateSource: (json['fxRateSource'] ?? 'LEGACY_UNKNOWN').toString(),
      revaluationDeltaBase: MoneyFormatter.parseDecimal(
        json['revaluationDeltaBase'],
      ),
      pctDiffVsSpot: (json['pctDiffVsSpot'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

@immutable
class CurrencyIntelligenceDto {
  const CurrencyIntelligenceDto({
    required this.baseCurrency,
    required this.overallRiskLevel,
    required this.settledTotalBaseVolume,
    required this.settledForeignBaseVolume,
    required this.settledForeignSharePct,
    required this.liveFeedTxCount,
    required this.manualRateTxCount,
    required this.legacyUnknownTxCount,
    required this.totalOpenForeignReceivablesBase,
    required this.openForeignInvoicesCount,
    required this.totalSettledRevaluationDeltaBase,
    required this.portfolioWeightedVolatilityPct,
    this.exposures = const [],
    this.recentForeignTransactions = const [],
    this.aiBrief,
    this.aiModel,
    this.aiBriefStatus,
    this.memoryNotes = const [],
    required this.disclaimer,
  });

  final String baseCurrency;
  final String overallRiskLevel;
  final Decimal settledTotalBaseVolume;
  final Decimal settledForeignBaseVolume;
  final double settledForeignSharePct;
  final int liveFeedTxCount;
  final int manualRateTxCount;
  final int legacyUnknownTxCount;
  final Decimal totalOpenForeignReceivablesBase;
  final int openForeignInvoicesCount;
  final Decimal totalSettledRevaluationDeltaBase;
  final double portfolioWeightedVolatilityPct;
  final List<CurrencyExposureItemDto> exposures;
  final List<RecentFxTransactionDto> recentForeignTransactions;
  final String? aiBrief;
  final String? aiModel;
  final String? aiBriefStatus;
  final List<String> memoryNotes;
  final String disclaimer;

  factory CurrencyIntelligenceDto.fromJson(Map<String, dynamic> json) {
    final rawExp = json['exposures'] as List<dynamic>? ?? const [];
    final rawTx =
        json['recentForeignTransactions'] as List<dynamic>? ?? const [];
    final rawMem = json['memoryNotes'] as List<dynamic>? ?? const [];
    return CurrencyIntelligenceDto(
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      overallRiskLevel: (json['overallRiskLevel'] ?? 'LOW').toString(),
      settledTotalBaseVolume: MoneyFormatter.parseDecimal(
        json['settledTotalBaseVolume'],
      ),
      settledForeignBaseVolume: MoneyFormatter.parseDecimal(
        json['settledForeignBaseVolume'],
      ),
      settledForeignSharePct:
          (json['settledForeignSharePct'] as num?)?.toDouble() ?? 0.0,
      liveFeedTxCount: (json['liveFeedTxCount'] as num?)?.toInt() ?? 0,
      manualRateTxCount: (json['manualRateTxCount'] as num?)?.toInt() ?? 0,
      legacyUnknownTxCount:
          (json['legacyUnknownTxCount'] as num?)?.toInt() ?? 0,
      totalOpenForeignReceivablesBase: MoneyFormatter.parseDecimal(
        json['totalOpenForeignReceivablesBase'],
      ),
      openForeignInvoicesCount:
          (json['openForeignInvoicesCount'] as num?)?.toInt() ?? 0,
      totalSettledRevaluationDeltaBase: MoneyFormatter.parseDecimal(
        json['totalSettledRevaluationDeltaBase'],
      ),
      portfolioWeightedVolatilityPct:
          (json['portfolioWeightedVolatilityPct'] as num?)?.toDouble() ?? 0.0,
      exposures: rawExp
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                CurrencyExposureItemDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      recentForeignTransactions: rawTx
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                RecentFxTransactionDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      aiBrief: json['aiBrief']?.toString(),
      aiModel: json['aiModel']?.toString(),
      aiBriefStatus: json['aiBriefStatus']?.toString(),
      memoryNotes: rawMem.map((e) => e.toString()).toList(),
      disclaimer: (json['disclaimer'] ?? '').toString(),
    );
  }
}

@immutable
class FxStressTestResponseDto {
  const FxStressTestResponseDto({
    required this.baseCurrency,
    required this.horizonMonths,
    required this.totalForwardImpactBase,
    required this.openReceivablesImpactBase,
    required this.recurringHorizonImpactBase,
    required this.marginImpactVs30dProfitPct,
    required this.severity,
    required this.summary,
  });

  final String baseCurrency;
  final int horizonMonths;
  final Decimal totalForwardImpactBase;
  final Decimal openReceivablesImpactBase;
  final Decimal recurringHorizonImpactBase;
  final Decimal marginImpactVs30dProfitPct;
  final String severity;
  final String summary;

  factory FxStressTestResponseDto.fromJson(Map<String, dynamic> json) {
    return FxStressTestResponseDto(
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      horizonMonths: (json['horizonMonths'] as num?)?.toInt() ?? 12,
      totalForwardImpactBase: MoneyFormatter.parseDecimal(
        json['totalForwardImpactBase'],
      ),
      openReceivablesImpactBase: MoneyFormatter.parseDecimal(
        json['openReceivablesImpactBase'],
      ),
      recurringHorizonImpactBase: MoneyFormatter.parseDecimal(
        json['recurringHorizonImpactBase'],
      ),
      marginImpactVs30dProfitPct: MoneyFormatter.parseDecimal(
        json['marginImpactVs30dProfitPct'],
      ),
      severity: (json['severity'] ?? 'WATCH').toString(),
      summary: (json['summary'] ?? '').toString(),
    );
  }
}

@immutable
class TransactionFxExplanationDto {
  const TransactionFxExplanationDto({
    required this.transactionId,
    required this.description,
    required this.transactionDate,
    required this.originalAmount,
    required this.originalCurrency,
    required this.baseCurrency,
    required this.bookedExchangeRate,
    required this.bookedConvertedAmount,
    required this.fxRateSource,
    required this.currentSpotRate,
    required this.currentSpotEquivalent,
    required this.revaluationDeltaBase,
    required this.pctDiffVsSpot,
    required this.explanation,
  });

  final String transactionId;
  final String description;
  final String transactionDate;
  final Decimal originalAmount;
  final String originalCurrency;
  final String baseCurrency;
  final Decimal bookedExchangeRate;
  final Decimal bookedConvertedAmount;
  final String fxRateSource;
  final Decimal currentSpotRate;
  final Decimal currentSpotEquivalent;
  final Decimal revaluationDeltaBase;
  final double pctDiffVsSpot;
  final String explanation;

  factory TransactionFxExplanationDto.fromJson(Map<String, dynamic> json) {
    return TransactionFxExplanationDto(
      transactionId: (json['transactionId'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      transactionDate: (json['transactionDate'] ?? '').toString(),
      originalAmount: MoneyFormatter.parseDecimal(json['originalAmount']),
      originalCurrency: (json['originalCurrency'] ?? '').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      bookedExchangeRate: MoneyFormatter.parseDecimal(
        json['bookedExchangeRate'],
      ),
      bookedConvertedAmount: MoneyFormatter.parseDecimal(
        json['bookedConvertedAmount'],
      ),
      fxRateSource: (json['fxRateSource'] ?? '').toString(),
      currentSpotRate: MoneyFormatter.parseDecimal(json['currentSpotRate']),
      currentSpotEquivalent: MoneyFormatter.parseDecimal(
        json['currentSpotEquivalent'],
      ),
      revaluationDeltaBase: MoneyFormatter.parseDecimal(
        json['revaluationDeltaBase'],
      ),
      pctDiffVsSpot: (json['pctDiffVsSpot'] as num?)?.toDouble() ?? 0.0,
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

@immutable
class CloudFxAlertDto {
  const CloudFxAlertDto({
    required this.id,
    required this.pairSymbol,
    required this.baseCurrency,
    required this.targetCurrency,
    required this.alertType,
    required this.thresholdValue,
    required this.currentObservedValue,
    required this.notifyEmail,
    required this.active,
    this.notes,
  });

  final String id;
  final String pairSymbol;
  final String baseCurrency;
  final String targetCurrency;
  final String alertType;
  final Decimal thresholdValue;
  final Decimal currentObservedValue;
  final bool notifyEmail;
  final bool active;
  final String? notes;

  factory CloudFxAlertDto.fromJson(Map<String, dynamic> json) {
    return CloudFxAlertDto(
      id: (json['id'] ?? '').toString(),
      pairSymbol: (json['pairSymbol'] ?? '').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      targetCurrency: (json['targetCurrency'] ?? 'EUR').toString(),
      alertType: (json['alertType'] ?? 'TARGET_ABOVE').toString(),
      thresholdValue: MoneyFormatter.parseDecimal(json['thresholdValue']),
      currentObservedValue: MoneyFormatter.parseDecimal(
        json['currentObservedValue'],
      ),
      notifyEmail: json['notifyEmail'] as bool? ?? true,
      active: json['active'] as bool? ?? true,
      notes: json['notes']?.toString(),
    );
  }
}

@immutable
class FxAlertEvaluationSummaryDto {
  const FxAlertEvaluationSummaryDto({
    required this.evaluatedCount,
    required this.triggeredCount,
    this.alerts = const [],
  });

  final int evaluatedCount;
  final int triggeredCount;
  final List<CloudFxAlertDto> alerts;

  factory FxAlertEvaluationSummaryDto.fromJson(Map<String, dynamic> json) {
    final raw = json['alerts'] as List<dynamic>? ?? const [];
    return FxAlertEvaluationSummaryDto(
      evaluatedCount: (json['evaluatedCount'] as num?)?.toInt() ?? 0,
      triggeredCount: (json['triggeredCount'] as num?)?.toInt() ?? 0,
      alerts: raw
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => CloudFxAlertDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}
