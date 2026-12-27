/// Typed views over the API's JSON. Field names mirror packages/contracts/openapi.json.
library;

typedef Json = Map<String, dynamic>;

DateTime? _date(dynamic v) => v == null ? null : DateTime.parse(v as String).toLocal();

class Session {
  Session({required this.token, required this.userId, required this.roles});
  final String token;
  final String userId;
  final List<String> roles;

  bool get isCustomer => roles.contains('CUSTOMER');
  bool get isProvider => roles.contains('PROVIDER');
  bool get isAdmin => roles.contains('ADMIN');

  factory Session.fromJson(Json j) => Session(token: j['accessToken'] as String, userId: j['userId'] as String, roles: List<String>.from(j['roles'] as List));
  Json toJson() => {'accessToken': token, 'userId': userId, 'roles': roles};
}

class Category {
  Category(this.id, this.slug, this.name);
  final String id, slug, name;
  factory Category.fromJson(Json j) => Category(j['id'] as String, j['slug'] as String, j['name'] as String);
}

class DiscoveryResult {
  DiscoveryResult.fromJson(Json j)
    : listingId = j['listingId'] as String,
      title = j['title'] as String,
      basePriceMinor = j['basePriceMinor'] as int,
      providerId = j['providerId'] as String,
      providerName = j['providerName'] as String,
      distanceM = (j['distanceM'] as num).toInt(),
      ratingAvg = (j['ratingAvg'] as num?)?.toDouble(),
      ratingCount = j['ratingCount'] as int,
      completedJobs = j['completedJobs'] as int;
  final String listingId, title, providerId, providerName;
  final int basePriceMinor, distanceM, ratingCount, completedJobs;
  final double? ratingAvg;
}

class ServiceRequest {
  ServiceRequest.fromJson(Json j)
    : id = j['id'] as String,
      description = j['description'] as String,
      status = j['status'] as String,
      categoryName = (j['category'] as Json?)?['name'] as String?,
      categorySlug = (j['category'] as Json?)?['slug'] as String?,
      exactAddress = j['exactAddress'] as String?,
      createdAt = _date(j['createdAt'])!,
      jobId = (j['job'] as Json?)?['id'] as String?,
      latestOwnQuote = ((j['quotes'] as List?)?.isNotEmpty ?? false) ? Quote.fromJson((j['quotes'] as List).first as Json) : null;
  final String id, description, status;
  final String? categoryName, categorySlug, exactAddress, jobId;
  final DateTime createdAt;
  final Quote? latestOwnQuote;
}

class Quote {
  Quote.fromJson(Json j)
    : id = j['id'] as String,
      providerId = j['providerId'] as String,
      providerName = ((j['provider'] as Json?)?['user'] as Json?)?['displayName'] as String?,
      revision = j['revision'] as int,
      scope = j['scope'] as String,
      amountMinor = j['amountMinor'] as int,
      scheduledFor = _date(j['scheduledFor'])!,
      validUntil = _date(j['validUntil'])!,
      status = j['status'] as String;
  final String id, providerId, scope, status;
  final String? providerName;
  final int revision, amountMinor;
  final DateTime scheduledFor, validUntil;
}

class JobEvent {
  JobEvent.fromJson(Json j)
    : action = j['action'] as String,
      toStatus = j['toStatus'] as String,
      actorRole = j['actorRole'] as String,
      note = j['note'] as String?,
      createdAt = _date(j['createdAt'])!;
  final String action, toStatus, actorRole;
  final String? note;
  final DateTime createdAt;
}

class Job {
  Job.fromJson(Json j)
    : id = j['id'] as String,
      requestId = j['requestId'] as String,
      status = j['status'] as String,
      version = j['version'] as int,
      myRole = j['myRole'] as String?,
      availableActions = List<String>.from((j['availableActions'] as List?) ?? const []),
      amountMinor = (j['acceptedQuote'] as Json?)?['amountMinor'] as int?,
      scope = (j['acceptedQuote'] as Json?)?['scope'] as String?,
      scheduledFor = _date((j['acceptedQuote'] as Json?)?['scheduledFor']),
      title = ((j['request'] as Json?)?['category'] as Json?)?['name'] as String?,
      categorySlug = ((j['request'] as Json?)?['category'] as Json?)?['slug'] as String?,
      description = (j['request'] as Json?)?['description'] as String?,
      providerName = (((j['provider'] as Json?)?['user']) as Json?)?['displayName'] as String?,
      customerName = (j['customer'] as Json?)?['displayName'] as String?,
      hasReview = j['review'] != null,
      events = ((j['events'] as List?) ?? const []).map((e) => JobEvent.fromJson(e as Json)).toList();
  final String id, requestId, status;
  final int version;
  final String? myRole, scope, title, categorySlug, description, providerName, customerName;
  final DateTime? scheduledFor;
  final int? amountMinor;

  bool get isActive => const {'SCHEDULED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'DISPUTED'}.contains(status);
  final List<String> availableActions;
  final bool hasReview;
  final List<JobEvent> events;
}

class ChatMessage {
  ChatMessage.fromJson(Json j)
    : id = j['id'] as String,
      body = j['body'] as String,
      senderId = (j['sender'] as Json)['id'] as String,
      senderName = (j['sender'] as Json)['displayName'] as String,
      createdAt = _date(j['createdAt'])!;
  final String id, body, senderId, senderName;
  final DateTime createdAt;
}

class Metric {
  Metric.fromJson(Json j) : value = j['value'] as num?, definition = j['definition'] as String;
  final num? value;
  final String definition;
}

class Consent {
  Consent.fromJson(Json j) : id = j['id'] as String, purpose = j['purpose'] as String, revoked = j['revokedAt'] != null;
  final String id, purpose;
  final bool revoked;
}

class Listing {
  Listing.fromJson(Json j)
    : id = j['id'] as String,
      title = j['title'] as String,
      description = j['description'] as String,
      basePriceMinor = j['basePriceMinor'] as int,
      published = j['published'] as bool,
      categoryName = (j['category'] as Json?)?['name'] as String?;
  final String id, title, description;
  final int basePriceMinor;
  final bool published;
  final String? categoryName;
}

class Citation {
  Citation.fromJson(Json j) : kind = j['kind'] as String, id = j['id'] as String, label = j['label'] as String;
  final String kind, id, label;
}

class AssistantAnswer {
  AssistantAnswer.fromJson(Json j)
    : answer = j['answer'] as String,
      refused = j['refused'] as bool,
      citations = [for (final c in j['citations'] as List) Citation.fromJson(c as Json)];
  final String answer;
  final bool refused;
  final List<Citation> citations;
}
