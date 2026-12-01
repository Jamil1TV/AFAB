import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:afab_mobile/core/error/app_failure.dart';
import 'package:afab_mobile/core/error/error_mapper.dart';
import 'package:afab_mobile/core/network/dio_client.dart';
import 'package:afab_mobile/core/network/global_events.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/features/ai/data/sse_parser.dart';
import 'package:afab_mobile/features/ai/domain/message_direction_resolver.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';

class AiStreamCancelledException implements Exception {
  const AiStreamCancelledException();
}

class AiRepository {
  AiRepository({
    required this.dio,
    required this.sseDio,
    required this.eventBus,
  });

  final Dio dio;
  final Dio sseDio;
  final GlobalEventBus eventBus;

  Future<AiStatusDto> getStatus({bool fresh = false}) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/status',
        queryParameters: fresh ? const {'fresh': 'true'} : null,
      );
      return AiStatusDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiHealthDto> getHealth({bool fresh = true}) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/health',
        queryParameters: {'fresh': fresh ? 'true' : 'false'},
        options: Options(extra: const {'requireAuth': false}),
      );
      return AiHealthDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiIndexSyncResponseDto> syncIndex() async {
    try {
      final res = await dio.post<Map<String, dynamic>>('/ai/index/sync');
      return AiIndexSyncResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<AiConversationSummaryDto>> listConversations() async {
    try {
      final res = await dio.get<List<dynamic>>('/ai/conversations');
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                AiConversationSummaryDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiConversationDetailDto> getConversation(String id) async {
    try {
      final res = await dio.get<Map<String, dynamic>>('/ai/conversations/$id');
      return AiConversationDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<void> deleteConversation(String id) async {
    try {
      await dio.delete<void>('/ai/conversations/$id');
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiConversationSummaryDto> updateConversation(
    String id, {
    String? title,
    bool? pinned,
    String? activeLanguage,
  }) async {
    try {
      final res = await dio.patch<Map<String, dynamic>>(
        '/ai/conversations/$id',
        data: {
          'title': ?title,
          'pinned': ?pinned,
          'activeLanguage': ?activeLanguage,
        },
      );
      return AiConversationSummaryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiMessageDto> submitMessageFeedback(
    String messageId, {
    required String rating,
    String? reason,
    String? note,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/messages/$messageId/feedback',
        data: {
          'rating': rating,
          'reason': ?reason,
          'note': ?note,
        },
      );
      return AiMessageDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiTransactionParseDto> parseTransaction({
    required String text,
    String? locale,
    bool allowModelFallback = true,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/transactions/parse',
        data: {
          'text': text,
          'locale': ?locale,
          'allowModelFallback': allowModelFallback,
        },
      );
      return AiTransactionParseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiTransactionSuggestDto> suggestTransaction({
    required String type,
    required String description,
    double? amount,
    String? transactionDate,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/transactions/suggest',
        data: {
          'type': type,
          'description': description,
          'amount': ?amount,
          'transactionDate': ?transactionDate,
        },
        cancelToken: cancelToken,
      );
      return AiTransactionSuggestDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<AiInsightDto>> listInsights({
    String status = 'ACTIVE',
    String? lang,
  }) async {
    try {
      final qp = <String, dynamic>{'status': status};
      if (lang != null && lang.isNotEmpty) qp['lang'] = lang;
      final res = await dio.get<List<dynamic>>(
        '/ai/insights',
        queryParameters: qp,
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AiInsightDto.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<AiInsightDto>> refreshInsights({String? lang}) async {
    try {
      final res = await dio.post<List<dynamic>>(
        '/ai/insights/refresh',
        queryParameters:
            (lang != null && lang.isNotEmpty) ? {'lang': lang} : null,
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AiInsightDto.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiInsightDto> submitInsightFeedback(
    String insightId, {
    required String feedbackType,
    String? note,
    bool? dismiss,
    int? snoozeDays,
    bool? saveToMemory,
    String? lang,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/insights/$insightId/feedback',
        queryParameters:
            (lang != null && lang.isNotEmpty) ? {'lang': lang} : null,
        data: {
          'feedbackType': feedbackType,
          'note': ?note,
          'dismiss': ?dismiss,
          'snoozeDays': ?snoozeDays,
          'saveToMemory': ?saveToMemory,
        },
      );
      return AiInsightDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiInsightDto> updateInsightStatus(
    String insightId, {
    required String status,
    int? snoozeDays,
    String? lang,
  }) async {
    try {
      final res = await dio.patch<Map<String, dynamic>>(
        '/ai/insights/$insightId/status',
        queryParameters:
            (lang != null && lang.isNotEmpty) ? {'lang': lang} : null,
        data: {
          'status': status,
          'snoozeDays': ?snoozeDays,
        },
      );
      return AiInsightDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiWeeklyBriefingDto> getWeeklyBriefing({
    String? lang,
    bool refreshAi = false,
  }) async {
    try {
      final qp = <String, dynamic>{};
      if (lang != null && lang.isNotEmpty) qp['lang'] = lang;
      if (refreshAi) qp['refreshAi'] = true;
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/pulse/briefing',
        queryParameters: qp.isNotEmpty ? qp : null,
      );
      return AiWeeklyBriefingDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiHealthGuardianDto> getHealthGuardian({
    String? lang,
    bool refreshAi = false,
  }) async {
    try {
      final qp = <String, dynamic>{};
      if (lang != null && lang.isNotEmpty) qp['lang'] = lang;
      if (refreshAi) qp['refreshAi'] = true;
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/health-guardian',
        queryParameters: qp.isNotEmpty ? qp : null,
      );
      return AiHealthGuardianDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiAttachmentDto> stageAttachment({
    required Uint8List bytes,
    required String filename,
    String? contentType,
  }) async {
    final mime = contentType ?? AiAttachmentValidator.guessContentType(filename);
    try {
      final form = FormData.fromMap({
        'file': MultipartFile.fromBytes(
          bytes,
          filename: filename,
          contentType: MediaType.parse(mime),
        ),
      });
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/attachments/stage',
        data: form,
      );
      return AiAttachmentDto.fromJson(res.data ?? const {})
          .withLocalBytes(bytes);
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<Uint8List> fetchAttachmentPreview(String id) async {
    try {
      final res = await dio.get<List<int>>(
        '/ai/attachments/$id/preview',
        options: Options(responseType: ResponseType.bytes),
      );
      return Uint8List.fromList(res.data ?? const <int>[]);
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiChatResponseDto> sendChat({
    required String message,
    String? conversationId,
    required String locale,
    AiReasoningMode reasoningMode = AiReasoningMode.fast,
    List<String> attachmentIds = const [],
    Map<String, String>? screenContext,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/chat',
        cancelToken: cancelToken,
        data: {
          'message': message,
          if (conversationId != null && conversationId.isNotEmpty)
            'conversationId': conversationId,
          'locale': locale,
          'reasoningMode': reasoningMode.apiValue,
          if (attachmentIds.isNotEmpty) 'attachmentIds': attachmentIds,
          if (screenContext != null && screenContext.isNotEmpty)
            'screenContext': screenContext,
        },
      );
      return AiChatResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      if (CancelToken.isCancel(e)) {
        throw const AiStreamCancelledException();
      }
      throw ErrorMapper.fromDio(e);
    }
  }

  /// Streams Server-Sent Events from `POST /api/v1/ai/chat/stream`.
  /// Emits typed [SseEvent] frames in real time and throws [AppFailure] or
  /// [AiStreamCancelledException].
  Stream<SseEvent> streamChat({
    required String message,
    String? conversationId,
    required String locale,
    AiReasoningMode reasoningMode = AiReasoningMode.fast,
    List<String> attachmentIds = const [],
    Map<String, String>? screenContext,
    CancelToken? cancelToken,
  }) async* {
    Response<ResponseBody> response;
    try {
      response = await sseDio.post<ResponseBody>(
        '/ai/chat/stream',
        cancelToken: cancelToken,
        options: Options(
          responseType: ResponseType.stream,
          headers: const {
            'Accept': 'text/event-stream',
            'Cache-Control': 'no-cache',
          },
        ),
        data: {
          'message': message,
          if (conversationId != null && conversationId.isNotEmpty)
            'conversationId': conversationId,
          'locale': locale,
          'reasoningMode': reasoningMode.apiValue,
          if (attachmentIds.isNotEmpty) 'attachmentIds': attachmentIds,
          if (screenContext != null && screenContext.isNotEmpty)
            'screenContext': screenContext,
        },
      );
    } on DioException catch (e) {
      if (CancelToken.isCancel(e) || (cancelToken?.isCancelled ?? false)) {
        throw const AiStreamCancelledException();
      }
      throw await _mapStreamDioException(e);
    }

    final body = response.data;
    if (body == null) {
      throw const ServerFailure(
        message: 'Empty response stream from server.',
        code: 'EMPTY_STREAM',
        statusCode: 502,
      );
    }

    final parser = SseFrameParser();
    var receivedDone = false;

    try {
      await for (final chunk in body.stream) {
        if (cancelToken?.isCancelled ?? false) {
          throw const AiStreamCancelledException();
        }
        final events = parser.addBytes(chunk);
        for (final ev in events) {
          if (ev is SseDoneEvent) {
            receivedDone = true;
          } else if (ev is SseErrorEvent) {
            throw _mapSseErrorEvent(ev);
          }
          yield ev;
        }
      }

      if (cancelToken?.isCancelled ?? false) {
        throw const AiStreamCancelledException();
      }

      final tail = parser.close();
      for (final ev in tail) {
        if (ev is SseDoneEvent) {
          receivedDone = true;
        } else if (ev is SseErrorEvent) {
          throw _mapSseErrorEvent(ev);
        }
        yield ev;
      }

      if (!receivedDone) {
        throw const ServerFailure(
          message:
              'Copilot stream ended unexpectedly before completing. Please try again.',
          code: 'INCOMPLETE_STREAM',
          statusCode: 502,
        );
      }
    } on DioException catch (e) {
      if (CancelToken.isCancel(e) || (cancelToken?.isCancelled ?? false)) {
        throw const AiStreamCancelledException();
      }
      throw await _mapStreamDioException(e);
    }
  }

  Future<AppFailure> _mapStreamDioException(DioException e) async {
    final resp = e.response;
    if (resp != null && resp.data is ResponseBody) {
      try {
        final rawBody = resp.data as ResponseBody;
        final bytes = await rawBody.stream.expand((c) => c).toList();
        final text = utf8.decode(bytes, allowMalformed: true);
        final decoded = jsonDecode(text);
        if (decoded is Map) {
          final failure = ErrorMapper.fromResponse(
            statusCode: resp.statusCode ?? 500,
            data: Map<String, dynamic>.from(decoded),
            headers: resp.headers.map,
          );
          _emitGlobalPolicyFailureIfNeeded(failure);
          return failure;
        }
      } catch (_) {
        // Fall through to standard ErrorMapper.
      }
    }
    return ErrorMapper.fromDio(e);
  }

  AppFailure _mapSseErrorEvent(SseErrorEvent ev) {
    final upper = ev.code.toUpperCase();
    if (upper == 'PLAN_LIMIT_REACHED') {
      final failure = PlanLimitReachedFailure(
        message: ev.message,
        feature: (ev.details['feature'] ?? 'ai.chat.queries_per_month').toString(),
        limit: (ev.details['limit'] as num?)?.toInt() ?? 0,
        used: (ev.details['used'] as num?)?.toInt() ?? 0,
        upgradeTo: (ev.details['upgradeTo'] ?? 'plus').toString(),
      );
      _emitGlobalPolicyFailureIfNeeded(failure);
      return failure;
    }
    if (upper == 'BUSINESS_READ_ONLY') {
      final failure = BusinessReadOnlyFailure(
        message: ev.message,
        businessId: ev.details['businessId']?.toString(),
        businessName: ev.details['businessName']?.toString(),
      );
      _emitGlobalPolicyFailureIfNeeded(failure);
      return failure;
    }
    if (upper == 'AI_SERVICE_UNAVAILABLE') {
      return AiUnavailableFailure(message: ev.message);
    }
    return ServerFailure(
      message: ev.message,
      code: ev.code,
      statusCode: 503,
    );
  }

  void _emitGlobalPolicyFailureIfNeeded(AppFailure failure) {
    if (failure is PlanLimitReachedFailure) {
      eventBus.emit(
        PlanLimitReachedEvent(
          feature: failure.feature,
          limit: failure.limit,
          used: failure.used,
          upgradeTo: failure.upgradeTo,
          message: failure.message,
        ),
      );
    } else if (failure is BusinessReadOnlyFailure) {
      eventBus.emit(
        BusinessReadOnlyEvent(
          businessId: failure.businessId,
          businessName: failure.businessName,
          message: failure.message,
        ),
      );
    }
  }

  Future<AiActionDraftDto> approveTransactionDraft(
    Map<String, dynamic> payload,
  ) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/actions/approve-transaction',
        data: payload,
      );
      return AiActionDraftDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiActionDraftDto> approveInvoiceDraft(
    Map<String, dynamic> payload,
  ) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/actions/approve-invoice',
        data: payload,
      );
      return AiActionDraftDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiActionDraftDto> approveBudgetDraft(
    Map<String, dynamic> payload,
  ) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/actions/approve-budget',
        data: payload,
      );
      return AiActionDraftDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiActionDraftDto> approveMemoryDraft(
    Map<String, dynamic> payload,
  ) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/actions/approve-memory',
        data: payload,
      );
      return AiActionDraftDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<AiActionDraftDto> dismissDraft({
    required String messageId,
    required String draftId,
  }) async {
    try {
      final encodedDraft = Uri.encodeComponent(draftId);
      final res = await dio.patch<Map<String, dynamic>>(
        '/ai/messages/$messageId/drafts/$encodedDraft/dismiss',
      );
      return AiActionDraftDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<BusinessMemoryDto>> listMemory({String status = 'ALL'}) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/ai/memory',
        queryParameters: {'status': status},
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => BusinessMemoryDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<BusinessMemoryDto> createMemory({
    required BusinessMemoryType memoryType,
    required String title,
    required String content,
    String status = 'APPROVED',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/memory',
        data: {
          'memoryType': memoryType.apiValue,
          'title': title,
          'content': content,
          'status': status,
        },
      );
      return BusinessMemoryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<BusinessMemoryDto> updateMemory({
    required String id,
    BusinessMemoryType? memoryType,
    String? title,
    String? content,
    String? status,
  }) async {
    try {
      final res = await dio.patch<Map<String, dynamic>>(
        '/ai/memory/$id',
        data: {
          if (memoryType != null) 'memoryType': memoryType.apiValue,
          'title': ?title,
          'content': ?content,
          'status': ?status,
        },
      );
      return BusinessMemoryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<void> deleteMemory(String id) async {
    try {
      await dio.delete<void>('/ai/memory/$id');
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  // ---------------------------------------------------------------------------
  // Decision Lab API
  // ---------------------------------------------------------------------------

  Future<DecisionLabContextDto> getDecisionLabContext({
    String lang = 'en',
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/scenarios/context',
        queryParameters: {'lang': lang},
      );
      return DecisionLabContextDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<DecisionLabSimulationResultDto> simulateScenario(
    Map<String, dynamic> payload, {
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/scenarios/simulate',
        queryParameters: {'lang': lang},
        data: payload,
      );
      return DecisionLabSimulationResultDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<DecisionLabSimulationResultDto> saveScenario(
    Map<String, dynamic> payload, {
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/scenarios',
        queryParameters: {'lang': lang},
        data: payload,
      );
      return DecisionLabSimulationResultDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<ScenarioSummaryDto>> listScenarios({
    bool archived = false,
  }) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/ai/scenarios',
        queryParameters: {'archived': archived},
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => ScenarioSummaryDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<DecisionLabSimulationResultDto> getScenario(
    String id, {
    String lang = 'en',
    bool refreshAi = false,
  }) async {
    try {
      final res = await dio.get<Map<String, dynamic>>(
        '/ai/scenarios/$id',
        queryParameters: {'lang': lang, 'refreshAi': refreshAi},
      );
      return DecisionLabSimulationResultDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<ScenarioSummaryDto> updateScenario(
    String id, {
    String? name,
    bool? pinned,
    bool? archived,
  }) async {
    try {
      final res = await dio.patch<Map<String, dynamic>>(
        '/ai/scenarios/$id',
        data: {
          'name': ?name,
          'pinned': ?pinned,
          'archived': ?archived,
        },
      );
      return ScenarioSummaryDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<CompareScenariosResponseDto> compareScenarios(
    List<String> scenarioIds, {
    String lang = 'en',
    bool refreshAi = false,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/scenarios/compare',
        queryParameters: {'lang': lang},
        data: {'scenarioIds': scenarioIds, 'refreshAi': refreshAi},
      );
      return CompareScenariosResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<void> deleteScenario(String id) async {
    try {
      await dio.delete<void>('/ai/scenarios/$id');
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  // ---------------------------------------------------------------------------
  // Decision Flow Studio Endpoints (/ai/studios/**)
  // ---------------------------------------------------------------------------

  Future<NodeCatalogResponseDto> getStudioCatalog() async {
    try {
      final res = await dio.get<Map<String, dynamic>>('/ai/studios/catalog');
      return NodeCatalogResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<StudioSummaryDto>> listStudios({bool archived = false}) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/ai/studios',
        queryParameters: {'archived': archived},
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioSummaryDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioDetailDto> createStudio({
    String? name,
    String? description,
    required String sourceType,
    String? templateKey,
    String? legacyScenarioId,
    StudioGraphDocumentDto? graph,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios',
        data: {
          'name': ?name,
          'description': ?description,
          'sourceType': sourceType,
          'templateKey': ?templateKey,
          'legacyScenarioId': ?legacyScenarioId,
          if (graph != null) 'graph': graph.toJson(),
        },
      );
      return StudioDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioDetailDto> getStudio(String studioId) async {
    try {
      final res = await dio.get<Map<String, dynamic>>('/ai/studios/$studioId');
      return StudioDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<void> deleteStudio(String studioId) async {
    try {
      await dio.delete<void>('/ai/studios/$studioId');
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioDetailDto> saveStudioDraft(
    String studioId, {
    String? name,
    String? description,
    int? expectedDraftVersion,
    bool createVersionSnapshot = false,
    String? changeSummary,
    required StudioGraphDocumentDto graph,
  }) async {
    try {
      final res = await dio.put<Map<String, dynamic>>(
        '/ai/studios/$studioId/draft',
        data: {
          'name': ?name,
          'description': ?description,
          'expectedDraftVersion': ?expectedDraftVersion,
          'createVersionSnapshot': createVersionSnapshot,
          'changeSummary': ?changeSummary,
          'graph': graph.toJson(),
        },
      );
      return StudioDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<GraphValidationReportDto> validateStudioGraph(
    String studioId, {
    StudioGraphDocumentDto? graphOverride,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/validate',
        data: graphOverride?.toJson(),
      );
      return GraphValidationReportDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<StudioVersionDto>> listStudioVersions(String studioId) async {
    try {
      final res = await dio.get<List<dynamic>>('/ai/studios/$studioId/versions');
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioVersionDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioDetailDto> restoreStudioVersion(
    String studioId,
    String versionId,
  ) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/restore/$versionId',
      );
      return StudioDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioRunDto> runStudio(
    String studioId, {
    StudioGraphDocumentDto? graphOverride,
    String? variantId,
    int? seed,
    int? monteCarloPaths,
    bool includeAiBrief = true,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/runs',
        queryParameters: {'lang': lang},
        data: {
          if (graphOverride != null) 'graphOverride': graphOverride.toJson(),
          'variantId': ?variantId,
          'seed': ?seed,
          'monteCarloPaths': ?monteCarloPaths,
          'includeAiBrief': includeAiBrief,
        },
      );
      return StudioRunDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<StudioRunDto>> listStudioRuns(String studioId) async {
    try {
      final res = await dio.get<List<dynamic>>('/ai/studios/$studioId/runs');
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => StudioRunDto.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<List<StudioNodeTraceDto>> getStudioRunTrace(
    String studioId,
    String runId,
  ) async {
    try {
      final res = await dio.get<List<dynamic>>(
        '/ai/studios/$studioId/runs/$runId/trace',
      );
      return (res.data ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioNodeTraceDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioCompareResponseDto> compareStudioRuns(
    String studioId, {
    required List<String> runIds,
    bool includeAiNarrative = true,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/compare',
        queryParameters: {'lang': lang},
        data: {'runIds': runIds, 'includeAiNarrative': includeAiNarrative},
      );
      return StudioCompareResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioAiProposalDto> aiComposeStudio(
    String studioId, {
    required String prompt,
    StudioGraphDocumentDto? currentGraph,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/ai/compose',
        queryParameters: {'lang': lang},
        data: {
          'prompt': prompt,
          if (currentGraph != null) 'currentGraph': currentGraph.toJson(),
        },
      );
      return StudioAiProposalDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioAiProposalDto> aiExplainStudio(
    String studioId, {
    String? nodeId,
    String? runId,
    String? question,
    StudioGraphDocumentDto? currentGraph,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/ai/explain',
        queryParameters: {'lang': lang},
        data: {
          'nodeId': ?nodeId,
          'runId': ?runId,
          'question': ?question,
          if (currentGraph != null) 'currentGraph': currentGraph.toJson(),
        },
      );
      return StudioAiProposalDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioAiProposalDto> aiSuggestStudio(
    String studioId, {
    String? goal,
    String? runId,
    StudioGraphDocumentDto? currentGraph,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/ai/suggest',
        queryParameters: {'lang': lang},
        data: {
          'goal': ?goal,
          'runId': ?runId,
          if (currentGraph != null) 'currentGraph': currentGraph.toJson(),
        },
      );
      return StudioAiProposalDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioDetailDto> aiApplyStudioProposal(
    String studioId, {
    required String proposalId,
    StudioGraphDocumentDto? baseGraph,
    StudioGraphDocumentDto? approvedGraphDraft,
    List<StudioAiPatchOpDto>? approvedPatches,
    bool saveVersionSnapshot = true,
    String? changeSummary,
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/ai/apply-proposal',
        data: {
          'proposalId': proposalId,
          if (baseGraph != null) 'baseGraph': baseGraph.toJson(),
          if (approvedGraphDraft != null)
            'approvedGraphDraft': approvedGraphDraft.toJson(),
          if (approvedPatches != null)
            'approvedPatches': approvedPatches.map((e) => e.toJson()).toList(),
          'saveVersionSnapshot': saveVersionSnapshot,
          'changeSummary': ?changeSummary,
        },
      );
      return StudioDetailDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioAiProposalDto> aiDocumentStudio(
    String studioId, {
    String? runId,
    StudioGraphDocumentDto? currentGraph,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/ai/document',
        queryParameters: {'lang': lang},
        data: {
          'runId': ?runId,
          if (currentGraph != null) 'currentGraph': currentGraph.toJson(),
        },
      );
      return StudioAiProposalDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }

  Future<StudioGoalSeekResponseDto> goalSeekStudio(
    String studioId, {
    StudioGraphDocumentDto? graphOverride,
    String? variantId,
    String objective = 'LOWEST_CASH_MIN',
    double targetValue = 0,
    List<String>? allowedNodeTypes,
    int seed = 42,
    String lang = 'en',
  }) async {
    try {
      final res = await dio.post<Map<String, dynamic>>(
        '/ai/studios/$studioId/goal-seek',
        queryParameters: {'lang': lang},
        data: {
          if (graphOverride != null) 'graphOverride': graphOverride.toJson(),
          'variantId': ?variantId,
          'objective': objective,
          'targetValue': targetValue,
          'allowedNodeTypes': ?allowedNodeTypes,
          'seed': seed,
        },
      );
      return StudioGoalSeekResponseDto.fromJson(res.data ?? const {});
    } on DioException catch (e) {
      throw ErrorMapper.fromDio(e);
    }
  }
}

final aiRepositoryProvider = Provider<AiRepository>((ref) {
  return AiRepository(
    dio: ref.watch(dioProvider),
    sseDio: ref.watch(sseDioProvider),
    eventBus: ref.watch(globalEventBusProvider),
  );
});
