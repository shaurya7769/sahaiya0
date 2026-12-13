// Every endpoint the app calls must exist in the server's OpenAPI contract with the same method.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('ApiClient only calls endpoints that exist in openapi.json', () {
    final spec = jsonDecode(File('../../packages/contracts/openapi.json').readAsStringSync()) as Map<String, dynamic>;
    final paths = (spec['paths'] as Map<String, dynamic>).map(
      (p, ops) => MapEntry(
        p.replaceFirst('/api/v1', '').replaceAll(RegExp(r'\{[^}]+\}'), '{}'),
        (ops as Map<String, dynamic>).keys.map((m) => m.toUpperCase()).toSet(),
      ),
    );

    final source = File('lib/core/api_client.dart').readAsStringSync();
    final calls = RegExp(r"_send\('(\w+)', '([^']+)'").allMatches(source).map((m) => (m[1]!, m[2]!.replaceAll(RegExp(r'\$\w+'), '{}'))).toList();
    expect(calls.length, greaterThan(25));

    for (final (method, path) in calls) {
      expect(paths.containsKey(path), isTrue, reason: '$path is not in the API contract');
      expect(paths[path], contains(method), reason: '$method $path is not in the API contract');
    }
  });
}
