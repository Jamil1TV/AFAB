import 'package:afab_mobile/core/error/error_mapper.dart';
import 'package:afab_mobile/core/network/dio_client.dart';
import 'package:afab_mobile/features/currencies/data/currency_dtos.dart';
import 'package:decimal/decimal.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class CurrenciesRepository {
  CurrenciesRepository(this.dio);

  final Dio dio;

  Future<List<CurrencyPairDto>> getMarketRates({
    required String base,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/currencies/rates',
        queryParameters: {'base': base.toUpperCase()},
        cancelToken: cancelToken,
      );
      final list = res.data ?? const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map(CurrencyPairDto.fromJson)
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<HistoricalRatePointDto>> getHistoricalRates({
    required String from,
    required String to,
    required String timeframe,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/currencies/history',
        queryParameters: {
          'from': from.toUpperCase(),
          'to': to.toUpperCase(),
          'timeframe': timeframe.toUpperCase(),
        },
        cancelToken: cancelToken,
      );
      final list = res.data ?? const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map(HistoricalRatePointDto.fromJson)
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CurrencyConversionResultDto> convert({
    required String from,
    required String to,
    required Decimal amount,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/currencies/convert',
        queryParameters: {
          'from': from.toUpperCase(),
          'to': to.toUpperCase(),
          'amount': amount.toString(),
        },
        cancelToken: cancelToken,
      );
      return CurrencyConversionResultDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CurrencyChangePreviewDto> previewBusinessCurrencyChange({
    required String newCurrency,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/currencies/business/preview',
        queryParameters: {'newCurrency': newCurrency.toUpperCase()},
        cancelToken: cancelToken,
      );
      return CurrencyChangePreviewDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CurrencyChangeResultDto> changeBusinessCurrency({
    required String newCurrency,
  }) async {
    try {
      // Policy P1.1: historical transactions are immutable (`convertExistingTransactions: false`).
      final res = await dio.post<Map<String, dynamic>>(
        '/currencies/business/change',
        data: {
          'newCurrency': newCurrency.toUpperCase(),
          'convertExistingTransactions': false,
        },
      );
      return CurrencyChangeResultDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<DetailedHistoryDto> getDetailedHistory({
    required String from,
    required String to,
    required String timeframe,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/currencies/history/detailed',
        queryParameters: {
          'from': from.toUpperCase(),
          'to': to.toUpperCase(),
          'timeframe': timeframe.toUpperCase(),
        },
        cancelToken: cancelToken,
      );
      return DetailedHistoryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CurrencyIntelligenceDto> getIntelligence({
    String lang = 'en',
    bool refreshAi = false,
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/currencies/intelligence',
        queryParameters: {'lang': lang, 'refreshAi': refreshAi},
      );
      return CurrencyIntelligenceDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<FxStressTestResponseDto> stressTest({
    required Map<String, double> currencyShocksPct,
    int horizonMonths = 12,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/currencies/intelligence/stress-test',
        queryParameters: {'lang': lang},
        data: {
          'currencyShocksPct': currencyShocksPct,
          'horizonMonths': horizonMonths,
        },
      );
      return FxStressTestResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<TransactionFxExplanationDto> explainTransactionFx(
    String transactionId, {
    String lang = 'en',
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/currencies/intelligence/explain-transaction/$transactionId',
        queryParameters: {'lang': lang},
      );
      return TransactionFxExplanationDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<CloudFxAlertDto>> listCloudAlerts() async {
    try {
      final res = await dio.get<List<dynamic>>('/currencies/alerts');
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => CloudFxAlertDto.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CloudFxAlertDto> createCloudAlert({
    required String baseCurrency,
    required String targetCurrency,
    required String alertType,
    required double thresholdValue,
    bool notifyEmail = true,
    String? notes,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/currencies/alerts',
        data: {
          'baseCurrency': baseCurrency.toUpperCase(),
          'targetCurrency': targetCurrency.toUpperCase(),
          'alertType': alertType,
          'thresholdValue': thresholdValue,
          'notifyEmail': notifyEmail,
          'cooldownHours': 12,
          if (notes != null && notes.isNotEmpty) 'notes': notes,
        },
      );
      return CloudFxAlertDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CloudFxAlertDto> toggleCloudAlert(String id, bool active) async {
    try {
      final res = await dio.patch<Map<String, dynamic>>(
        '/currencies/alerts/$id',
        data: {'active': active},
      );
      return CloudFxAlertDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<void> deleteCloudAlert(String id) async {
    try {
      await dio.delete<void>('/currencies/alerts/$id');
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<FxAlertEvaluationSummaryDto> evaluateCloudAlerts({
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/currencies/alerts/evaluate',
        queryParameters: {'lang': lang},
      );
      return FxAlertEvaluationSummaryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }
}

final currenciesRepositoryProvider = Provider<CurrenciesRepository>((ref) {
  return CurrenciesRepository(ref.watch(dioProvider));
});
