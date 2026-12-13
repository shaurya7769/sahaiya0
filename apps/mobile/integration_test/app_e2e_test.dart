// Runs on an Android emulator against the real API and the seeded demo database:
// flutter test integration_test --dart-define=API_URL=http://10.0.2.2:3000
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sahaiya/core/api_client.dart';
import 'package:sahaiya/core/app_state.dart';
import 'package:sahaiya/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> settle(WidgetTester tester, Finder until) async {
  for (var i = 0; i < 60 && until.evaluate().isEmpty; i++) {
    await tester.pump(const Duration(milliseconds: 500));
  }
  expect(until, findsWidgets);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('customer signs in, finds the seeded cleaner and asks the helper', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final state = AppState(ApiClient(baseUrl: apiUrl));
    await state.restore();
    await tester.pumpWidget(SahaiyaApp(state: state));
    await settle(tester, find.byKey(const Key('email')));

    await tester.enterText(find.byKey(const Key('email')), 'customer@example.org');
    await tester.enterText(find.byKey(const Key('password')), 'sahaiya-demo-1');
    await tester.tap(find.byKey(const Key('submit')));
    await settle(tester, find.text('House cleaning'));

    await tester.tap(find.text('House cleaning'));
    await settle(tester, find.text('2BHK house cleaning'));

    await tester.tap(find.text('Ask'));
    await settle(tester, find.text('What is the status of my job?'));
    await tester.tap(find.text('What is the status of my job?'));
    await settle(tester, find.textContaining('is scheduled'));
  });
}
