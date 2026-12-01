import 'package:afab_mobile/core/money/money_formatter.dart';
import 'package:decimal/decimal.dart';
import 'package:flutter/foundation.dart';

enum AiReasoningMode {
  fast('fast'),
  deep('deep');

  const AiReasoningMode(this.apiValue);
  final String apiValue;

  static AiReasoningMode fromApi(String? raw) {
    return raw?.toLowerCase() == 'deep' ? deep : fast;
  }
}

enum BusinessMemoryType {
  businessProfile('BUSINESS_PROFILE'),
  transactionContext('TRANSACTION_CONTEXT'),
  supplierPattern('SUPPLIER_PATTERN'),
  categorizationPreference('CATEGORIZATION_PREFERENCE'),
  decisionHistory('DECISION_HISTORY'),
  operationalConstraint('OPERATIONAL_CONSTRAINT');

  const BusinessMemoryType(this.apiValue);
  final String apiValue;

  static BusinessMemoryType fromApi(String? raw) {
    final upper = (raw ?? '').toUpperCase();
    for (final v in values) {
      if (v.apiValue == upper) return v;
    }
    return transactionContext;
  }
}

@immutable
class AiHealthDto {
  const AiHealthDto({
    required this.enabled,
    required this.ollamaReachable,
    required this.chatModel,
    required this.chatModelReady,
    required this.chatModelLoaded,
    required this.embedModel,
    required this.embedModelReady,
    required this.busy,
    required this.latencyMs,
    this.checkedAt,
  });

  final bool enabled;
  final bool ollamaReachable;
  final String chatModel;
  final bool chatModelReady;
  final bool chatModelLoaded;
  final String embedModel;
  final bool embedModelReady;
  final bool busy;
  final int latencyMs;
  final DateTime? checkedAt;

  bool get isFullyReady => enabled && ollamaReachable && chatModelReady;

  factory AiHealthDto.fromJson(Map<String, dynamic> json) {
    return AiHealthDto(
      enabled: json['enabled'] as bool? ?? true,
      ollamaReachable: json['ollamaReachable'] as bool? ?? false,
      chatModel: (json['chatModel'] ?? 'gemma4:e4b').toString(),
      chatModelReady: json['chatModelReady'] as bool? ?? false,
      chatModelLoaded: json['chatModelLoaded'] as bool? ?? false,
      embedModel: (json['embedModel'] ?? 'embeddinggemma-2:270m').toString(),
      embedModelReady: json['embedModelReady'] as bool? ?? false,
      busy: json['busy'] as bool? ?? false,
      latencyMs: (json['latencyMs'] as num?)?.toInt() ?? 0,
      checkedAt: DateTime.tryParse((json['checkedAt'] ?? '').toString()),
    );
  }
}

@immutable
class AiTokenUsageDto {
  const AiTokenUsageDto({
    required this.promptTokens,
    required this.completionTokens,
    required this.totalTokens,
    required this.monthlyTokensUsed,
    required this.monthlyTokensLimit,
    required this.monthlyTokensRemaining,
    required this.monthlyQueriesUsed,
    required this.monthlyQueriesLimit,
    required this.monthlyQueriesRemaining,
    required this.planSlug,
    required this.planName,
  });

  final int promptTokens;
  final int completionTokens;
  final int totalTokens;
  final int monthlyTokensUsed;
  final int monthlyTokensLimit;
  final int monthlyTokensRemaining;
  final int monthlyQueriesUsed;
  final int monthlyQueriesLimit;
  final int monthlyQueriesRemaining;
  final String planSlug;
  final String planName;

  bool get isTokensUnlimited => monthlyTokensLimit < 0;
  bool get isQueriesUnlimited => monthlyQueriesLimit < 0;

  double get tokenPercent {
    if (monthlyTokensLimit <= 0) return 0;
    return ((monthlyTokensUsed / monthlyTokensLimit) * 100).clamp(0, 100);
  }

  factory AiTokenUsageDto.fromJson(Map<String, dynamic> json) {
    return AiTokenUsageDto(
      promptTokens: (json['promptTokens'] as num?)?.toInt() ?? 0,
      completionTokens: (json['completionTokens'] as num?)?.toInt() ?? 0,
      totalTokens: (json['totalTokens'] as num?)?.toInt() ?? 0,
      monthlyTokensUsed: (json['monthlyTokensUsed'] as num?)?.toInt() ?? 0,
      monthlyTokensLimit: (json['monthlyTokensLimit'] as num?)?.toInt() ?? 0,
      monthlyTokensRemaining:
          (json['monthlyTokensRemaining'] as num?)?.toInt() ?? 0,
      monthlyQueriesUsed: (json['monthlyQueriesUsed'] as num?)?.toInt() ?? 0,
      monthlyQueriesLimit: (json['monthlyQueriesLimit'] as num?)?.toInt() ?? 0,
      monthlyQueriesRemaining:
          (json['monthlyQueriesRemaining'] as num?)?.toInt() ?? 0,
      planSlug: (json['planSlug'] ?? 'free').toString().toLowerCase(),
      planName: (json['planName'] ?? 'Free').toString(),
    );
  }
}

@immutable
class AiStatusDto {
  const AiStatusDto({
    required this.health,
    required this.indexedChunks,
    required this.approvedMemories,
    this.pendingMemories = 0,
    required this.quota,
  });

  final AiHealthDto health;
  final int indexedChunks;
  final int approvedMemories;
  final int pendingMemories;
  final AiTokenUsageDto quota;

  factory AiStatusDto.fromJson(Map<String, dynamic> json) {
    final rawQuota = json['quota'];
    return AiStatusDto(
      health: AiHealthDto.fromJson(json),
      indexedChunks: (json['indexedChunks'] as num?)?.toInt() ?? 0,
      approvedMemories: (json['approvedMemories'] as num?)?.toInt() ?? 0,
      pendingMemories: (json['pendingMemories'] as num?)?.toInt() ?? 0,
      quota: AiTokenUsageDto.fromJson(
        rawQuota is Map ? Map<String, dynamic>.from(rawQuota) : const {},
      ),
    );
  }
}

@immutable
class AiIndexSyncResponseDto {
  const AiIndexSyncResponseDto({
    required this.indexedCount,
    required this.skippedUnchanged,
    required this.embeddingsGenerated,
    required this.embeddingAvailable,
    required this.message,
  });

  final int indexedCount;
  final int skippedUnchanged;
  final int embeddingsGenerated;
  final bool embeddingAvailable;
  final String message;

  factory AiIndexSyncResponseDto.fromJson(Map<String, dynamic> json) {
    return AiIndexSyncResponseDto(
      indexedCount: (json['indexedCount'] as num?)?.toInt() ?? 0,
      skippedUnchanged: (json['skippedUnchanged'] as num?)?.toInt() ?? 0,
      embeddingsGenerated: (json['embeddingsGenerated'] as num?)?.toInt() ?? 0,
      embeddingAvailable: json['embeddingAvailable'] as bool? ?? false,
      message: (json['message'] ?? '').toString(),
    );
  }
}

@immutable
class AiEvidenceItemDto {
  const AiEvidenceItemDto({
    required this.type,
    required this.id,
    required this.title,
    this.subtitle,
    this.amount,
    this.currency,
    this.date,
    this.href,
  });

  final String type;
  final String id;
  final String title;
  final String? subtitle;
  final Decimal? amount;
  final String? currency;
  final String? date;
  final String? href;

  factory AiEvidenceItemDto.fromJson(Map<String, dynamic> json) {
    return AiEvidenceItemDto(
      type: (json['type'] ?? 'SUMMARY').toString(),
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      subtitle: json['subtitle']?.toString(),
      amount: json['amount'] != null
          ? MoneyFormatter.parseDecimal(json['amount'])
          : null,
      currency: json['currency']?.toString(),
      date: json['date']?.toString(),
      href: json['href']?.toString(),
    );
  }
}

@immutable
class AiChartSeriesSpecDto {
  const AiChartSeriesSpecDto({
    required this.key,
    required this.label,
    required this.colorToken,
  });

  final String key;
  final String label;
  final String colorToken;

  factory AiChartSeriesSpecDto.fromJson(Map<String, dynamic> json) {
    return AiChartSeriesSpecDto(
      key: (json['key'] ?? 'value').toString(),
      label: (json['label'] ?? '').toString(),
      colorToken: (json['colorToken'] ?? 'primary').toString(),
    );
  }
}

@immutable
class AiChartSpecDto {
  const AiChartSpecDto({
    required this.id,
    required this.chartType,
    required this.title,
    this.subtitle,
    this.currency,
    required this.xKey,
    required this.series,
    required this.data,
  });

  final String id;
  final String chartType;
  final String title;
  final String? subtitle;
  final String? currency;
  final String xKey;
  final List<AiChartSeriesSpecDto> series;
  final List<Map<String, dynamic>> data;

  factory AiChartSpecDto.fromJson(Map<String, dynamic> json) {
    final rawSeries = json['series'] as List<dynamic>? ?? const [];
    final rawData = json['data'] as List<dynamic>? ?? const [];
    return AiChartSpecDto(
      id: (json['id'] ?? '').toString(),
      chartType: (json['chartType'] ?? 'bar').toString().toLowerCase(),
      title: (json['title'] ?? '').toString(),
      subtitle: json['subtitle']?.toString(),
      currency: json['currency']?.toString(),
      xKey: (json['xKey'] ?? 'name').toString(),
      series: rawSeries
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                AiChartSeriesSpecDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      data: rawData
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList(),
    );
  }
}

@immutable
class AiActionDraftDto {
  const AiActionDraftDto({
    required this.draftId,
    required this.actionType,
    required this.status,
    required this.title,
    required this.summary,
    this.payload = const {},
    this.stagedAttachmentId,
    this.createdEntityId,
    this.createdEntityHref,
  });

  final String draftId;
  final String actionType;
  final String status;
  final String title;
  final String summary;
  final Map<String, dynamic> payload;
  final String? stagedAttachmentId;
  final String? createdEntityId;
  final String? createdEntityHref;

  AiActionDraftDto copyWith({
    String? status,
    String? createdEntityId,
    String? createdEntityHref,
  }) {
    return AiActionDraftDto(
      draftId: draftId,
      actionType: actionType,
      status: status ?? this.status,
      title: title,
      summary: summary,
      payload: payload,
      stagedAttachmentId: stagedAttachmentId,
      createdEntityId: createdEntityId ?? this.createdEntityId,
      createdEntityHref: createdEntityHref ?? this.createdEntityHref,
    );
  }

  factory AiActionDraftDto.fromJson(Map<String, dynamic> json) {
    final rawPayload = json['payload'];
    return AiActionDraftDto(
      draftId: (json['draftId'] ?? '').toString(),
      actionType: (json['actionType'] ?? '').toString().toUpperCase(),
      status: (json['status'] ?? 'PENDING').toString().toUpperCase(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      payload: rawPayload is Map
          ? Map<String, dynamic>.from(rawPayload)
          : const {},
      stagedAttachmentId: json['stagedAttachmentId']?.toString(),
      createdEntityId: json['createdEntityId']?.toString(),
      createdEntityHref: json['createdEntityHref']?.toString(),
    );
  }
}

@immutable
class AiAttachmentDto {
  const AiAttachmentDto({
    required this.id,
    required this.kind,
    required this.originalFilename,
    required this.contentType,
    required this.fileSizeBytes,
    this.hasExtractedText = false,
    this.extractedPreview,
    this.status = 'STAGED',
    this.createdAt,
    this.localBytes,
  });

  final String id;
  final String kind;
  final String originalFilename;
  final String contentType;
  final int fileSizeBytes;
  final bool hasExtractedText;
  final String? extractedPreview;
  final String status;
  final DateTime? createdAt;

  /// Client-side preview bytes for freshly staged images before persistence.
  final Uint8List? localBytes;

  bool get isImage =>
      kind.toUpperCase() == 'IMAGE' ||
      contentType.toLowerCase().startsWith('image/');

  AiAttachmentDto withLocalBytes(Uint8List bytes) => AiAttachmentDto(
        id: id,
        kind: kind,
        originalFilename: originalFilename,
        contentType: contentType,
        fileSizeBytes: fileSizeBytes,
        hasExtractedText: hasExtractedText,
        extractedPreview: extractedPreview,
        status: status,
        createdAt: createdAt,
        localBytes: bytes,
      );

  factory AiAttachmentDto.fromJson(Map<String, dynamic> json) {
    return AiAttachmentDto(
      id: (json['id'] ?? '').toString(),
      kind: (json['kind'] ?? 'DOCUMENT').toString(),
      originalFilename: (json['originalFilename'] ?? 'file').toString(),
      contentType:
          (json['contentType'] ?? 'application/octet-stream').toString(),
      fileSizeBytes: (json['fileSizeBytes'] as num?)?.toInt() ?? 0,
      hasExtractedText: json['hasExtractedText'] as bool? ?? false,
      extractedPreview: json['extractedPreview']?.toString(),
      status: (json['status'] ?? 'STAGED').toString(),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
    );
  }
}

@immutable
class AiMessageDto {
  const AiMessageDto({
    required this.id,
    required this.role,
    required this.content,
    this.thinkingContent,
    this.evidence = const [],
    this.toolsUsed = const [],
    this.charts = const [],
    this.actionDrafts = const [],
    this.attachments = const [],
    this.dataCoverage,
    this.modelId,
    this.reasoningMode = 'fast',
    this.responseLanguage,
    this.promptTokens = 0,
    this.completionTokens = 0,
    this.totalTokens = 0,
    this.latencyMs,
    this.feedbackRating,
    this.feedbackReason,
    this.createdAt,
  });

  final String id;
  final String role;
  final String content;
  final String? thinkingContent;
  final List<AiEvidenceItemDto> evidence;
  final List<String> toolsUsed;
  final List<AiChartSpecDto> charts;
  final List<AiActionDraftDto> actionDrafts;
  final List<AiAttachmentDto> attachments;
  final String? dataCoverage;
  final String? modelId;
  final String reasoningMode;
  final String? responseLanguage;
  final int promptTokens;
  final int completionTokens;
  final int totalTokens;
  final int? latencyMs;
  final String? feedbackRating;
  final String? feedbackReason;
  final DateTime? createdAt;

  bool get isUser => role.toLowerCase() == 'user';
  bool get isAssistant => !isUser;

  AiMessageDto copyWith({
    List<AiActionDraftDto>? actionDrafts,
    String? feedbackRating,
    String? feedbackReason,
  }) {
    return AiMessageDto(
      id: id,
      role: role,
      content: content,
      thinkingContent: thinkingContent,
      evidence: evidence,
      toolsUsed: toolsUsed,
      charts: charts,
      actionDrafts: actionDrafts ?? this.actionDrafts,
      attachments: attachments,
      dataCoverage: dataCoverage,
      modelId: modelId,
      reasoningMode: reasoningMode,
      responseLanguage: responseLanguage,
      promptTokens: promptTokens,
      completionTokens: completionTokens,
      totalTokens: totalTokens,
      latencyMs: latencyMs,
      feedbackRating: feedbackRating ?? this.feedbackRating,
      feedbackReason: feedbackReason ?? this.feedbackReason,
      createdAt: createdAt,
    );
  }

  factory AiMessageDto.fromJson(Map<String, dynamic> json) {
    final rawEv = json['evidence'] as List<dynamic>? ?? const [];
    final rawTools = json['toolsUsed'] as List<dynamic>? ?? const [];
    final rawCharts = json['charts'] as List<dynamic>? ?? const [];
    final rawDrafts = json['actionDrafts'] as List<dynamic>? ?? const [];
    final rawAttachments = json['attachments'] as List<dynamic>? ?? const [];

    return AiMessageDto(
      id: (json['id'] ?? '').toString(),
      role: (json['role'] ?? 'assistant').toString(),
      content: (json['content'] ?? '').toString(),
      thinkingContent: json['thinkingContent']?.toString(),
      evidence: rawEv
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiEvidenceItemDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      toolsUsed: rawTools.map((e) => e.toString()).toList(),
      charts: rawCharts
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AiChartSpecDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      actionDrafts: rawDrafts
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiActionDraftDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      attachments: rawAttachments
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiAttachmentDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      dataCoverage: json['dataCoverage']?.toString(),
      modelId: json['modelId']?.toString(),
      reasoningMode: (json['reasoningMode'] ?? 'fast').toString(),
      responseLanguage: json['responseLanguage']?.toString(),
      promptTokens: (json['promptTokens'] as num?)?.toInt() ?? 0,
      completionTokens: (json['completionTokens'] as num?)?.toInt() ?? 0,
      totalTokens: (json['totalTokens'] as num?)?.toInt() ?? 0,
      latencyMs: (json['latencyMs'] as num?)?.toInt(),
      feedbackRating: json['feedbackRating']?.toString(),
      feedbackReason: json['feedbackReason']?.toString(),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
    );
  }
}

@immutable
class AiChatResponseDto {
  const AiChatResponseDto({
    required this.conversationId,
    required this.conversationTitle,
    required this.messageId,
    required this.content,
    this.thinkingContent,
    this.evidence = const [],
    this.toolsUsed = const [],
    this.charts = const [],
    this.actionDrafts = const [],
    this.attachments = const [],
    required this.dataCoverage,
    required this.modelId,
    this.reasoningMode = 'fast',
    this.responseLanguage,
    this.latencyMs = 0,
    required this.tokenUsage,
    this.suggestedFollowUps = const [],
    this.createdAt,
  });

  final String conversationId;
  final String conversationTitle;
  final String messageId;
  final String content;
  final String? thinkingContent;
  final List<AiEvidenceItemDto> evidence;
  final List<String> toolsUsed;
  final List<AiChartSpecDto> charts;
  final List<AiActionDraftDto> actionDrafts;
  final List<AiAttachmentDto> attachments;
  final String dataCoverage;
  final String modelId;
  final String reasoningMode;
  final String? responseLanguage;
  final int latencyMs;
  final AiTokenUsageDto tokenUsage;
  final List<String> suggestedFollowUps;
  final DateTime? createdAt;

  AiMessageDto toAssistantMessage() => AiMessageDto(
        id: messageId,
        role: 'assistant',
        content: content,
        thinkingContent: thinkingContent,
        evidence: evidence,
        toolsUsed: toolsUsed,
        charts: charts,
        actionDrafts: actionDrafts,
        attachments: attachments,
        dataCoverage: dataCoverage,
        modelId: modelId,
        reasoningMode: reasoningMode,
        responseLanguage: responseLanguage,
        promptTokens: tokenUsage.promptTokens,
        completionTokens: tokenUsage.completionTokens,
        totalTokens: tokenUsage.totalTokens,
        latencyMs: latencyMs,
        createdAt: createdAt ?? DateTime.now(),
      );

  factory AiChatResponseDto.fromJson(Map<String, dynamic> json) {
    final rawEv = json['evidence'] as List<dynamic>? ?? const [];
    final rawTools = json['toolsUsed'] as List<dynamic>? ?? const [];
    final rawCharts = json['charts'] as List<dynamic>? ?? const [];
    final rawDrafts = json['actionDrafts'] as List<dynamic>? ?? const [];
    final rawAttachments = json['attachments'] as List<dynamic>? ?? const [];
    final rawFollow = json['suggestedFollowUps'] as List<dynamic>? ?? const [];
    final rawUsage = json['tokenUsage'];

    return AiChatResponseDto(
      conversationId: (json['conversationId'] ?? '').toString(),
      conversationTitle: (json['conversationTitle'] ?? '').toString(),
      messageId: (json['messageId'] ?? '').toString(),
      content: (json['content'] ?? '').toString(),
      thinkingContent: json['thinkingContent']?.toString(),
      evidence: rawEv
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiEvidenceItemDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      toolsUsed: rawTools.map((e) => e.toString()).toList(),
      charts: rawCharts
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AiChartSpecDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      actionDrafts: rawDrafts
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiActionDraftDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      attachments: rawAttachments
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiAttachmentDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      dataCoverage: (json['dataCoverage'] ?? 'PARTIAL_LEDGER').toString(),
      modelId: (json['modelId'] ?? 'gemma4:e4b').toString(),
      reasoningMode: (json['reasoningMode'] ?? 'fast').toString(),
      responseLanguage: json['responseLanguage']?.toString(),
      latencyMs: (json['latencyMs'] as num?)?.toInt() ?? 0,
      tokenUsage: AiTokenUsageDto.fromJson(
        rawUsage is Map ? Map<String, dynamic>.from(rawUsage) : const {},
      ),
      suggestedFollowUps: rawFollow.map((e) => e.toString()).toList(),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
    );
  }
}

@immutable
class AiConversationSummaryDto {
  const AiConversationSummaryDto({
    required this.id,
    required this.title,
    required this.locale,
    this.activeLanguage,
    this.pinned = false,
    this.createdAt,
    this.updatedAt,
    this.messageCount = 0,
  });

  final String id;
  final String title;
  final String locale;
  final String? activeLanguage;
  final bool pinned;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final int messageCount;

  AiConversationSummaryDto copyWith({
    String? title,
    String? activeLanguage,
    bool? pinned,
  }) {
    return AiConversationSummaryDto(
      id: id,
      title: title ?? this.title,
      locale: locale,
      activeLanguage: activeLanguage ?? this.activeLanguage,
      pinned: pinned ?? this.pinned,
      createdAt: createdAt,
      updatedAt: updatedAt,
      messageCount: messageCount,
    );
  }

  factory AiConversationSummaryDto.fromJson(Map<String, dynamic> json) {
    return AiConversationSummaryDto(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      locale: (json['locale'] ?? 'en').toString(),
      activeLanguage: json['activeLanguage']?.toString(),
      pinned: json['pinned'] as bool? ?? false,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()),
      messageCount: (json['messageCount'] as num?)?.toInt() ?? 0,
    );
  }
}

@immutable
class AiConversationDetailDto {
  const AiConversationDetailDto({
    required this.id,
    required this.title,
    required this.locale,
    this.activeLanguage,
    this.pinned = false,
    this.createdAt,
    this.updatedAt,
    this.messages = const [],
  });

  final String id;
  final String title;
  final String locale;
  final String? activeLanguage;
  final bool pinned;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final List<AiMessageDto> messages;

  factory AiConversationDetailDto.fromJson(Map<String, dynamic> json) {
    final rawMsgs = json['messages'] as List<dynamic>? ?? const [];
    return AiConversationDetailDto(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      locale: (json['locale'] ?? 'en').toString(),
      activeLanguage: json['activeLanguage']?.toString(),
      pinned: json['pinned'] as bool? ?? false,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()),
      messages: rawMsgs
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AiMessageDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

@immutable
class BusinessMemoryDto {
  const BusinessMemoryDto({
    required this.id,
    required this.memoryType,
    required this.title,
    required this.content,
    this.sourceType = 'USER_NOTE',
    this.sourceId,
    required this.status,
    this.visibility = 'BUSINESS',
    this.modelId,
    required this.hasVector,
    this.expiresAt,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final BusinessMemoryType memoryType;
  final String title;
  final String content;
  final String sourceType;
  final String? sourceId;
  final String status;
  final String visibility;
  final String? modelId;
  final bool hasVector;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get isProposed => status.toUpperCase() == 'PROPOSED';
  bool get isApproved => status.toUpperCase() == 'APPROVED';
  bool get isExpired => status.toUpperCase() == 'EXPIRED';

  factory BusinessMemoryDto.fromJson(Map<String, dynamic> json) {
    return BusinessMemoryDto(
      id: (json['id'] ?? '').toString(),
      memoryType: BusinessMemoryType.fromApi(json['memoryType']?.toString()),
      title: (json['title'] ?? '').toString(),
      content: (json['content'] ?? '').toString(),
      sourceType: (json['sourceType'] ?? 'USER_NOTE').toString(),
      sourceId: json['sourceId']?.toString(),
      status: (json['status'] ?? 'APPROVED').toString().toUpperCase(),
      visibility: (json['visibility'] ?? 'BUSINESS').toString(),
      modelId: json['modelId']?.toString(),
      hasVector: json['hasVector'] as bool? ?? false,
      expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'memoryType': memoryType.apiValue,
        'title': title,
        'content': content,
        'sourceType': sourceType,
        'status': status,
        'visibility': visibility,
        'hasVector': hasVector,
        if (expiresAt != null) 'expiresAt': expiresAt!.toUtc().toIso8601String(),
        if (createdAt != null) 'createdAt': createdAt!.toUtc().toIso8601String(),
        if (updatedAt != null) 'updatedAt': updatedAt!.toUtc().toIso8601String(),
      };
}

@immutable
class AiTransactionParseDto {
  const AiTransactionParseDto({
    required this.type,
    this.amount,
    this.currency,
    this.description,
    this.transactionDate,
    this.paymentMethod,
    this.categoryId,
    this.categoryName,
    this.categoryReason,
    this.taxDeductible = false,
    this.confidence = 0,
    this.parserSource,
    this.detectedLanguage,
    this.missingFields = const [],
    this.duplicateWarning,
    this.outlierWarning,
  });

  final String type;
  final Decimal? amount;
  final String? currency;
  final String? description;
  final String? transactionDate;
  final String? paymentMethod;
  final String? categoryId;
  final String? categoryName;
  final String? categoryReason;
  final bool taxDeductible;
  final double confidence;
  final String? parserSource;
  final String? detectedLanguage;
  final List<String> missingFields;
  final String? duplicateWarning;
  final String? outlierWarning;

  factory AiTransactionParseDto.fromJson(Map<String, dynamic> json) {
    final rawMissing = json['missingFields'] as List<dynamic>? ?? const [];
    return AiTransactionParseDto(
      type: (json['type'] ?? 'EXPENSE').toString().toUpperCase(),
      amount: json['amount'] != null
          ? MoneyFormatter.parseDecimal(json['amount'])
          : null,
      currency: json['currency']?.toString(),
      description: json['description']?.toString(),
      transactionDate: json['transactionDate']?.toString(),
      paymentMethod: json['paymentMethod']?.toString(),
      categoryId: json['categoryId']?.toString(),
      categoryName: json['categoryName']?.toString(),
      categoryReason: json['categoryReason']?.toString(),
      taxDeductible: json['taxDeductible'] as bool? ?? false,
      confidence: (json['confidence'] as num?)?.toDouble() ?? 0.0,
      parserSource: json['parserSource']?.toString(),
      detectedLanguage: json['detectedLanguage']?.toString(),
      missingFields: rawMissing.map((e) => e.toString()).toList(),
      duplicateWarning: json['duplicateWarning']?.toString(),
      outlierWarning: json['outlierWarning']?.toString(),
    );
  }
}

@immutable
class AiTransactionSuggestDto {
  const AiTransactionSuggestDto({
    this.suggestedCategoryId,
    this.suggestedCategoryName,
    this.categoryReason,
    this.suggestedTaxDeductible = false,
    this.duplicateWarning,
    this.outlierWarning,
  });

  final String? suggestedCategoryId;
  final String? suggestedCategoryName;
  final String? categoryReason;
  final bool suggestedTaxDeductible;
  final String? duplicateWarning;
  final String? outlierWarning;

  factory AiTransactionSuggestDto.fromJson(Map<String, dynamic> json) {
    return AiTransactionSuggestDto(
      suggestedCategoryId: json['suggestedCategoryId']?.toString(),
      suggestedCategoryName: json['suggestedCategoryName']?.toString(),
      categoryReason: json['categoryReason']?.toString(),
      suggestedTaxDeductible: json['suggestedTaxDeductible'] as bool? ?? false,
      duplicateWarning: json['duplicateWarning']?.toString(),
      outlierWarning: json['outlierWarning']?.toString(),
    );
  }
}

@immutable
class AiInsightDto {
  const AiInsightDto({
    required this.id,
    required this.fingerprint,
    required this.kind,
    required this.severity,
    required this.title,
    required this.summary,
    this.periodFrom,
    this.periodTo,
    this.periodIncomplete = false,
    this.metricValue,
    this.currency,
    required this.calculationMethod,
    this.calculation = const {},
    this.evidence = const [],
    this.evidenceStrength = 'MEDIUM',
    this.dataCoverage = 'FULL_LEDGER',
    this.recommendedNextStep,
    this.actionLabel,
    this.copilotPrompt,
    this.href,
    this.analysisVersion = 'pulse-v2.0',
    this.status = 'ACTIVE',
    this.snoozedUntil,
    this.expiresAt,
    this.createdAt,
    this.updatedAt,
    this.lastFeedbackType,
    this.feedbackCount = 0,
    this.matchedMemoryId,
    this.matchedMemoryType,
    this.matchedMemoryTitle,
    this.memoryAnnotation,
  });

  final String id;
  final String fingerprint;
  final String kind;
  final String severity;
  final String title;
  final String summary;
  final String? periodFrom;
  final String? periodTo;
  final bool periodIncomplete;
  final Decimal? metricValue;
  final String? currency;
  final String calculationMethod;
  final Map<String, dynamic> calculation;
  final List<AiEvidenceItemDto> evidence;
  final String evidenceStrength;
  final String dataCoverage;
  final String? recommendedNextStep;
  final String? actionLabel;
  final String? copilotPrompt;
  final String? href;
  final String analysisVersion;
  final String status;
  final DateTime? snoozedUntil;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final String? lastFeedbackType;
  final int feedbackCount;
  final String? matchedMemoryId;
  final String? matchedMemoryType;
  final String? matchedMemoryTitle;
  final String? memoryAnnotation;

  factory AiInsightDto.fromJson(Map<String, dynamic> json) {
    final rawCalc = json['calculation'];
    final rawEv = json['evidence'] as List<dynamic>? ?? const [];
    return AiInsightDto(
      id: (json['id'] ?? '').toString(),
      fingerprint: (json['fingerprint'] ?? '').toString(),
      kind: (json['kind'] ?? 'INFO').toString(),
      severity: (json['severity'] ?? 'INFO').toString(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      periodFrom: json['periodFrom']?.toString(),
      periodTo: json['periodTo']?.toString(),
      periodIncomplete: json['periodIncomplete'] as bool? ?? false,
      metricValue: json['metricValue'] != null
          ? MoneyFormatter.parseDecimal(json['metricValue'])
          : null,
      currency: json['currency']?.toString(),
      calculationMethod: (json['calculationMethod'] ?? '').toString(),
      calculation: rawCalc is Map
          ? Map<String, dynamic>.from(rawCalc)
          : const {},
      evidence: rawEv
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiEvidenceItemDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      evidenceStrength: (json['evidenceStrength'] ?? 'MEDIUM').toString(),
      dataCoverage: (json['dataCoverage'] ?? 'FULL_LEDGER').toString(),
      recommendedNextStep: json['recommendedNextStep']?.toString(),
      actionLabel: json['actionLabel']?.toString(),
      copilotPrompt: json['copilotPrompt']?.toString(),
      href: json['href']?.toString(),
      analysisVersion: (json['analysisVersion'] ?? 'pulse-v2.0').toString(),
      status: (json['status'] ?? 'ACTIVE').toString().toUpperCase(),
      snoozedUntil: DateTime.tryParse((json['snoozedUntil'] ?? '').toString()),
      expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()),
      lastFeedbackType: json['lastFeedbackType']?.toString(),
      feedbackCount: (json['feedbackCount'] as num?)?.toInt() ?? 0,
      matchedMemoryId: json['matchedMemoryId']?.toString(),
      matchedMemoryType: json['matchedMemoryType']?.toString(),
      matchedMemoryTitle: json['matchedMemoryTitle']?.toString(),
      memoryAnnotation: json['memoryAnnotation']?.toString(),
    );
  }
}

@immutable
class AiBriefingHighlightDto {
  const AiBriefingHighlightDto({
    required this.kind,
    required this.severity,
    required this.headline,
    required this.detail,
    required this.copilotPrompt,
  });

  final String kind;
  final String severity;
  final String headline;
  final String detail;
  final String copilotPrompt;

  factory AiBriefingHighlightDto.fromJson(Map<String, dynamic> json) {
    return AiBriefingHighlightDto(
      kind: (json['kind'] ?? 'INFO').toString(),
      severity: (json['severity'] ?? 'INFO').toString(),
      headline: (json['headline'] ?? '').toString(),
      detail: (json['detail'] ?? '').toString(),
      copilotPrompt: (json['copilotPrompt'] ?? '').toString(),
    );
  }
}

@immutable
class AiWeeklyBriefingDto {
  const AiWeeklyBriefingDto({
    required this.currency,
    required this.periodFrom,
    required this.periodTo,
    required this.previousPeriodFrom,
    required this.previousPeriodTo,
    required this.weekRevenue,
    required this.prevWeekRevenue,
    this.revenueDeltaPct,
    required this.weekExpenses,
    required this.prevWeekExpenses,
    this.expenseDeltaPct,
    required this.weekNet,
    required this.prevWeekNet,
    this.transactionCount = 0,
    this.overdueCount = 0,
    required this.overdueTotal,
    this.activeHighAlerts = 0,
    this.activeMediumAlerts = 0,
    this.topExpenseCategory,
    this.topExpenseAmount,
    required this.dataCoverageNote,
    this.generatedAt,
    this.highlights = const [],
    this.aiNarrative,
    this.aiNarrativeModel,
    this.aiNarrativeStatus = 'UNAVAILABLE',
  });

  final String currency;
  final String periodFrom;
  final String periodTo;
  final String previousPeriodFrom;
  final String previousPeriodTo;
  final Decimal weekRevenue;
  final Decimal prevWeekRevenue;
  final double? revenueDeltaPct;
  final Decimal weekExpenses;
  final Decimal prevWeekExpenses;
  final double? expenseDeltaPct;
  final Decimal weekNet;
  final Decimal prevWeekNet;
  final int transactionCount;
  final int overdueCount;
  final Decimal overdueTotal;
  final int activeHighAlerts;
  final int activeMediumAlerts;
  final String? topExpenseCategory;
  final Decimal? topExpenseAmount;
  final String dataCoverageNote;
  final DateTime? generatedAt;
  final List<AiBriefingHighlightDto> highlights;
  final String? aiNarrative;
  final String? aiNarrativeModel;
  final String aiNarrativeStatus;

  factory AiWeeklyBriefingDto.fromJson(Map<String, dynamic> json) {
    final rawHighlights = json['highlights'] as List<dynamic>? ?? const [];
    return AiWeeklyBriefingDto(
      currency: (json['currency'] ?? 'USD').toString(),
      periodFrom: (json['periodFrom'] ?? '').toString(),
      periodTo: (json['periodTo'] ?? '').toString(),
      previousPeriodFrom: (json['previousPeriodFrom'] ?? '').toString(),
      previousPeriodTo: (json['previousPeriodTo'] ?? '').toString(),
      weekRevenue: MoneyFormatter.parseDecimal(json['weekRevenue']),
      prevWeekRevenue: MoneyFormatter.parseDecimal(json['prevWeekRevenue']),
      revenueDeltaPct: (json['revenueDeltaPct'] as num?)?.toDouble(),
      weekExpenses: MoneyFormatter.parseDecimal(json['weekExpenses']),
      prevWeekExpenses: MoneyFormatter.parseDecimal(json['prevWeekExpenses']),
      expenseDeltaPct: (json['expenseDeltaPct'] as num?)?.toDouble(),
      weekNet: MoneyFormatter.parseDecimal(json['weekNet']),
      prevWeekNet: MoneyFormatter.parseDecimal(json['prevWeekNet']),
      transactionCount: (json['transactionCount'] as num?)?.toInt() ?? 0,
      overdueCount: (json['overdueCount'] as num?)?.toInt() ?? 0,
      overdueTotal: MoneyFormatter.parseDecimal(json['overdueTotal']),
      activeHighAlerts: (json['activeHighAlerts'] as num?)?.toInt() ?? 0,
      activeMediumAlerts: (json['activeMediumAlerts'] as num?)?.toInt() ?? 0,
      topExpenseCategory: json['topExpenseCategory']?.toString(),
      topExpenseAmount: json['topExpenseAmount'] != null
          ? MoneyFormatter.parseDecimal(json['topExpenseAmount'])
          : null,
      dataCoverageNote: (json['dataCoverageNote'] ?? '').toString(),
      generatedAt: DateTime.tryParse((json['generatedAt'] ?? '').toString()),
      highlights: rawHighlights
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                AiBriefingHighlightDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      aiNarrative: json['aiNarrative']?.toString(),
      aiNarrativeModel: json['aiNarrativeModel']?.toString(),
      aiNarrativeStatus:
          (json['aiNarrativeStatus'] ?? 'UNAVAILABLE').toString().toUpperCase(),
    );
  }
}

@immutable
class AiHealthDimensionDto {
  const AiHealthDimensionDto({
    required this.key,
    required this.status,
    required this.headlineValue,
    required this.summary,
    required this.formulaDescription,
    this.periodFrom,
    this.periodTo,
    required this.dataCoverage,
    this.caveat,
    this.metrics = const {},
    this.evidence = const [],
    required this.copilotPrompt,
  });

  final String key;
  final String status;
  final String headlineValue;
  final String summary;
  final String formulaDescription;
  final String? periodFrom;
  final String? periodTo;
  final String dataCoverage;
  final String? caveat;
  final Map<String, dynamic> metrics;
  final List<AiEvidenceItemDto> evidence;
  final String copilotPrompt;

  factory AiHealthDimensionDto.fromJson(Map<String, dynamic> json) {
    final rawMetrics = json['metrics'];
    final rawEv = json['evidence'] as List<dynamic>? ?? const [];
    return AiHealthDimensionDto(
      key: (json['key'] ?? '').toString(),
      status: (json['status'] ?? 'NO_DATA').toString().toUpperCase(),
      headlineValue: (json['headlineValue'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      formulaDescription: (json['formulaDescription'] ?? '').toString(),
      periodFrom: json['periodFrom']?.toString(),
      periodTo: json['periodTo']?.toString(),
      dataCoverage: (json['dataCoverage'] ?? 'NO_DATA').toString(),
      caveat: json['caveat']?.toString(),
      metrics: rawMetrics is Map
          ? Map<String, dynamic>.from(rawMetrics)
          : const {},
      evidence: rawEv
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => AiEvidenceItemDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      copilotPrompt: (json['copilotPrompt'] ?? '').toString(),
    );
  }
}

@immutable
class AiHealthGuardianDto {
  const AiHealthGuardianDto({
    required this.currency,
    this.generatedAt,
    this.analysisVersion = 'guardian-v1.0',
    required this.overallStatus,
    this.coveredDimensionsCount = 0,
    this.totalDimensionsCount = 6,
    this.stableCount = 0,
    this.watchCount = 0,
    this.needsAttentionCount = 0,
    this.noDataCount = 6,
    required this.disclaimer,
    this.dimensions = const [],
    this.aiDiagnosis,
    this.aiDiagnosisModel,
    this.aiDiagnosisStatus = 'UNAVAILABLE',
  });

  final String currency;
  final DateTime? generatedAt;
  final String analysisVersion;
  final String overallStatus;
  final int coveredDimensionsCount;
  final int totalDimensionsCount;
  final int stableCount;
  final int watchCount;
  final int needsAttentionCount;
  final int noDataCount;
  final String disclaimer;
  final List<AiHealthDimensionDto> dimensions;
  final String? aiDiagnosis;
  final String? aiDiagnosisModel;
  final String aiDiagnosisStatus;

  factory AiHealthGuardianDto.fromJson(Map<String, dynamic> json) {
    final rawDims = json['dimensions'] as List<dynamic>? ?? const [];
    return AiHealthGuardianDto(
      currency: (json['currency'] ?? 'USD').toString(),
      generatedAt: DateTime.tryParse((json['generatedAt'] ?? '').toString()),
      analysisVersion:
          (json['analysisVersion'] ?? 'guardian-v1.0').toString(),
      overallStatus:
          (json['overallStatus'] ?? 'INSUFFICIENT_DATA').toString().toUpperCase(),
      coveredDimensionsCount:
          (json['coveredDimensionsCount'] as num?)?.toInt() ?? 0,
      totalDimensionsCount:
          (json['totalDimensionsCount'] as num?)?.toInt() ?? 6,
      stableCount: (json['stableCount'] as num?)?.toInt() ?? 0,
      watchCount: (json['watchCount'] as num?)?.toInt() ?? 0,
      needsAttentionCount:
          (json['needsAttentionCount'] as num?)?.toInt() ?? 0,
      noDataCount: (json['noDataCount'] as num?)?.toInt() ?? 0,
      disclaimer: (json['disclaimer'] ?? '').toString(),
      dimensions: rawDims
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                AiHealthDimensionDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      aiDiagnosis: json['aiDiagnosis']?.toString(),
      aiDiagnosisModel: json['aiDiagnosisModel']?.toString(),
      aiDiagnosisStatus:
          (json['aiDiagnosisStatus'] ?? 'UNAVAILABLE').toString().toUpperCase(),
    );
  }
}

// ---------------------------------------------------------------------------
// Decision Lab DTOs
// ---------------------------------------------------------------------------

@immutable
class ScenarioCustomerOptionDto {
  const ScenarioCustomerOptionDto({
    required this.id,
    required this.name,
    required this.estimatedMonthlyRevenue,
    required this.openReceivables,
    required this.primaryCurrency,
  });

  final String id;
  final String name;
  final Decimal estimatedMonthlyRevenue;
  final Decimal openReceivables;
  final String primaryCurrency;

  factory ScenarioCustomerOptionDto.fromJson(Map<String, dynamic> json) {
    return ScenarioCustomerOptionDto(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      estimatedMonthlyRevenue:
          MoneyFormatter.parseDecimal(json['estimatedMonthlyRevenue']),
      openReceivables: MoneyFormatter.parseDecimal(json['openReceivables']),
      primaryCurrency: (json['primaryCurrency'] ?? 'USD').toString(),
    );
  }
}

@immutable
class ScenarioCurrencyOptionDto {
  const ScenarioCurrencyOptionDto({
    required this.currency,
    required this.spotRateToBase,
    required this.openReceivablesBase,
    required this.recurringAnnualNetBase,
  });

  final String currency;
  final Decimal spotRateToBase;
  final Decimal openReceivablesBase;
  final Decimal recurringAnnualNetBase;

  factory ScenarioCurrencyOptionDto.fromJson(Map<String, dynamic> json) {
    return ScenarioCurrencyOptionDto(
      currency: (json['currency'] ?? 'USD').toString(),
      spotRateToBase: MoneyFormatter.parseDecimal(json['spotRateToBase']),
      openReceivablesBase:
          MoneyFormatter.parseDecimal(json['openReceivablesBase']),
      recurringAnnualNetBase:
          MoneyFormatter.parseDecimal(json['recurringAnnualNetBase']),
    );
  }
}

@immutable
class DecisionLabContextDto {
  const DecisionLabContextDto({
    required this.baseCurrency,
    required this.baselineMonthlyRevenueAvg,
    required this.baselineMonthlyExpenseAvg,
    required this.totalOpenReceivables,
    required this.historicalRevenueSigma,
    required this.sigmaSource,
    this.customers = const [],
    this.exposedCurrencies = const [],
    required this.dataCoverageNote,
  });

  final String baseCurrency;
  final Decimal baselineMonthlyRevenueAvg;
  final Decimal baselineMonthlyExpenseAvg;
  final Decimal totalOpenReceivables;
  final Decimal historicalRevenueSigma;
  final String sigmaSource;
  final List<ScenarioCustomerOptionDto> customers;
  final List<ScenarioCurrencyOptionDto> exposedCurrencies;
  final String dataCoverageNote;

  factory DecisionLabContextDto.fromJson(Map<String, dynamic> json) {
    final rawCust = json['customers'] as List<dynamic>? ?? const [];
    final rawCurrs = json['exposedCurrencies'] as List<dynamic>? ?? const [];
    return DecisionLabContextDto(
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      baselineMonthlyRevenueAvg:
          MoneyFormatter.parseDecimal(json['baselineMonthlyRevenueAvg']),
      baselineMonthlyExpenseAvg:
          MoneyFormatter.parseDecimal(json['baselineMonthlyExpenseAvg']),
      totalOpenReceivables:
          MoneyFormatter.parseDecimal(json['totalOpenReceivables']),
      historicalRevenueSigma:
          MoneyFormatter.parseDecimal(json['historicalRevenueSigma']),
      sigmaSource: (json['sigmaSource'] ?? 'FALLBACK_CV_12PCT').toString(),
      customers: rawCust
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                ScenarioCustomerOptionDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      exposedCurrencies: rawCurrs
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                ScenarioCurrencyOptionDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      dataCoverageNote: (json['dataCoverageNote'] ?? '').toString(),
    );
  }
}

@immutable
class MonthlyProjectionRowDto {
  const MonthlyProjectionRowDto({
    required this.month,
    required this.monthIndex,
    required this.cumulativeBaseline,
    required this.cumulativeScenario,
    required this.mcP10Cumulative,
    required this.mcP50Cumulative,
    required this.mcP90Cumulative,
  });

  final String month;
  final int monthIndex;
  final double cumulativeBaseline;
  final double cumulativeScenario;
  final double mcP10Cumulative;
  final double mcP50Cumulative;
  final double mcP90Cumulative;

  factory MonthlyProjectionRowDto.fromJson(Map<String, dynamic> json) {
    return MonthlyProjectionRowDto(
      month: (json['month'] ?? '').toString(),
      monthIndex: (json['monthIndex'] as num?)?.toInt() ?? 0,
      cumulativeBaseline:
          (json['cumulativeBaseline'] as num?)?.toDouble() ?? 0.0,
      cumulativeScenario:
          (json['cumulativeScenario'] as num?)?.toDouble() ?? 0.0,
      mcP10Cumulative: (json['mcP10Cumulative'] as num?)?.toDouble() ?? 0.0,
      mcP50Cumulative: (json['mcP50Cumulative'] as num?)?.toDouble() ?? 0.0,
      mcP90Cumulative: (json['mcP90Cumulative'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

@immutable
class SensitivityDriverDto {
  const SensitivityDriverDto({
    required this.driverKey,
    required this.label,
    required this.downsideImpactEndingCash,
    required this.upsideImpactEndingCash,
    required this.maxSwingEndingCash,
  });

  final String driverKey;
  final String label;
  final double downsideImpactEndingCash;
  final double upsideImpactEndingCash;
  final double maxSwingEndingCash;

  factory SensitivityDriverDto.fromJson(Map<String, dynamic> json) {
    return SensitivityDriverDto(
      driverKey: (json['driverKey'] ?? '').toString(),
      label: (json['label'] ?? '').toString(),
      downsideImpactEndingCash:
          (json['downsideImpactEndingCash'] as num?)?.toDouble() ?? 0.0,
      upsideImpactEndingCash:
          (json['upsideImpactEndingCash'] as num?)?.toDouble() ?? 0.0,
      maxSwingEndingCash:
          (json['maxSwingEndingCash'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

@immutable
class ForecastVsActualRowDto {
  const ForecastVsActualRowDto({
    required this.month,
    required this.projectedNet,
    required this.actualNet,
    required this.netVariance,
  });

  final String month;
  final Decimal projectedNet;
  final Decimal actualNet;
  final Decimal netVariance;

  factory ForecastVsActualRowDto.fromJson(Map<String, dynamic> json) {
    return ForecastVsActualRowDto(
      month: (json['month'] ?? '').toString(),
      projectedNet: MoneyFormatter.parseDecimal(json['projectedNet']),
      actualNet: MoneyFormatter.parseDecimal(json['actualNet']),
      netVariance: MoneyFormatter.parseDecimal(json['netVariance']),
    );
  }
}

@immutable
class DecisionLabSimulationResultDto {
  const DecisionLabSimulationResultDto({
    this.scenarioId,
    required this.name,
    required this.presetType,
    required this.baseCurrency,
    required this.horizonMonths,
    required this.verdict,
    required this.endingBaseline,
    required this.endingScenario,
    required this.netScenarioImpact,
    required this.lowestCashPoint,
    required this.lowestCashMonth,
    required this.deficitProbabilityPct,
    required this.valueAtRiskP10,
    this.breakevenMonth,
    required this.requiredMonthlyRevenueUplift,
    this.runwayMonths,
    this.aiBrief,
    this.aiModel,
    this.aiBriefStatus,
    required this.copilotPrompt,
    required this.dataCoverageNote,
    this.monthlyProjections = const [],
    this.sensitivityDrivers = const [],
    this.forecastVsActual = const [],
    this.normalizedAssumptions = const {},
  });

  final String? scenarioId;
  final String name;
  final String presetType;
  final String baseCurrency;
  final int horizonMonths;
  final String verdict;
  final Decimal endingBaseline;
  final Decimal endingScenario;
  final Decimal netScenarioImpact;
  final Decimal lowestCashPoint;
  final String lowestCashMonth;
  final double deficitProbabilityPct;
  final Decimal valueAtRiskP10;
  final int? breakevenMonth;
  final Decimal requiredMonthlyRevenueUplift;
  final double? runwayMonths;
  final String? aiBrief;
  final String? aiModel;
  final String? aiBriefStatus;
  final String copilotPrompt;
  final String dataCoverageNote;
  final List<MonthlyProjectionRowDto> monthlyProjections;
  final List<SensitivityDriverDto> sensitivityDrivers;
  final List<ForecastVsActualRowDto> forecastVsActual;
  final Map<String, dynamic> normalizedAssumptions;

  factory DecisionLabSimulationResultDto.fromJson(Map<String, dynamic> json) {
    final rawRows = json['monthlyProjections'] as List<dynamic>? ?? const [];
    final rawDrivers = json['sensitivityDrivers'] as List<dynamic>? ?? const [];
    final rawFva = json['forecastVsActual'] as List<dynamic>? ?? const [];
    final rawAssump = json['normalizedAssumptions'];
    return DecisionLabSimulationResultDto(
      scenarioId: json['scenarioId']?.toString(),
      name: (json['name'] ?? '').toString(),
      presetType: (json['presetType'] ?? 'CUSTOM_COMPOSITE').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      horizonMonths: (json['horizonMonths'] as num?)?.toInt() ?? 6,
      verdict: (json['verdict'] ?? 'AFFORDABLE').toString().toUpperCase(),
      endingBaseline: MoneyFormatter.parseDecimal(json['endingBaseline']),
      endingScenario: MoneyFormatter.parseDecimal(json['endingScenario']),
      netScenarioImpact: MoneyFormatter.parseDecimal(json['netScenarioImpact']),
      lowestCashPoint: MoneyFormatter.parseDecimal(json['lowestCashPoint']),
      lowestCashMonth: (json['lowestCashMonth'] ?? '').toString(),
      deficitProbabilityPct:
          (json['deficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      valueAtRiskP10: MoneyFormatter.parseDecimal(json['valueAtRiskP10']),
      breakevenMonth: (json['breakevenMonth'] as num?)?.toInt(),
      requiredMonthlyRevenueUplift:
          MoneyFormatter.parseDecimal(json['requiredMonthlyRevenueUplift']),
      runwayMonths: (json['runwayMonths'] as num?)?.toDouble(),
      aiBrief: json['aiBrief']?.toString(),
      aiModel: json['aiModel']?.toString(),
      aiBriefStatus: json['aiBriefStatus']?.toString(),
      copilotPrompt: (json['copilotPrompt'] ?? '').toString(),
      dataCoverageNote: (json['dataCoverageNote'] ?? '').toString(),
      monthlyProjections: rawRows
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => MonthlyProjectionRowDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      sensitivityDrivers: rawDrivers
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => SensitivityDriverDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      forecastVsActual: rawFva
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => ForecastVsActualRowDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      normalizedAssumptions: rawAssump is Map
          ? Map<String, dynamic>.from(rawAssump)
          : const {},
    );
  }
}

@immutable
class ScenarioSummaryDto {
  const ScenarioSummaryDto({
    required this.id,
    required this.name,
    required this.presetType,
    required this.baseCurrency,
    required this.horizonMonths,
    required this.baselineStartYm,
    required this.verdict,
    required this.endingScenario,
    required this.netImpact,
    required this.deficitProbabilityPct,
    required this.pinned,
    required this.archived,
  });

  final String id;
  final String name;
  final String presetType;
  final String baseCurrency;
  final int horizonMonths;
  final String baselineStartYm;
  final String verdict;
  final Decimal endingScenario;
  final Decimal netImpact;
  final double deficitProbabilityPct;
  final bool pinned;
  final bool archived;

  factory ScenarioSummaryDto.fromJson(Map<String, dynamic> json) {
    return ScenarioSummaryDto(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      presetType: (json['presetType'] ?? 'CUSTOM_COMPOSITE').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      horizonMonths: (json['horizonMonths'] as num?)?.toInt() ?? 6,
      baselineStartYm: (json['baselineStartYm'] ?? '').toString(),
      verdict: (json['verdict'] ?? 'AFFORDABLE').toString().toUpperCase(),
      endingScenario: MoneyFormatter.parseDecimal(json['endingScenario']),
      netImpact: MoneyFormatter.parseDecimal(json['netImpact']),
      deficitProbabilityPct:
          (json['deficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      pinned: json['pinned'] as bool? ?? false,
      archived: json['archived'] as bool? ?? false,
    );
  }
}

@immutable
class CompareScenariosResponseDto {
  const CompareScenariosResponseDto({
    required this.baseCurrency,
    this.scenarios = const [],
    this.comparisonChart = const [],
    this.aiComparisonBrief,
    this.aiModel,
  });

  final String baseCurrency;
  final List<ScenarioSummaryDto> scenarios;
  final List<Map<String, dynamic>> comparisonChart;
  final String? aiComparisonBrief;
  final String? aiModel;

  factory CompareScenariosResponseDto.fromJson(Map<String, dynamic> json) {
    final rawSc = json['scenarios'] as List<dynamic>? ?? const [];
    final rawChart = json['comparisonChart'] as List<dynamic>? ?? const [];
    return CompareScenariosResponseDto(
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      scenarios: rawSc
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => ScenarioSummaryDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      comparisonChart: rawChart
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList(),
      aiComparisonBrief: json['aiComparisonBrief']?.toString(),
      aiModel: json['aiModel']?.toString(),
    );
  }
}
