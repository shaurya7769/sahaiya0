import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import 'models.dart';

class ApiException implements Exception {
  ApiException(this.status, this.message);
  final int status;
  final String message;
  @override
  String toString() => message;
}

/// Thin typed client over the SAHAIYA REST API. Every path used here is checked against
/// packages/contracts/openapi.json by test/contract_test.dart, so client and server cannot drift.
class ApiClient {
  ApiClient({required this.baseUrl, http.Client? client}) : _http = client ?? http.Client();

  /// Changeable at runtime from the login screen, so one APK works on an emulator, a phone on
  /// the same Wi-Fi as the laptop, or against a hosted API.
  String baseUrl;
  final http.Client _http;
  String? token;

  static final _rand = Random.secure();

  /// A fresh key per user action; the server makes retries of the same action safe.
  static String newIdempotencyKey() => List.generate(24, (_) => _rand.nextInt(36).toRadixString(36)).join();

  Future<dynamic> _send(String method, String path, {Object? body, Map<String, String>? query, String? idempotencyKey}) async {
    final uri = Uri.parse('$baseUrl/api/v1$path').replace(queryParameters: query);
    final req = http.Request(method, uri)
      ..headers.addAll({'content-type': 'application/json', if (token != null) 'authorization': 'Bearer $token', 'idempotency-key': ?idempotencyKey});
    if (body != null) req.body = jsonEncode(body);
    final res = await http.Response.fromStream(await _http.send(req));
    final decoded = res.body.isEmpty ? null : jsonDecode(res.body);
    if (res.statusCode >= 400) {
      final msg = decoded is Map ? decoded['message'] : null;
      throw ApiException(res.statusCode, msg is List ? msg.join('\n') : (msg?.toString() ?? 'Request failed (${res.statusCode})'));
    }
    return decoded;
  }

  List<T> _list<T>(dynamic d, T Function(Json) f) => (d as List).map((e) => f(e as Json)).toList();

  // Auth
  Future<Session> login(String email, String password) async =>
      Session.fromJson(await _send('POST', '/auth/login', body: {'email': email, 'password': password}) as Json);
  Future<Session> register(String email, String password, String displayName, String role) async =>
      Session.fromJson(await _send('POST', '/auth/register', body: {'email': email, 'password': password, 'displayName': displayName, 'role': role}) as Json);
  Future<Json> me() async => await _send('GET', '/auth/me') as Json;

  // Catalog
  Future<List<Category>> categories() async => _list(await _send('GET', '/categories'), Category.fromJson);
  Future<List<DiscoveryResult>> discover(String category, double lat, double lng) async =>
      _list(await _send('GET', '/discovery', query: {'category': category, 'lat': '$lat', 'lng': '$lng'}), DiscoveryResult.fromJson);
  Future<Json> provider(String id) async => await _send('GET', '/providers/$id') as Json;
  Future<Json> saveProfile({required String bio, required double lat, required double lng, required int radiusM}) async =>
      await _send('PUT', '/providers/me', body: {'bio': bio, 'areaLat': lat, 'areaLng': lng, 'areaRadiusM': radiusM}) as Json;
  Future<List<Listing>> myListings() async => _list(await _send('GET', '/me/listings'), Listing.fromJson);
  Future<void> createListing(String categorySlug, String title, String description, int basePriceMinor) =>
      _send('POST', '/listings', body: {'categorySlug': categorySlug, 'title': title, 'description': description, 'basePriceMinor': basePriceMinor});
  Future<void> setPublished(String listingId, bool published) => _send('PATCH', '/listings/$listingId', body: {'published': published});

  // Requests and quotes
  Future<ServiceRequest> createRequest({
    required String categorySlug,
    String? listingId,
    required String description,
    required double lat,
    required double lng,
    required String exactAddress,
  }) async => ServiceRequest.fromJson(
    await _send(
      'POST',
      '/requests',
      body: {
        'categorySlug': categorySlug,
        'listingId': ?listingId,
        'description': description,
        'approxLat': lat,
        'approxLng': lng,
        'exactAddress': exactAddress,
      },
    ) as Json,
  );
  Future<List<ServiceRequest>> myRequests() async => _list(await _send('GET', '/me/requests'), ServiceRequest.fromJson);
  Future<List<ServiceRequest>> inbox() async => _list(await _send('GET', '/me/inbox'), ServiceRequest.fromJson);
  Future<ServiceRequest> request(String id) async => ServiceRequest.fromJson(await _send('GET', '/requests/$id') as Json);
  Future<void> withdraw(String id) => _send('POST', '/requests/$id/withdraw');
  Future<List<Quote>> quotes(String requestId) async => _list(await _send('GET', '/requests/$requestId/quotes'), Quote.fromJson);
  Future<void> proposeQuote(
    String requestId, {
    required String scope,
    required int amountMinor,
    required DateTime scheduledFor,
    required DateTime validUntil,
  }) => _send(
    'POST',
    '/requests/$requestId/quotes',
    idempotencyKey: newIdempotencyKey(),
    body: {
      'scope': scope,
      'amountMinor': amountMinor,
      'scheduledFor': scheduledFor.toUtc().toIso8601String(),
      'validUntil': validUntil.toUtc().toIso8601String(),
    },
  );
  Future<String> acceptQuote(String quoteId) async =>
      (await _send('POST', '/quotes/$quoteId/accept', idempotencyKey: newIdempotencyKey()) as Json)['id'] as String;

  // Jobs
  Future<List<Job>> myJobs() async => _list(await _send('GET', '/me/jobs'), Job.fromJson);
  Future<Job> job(String id) async => Job.fromJson(await _send('GET', '/jobs/$id') as Json);
  Future<void> transition(String jobId, String action, int expectedVersion, {String? note, int? refundMinor}) => _send(
    'POST',
    '/jobs/$jobId/transitions',
    idempotencyKey: newIdempotencyKey(),
    body: {'action': action, 'expectedVersion': expectedVersion, 'note': ?note, 'refundMinor': ?refundMinor},
  );

  // Chat
  Future<List<ChatMessage>> messages(String requestId) async => _list(await _send('GET', '/requests/$requestId/messages'), ChatMessage.fromJson);
  Future<void> sendMessage(String requestId, String body) => _send('POST', '/requests/$requestId/messages', body: {'body': body});

  // Trust
  Future<void> review(String jobId, int rating, String? comment) =>
      _send('POST', '/jobs/$jobId/review', body: {'rating': rating, if (comment != null && comment.isNotEmpty) 'comment': comment});
  Future<List<Consent>> consents(String jobId) async => _list(await _send('GET', '/jobs/$jobId/consents'), Consent.fromJson);
  Future<void> grantConsent(String jobId, String purpose) => _send('POST', '/jobs/$jobId/consents', body: {'purpose': purpose});
  Future<void> revokeConsent(String consentId) => _send('DELETE', '/consents/$consentId');

  // Analytics and admin
  Future<Map<String, Metric>> analytics() async => (await _send('GET', '/me/analytics') as Json).map((k, v) => MapEntry(k, Metric.fromJson(v as Json)));
  Future<List<Job>> disputes() async => _list(await _send('GET', '/admin/disputes'), Job.fromJson);

  // Bounded helper: answers from the caller's own records, with citations.
  Future<AssistantAnswer> ask(String question) async =>
      AssistantAnswer.fromJson(await _send('POST', '/assistant/ask', body: {'question': question}) as Json);
}
