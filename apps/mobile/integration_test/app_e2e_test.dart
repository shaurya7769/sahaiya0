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

/// Scrolls the target into view first: on a small emulator screen the category chips and the
/// helper suggestions sit in horizontal lists.
Future<void> tapText(WidgetTester tester, String text) => tapFinder(tester, find.text(text).first);

Future<void> tapFinder(WidgetTester tester, Finder f) async {
  final target = f.first;
  await tester.ensureVisible(target);
  await tester.pump(const Duration(milliseconds: 300));
  await tester.tap(target);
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
    await settle(tester, find.byKey(const Key('category-house-cleaning')));

    // The seeded booking shows as the upcoming job on Home.
    await settle(tester, find.byKey(const Key('upcoming')));

    await tapFinder(tester, find.byKey(const Key('category-house-cleaning')));
    await settle(tester, find.text('2BHK house cleaning'));

    // The provider's profile shows trust stats and a Book button for each service.
    await tapText(tester, '2BHK house cleaning');
    await settle(tester, find.text('Jobs done'));
    await tapText(tester, 'Book');
    await settle(tester, find.byKey(const Key('send-request')));
    await tester.pageBack();
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pageBack();
    await tester.pump(const Duration(milliseconds: 600));

    await tapText(tester, 'Ask');
    await settle(tester, find.text('What is the status of my job?'));
    await tapText(tester, 'What is the status of my job?');
    await settle(tester, find.textContaining('is scheduled'));
  });
}
