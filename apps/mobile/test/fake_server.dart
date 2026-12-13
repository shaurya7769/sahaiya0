import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A tiny in-memory stand-in for the API, enough to drive the screens in widget tests.
class FakeServer {
  final requests = <http.Request>[];
  final routes = <String, Object? Function(http.Request req)>{};

  void on(String methodAndPath, Object? Function(http.Request req) handler) => routes[methodAndPath] = handler;

  late final client = MockClient((req) async {
    requests.add(req);
    final key = '${req.method} ${req.url.path.replaceFirst('/api/v1', '')}';
    final h = routes[key];
    if (h == null) return http.Response(jsonEncode({'message': 'No fake for $key'}), 404);
    final out = h(req);
    if (out is http.Response) return out;
    return http.Response(jsonEncode(out), 200, headers: {'content-type': 'application/json'});
  });

  http.Request? last(String methodAndPath) =>
      requests.lastWhere((r) => '${r.method} ${r.url.path.replaceFirst('/api/v1', '')}' == methodAndPath, orElse: () => throw StateError('no $methodAndPath'));
}

const now = '2026-12-13T10:00:00.000Z';

Map<String, dynamic> job({String status = 'SCHEDULED', int version = 0, String myRole = 'PROVIDER', List<String> actions = const ['start', 'cancel']}) => {
  'id': 'job-1',
  'requestId': 'req-1',
  'status': status,
  'version': version,
  'myRole': myRole,
  'availableActions': actions,
  'acceptedQuote': {'amountMinor': 159900, 'scope': 'Kitchen, bathrooms and floors'},
  'provider': {
    'user': {'displayName': 'Ravi'},
  },
  'customer': {'displayName': 'Asha'},
  'review': null,
  'events': [
    {'action': 'acceptQuote', 'toStatus': 'SCHEDULED', 'actorRole': 'CUSTOMER', 'note': null, 'createdAt': now},
  ],
};
