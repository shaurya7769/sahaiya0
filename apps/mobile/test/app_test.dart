import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sahaiya/core/api_client.dart';
import 'package:sahaiya/core/app_state.dart';
import 'package:sahaiya/core/models.dart';
import 'package:sahaiya/features/jobs/job_screen.dart';
import 'package:sahaiya/features/assistant/ask_screen.dart';
import 'package:sahaiya/core/localities.dart';
import 'package:sahaiya/features/discovery/provider_screen.dart';
import 'package:sahaiya/features/provider/analytics_screen.dart';
import 'package:sahaiya/features/requests/request_screen.dart';
import 'package:sahaiya/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_server.dart';

Future<AppState> _state(FakeServer s, {List<String>? roles}) async {
  final state = AppState(ApiClient(baseUrl: 'http://test', client: s.client));
  if (roles != null) await state.signIn(Session(token: 't', userId: roles.first == 'CUSTOMER' ? 'cust-1' : 'prov-1', roles: roles));
  return state;
}

Widget _wrap(AppState state, Widget child) => AppScope(
  state: state,
  child: MaterialApp(home: child),
);

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('signs in and shows nearby providers for a customer', (tester) async {
    final s = FakeServer()
      ..on(
        'POST /auth/login',
        (_) => {
          'accessToken': 'tok',
          'userId': 'cust-1',
          'roles': ['CUSTOMER'],
        },
      )
      ..on(
        'GET /categories',
        (_) => [
          {'id': 'c1', 'slug': 'house-cleaning', 'name': 'House cleaning'},
        ],
      )
      ..on(
        'GET /discovery',
        (req) => [
          {
            'listingId': 'l1',
            'title': '2BHK deep clean',
            'basePriceMinor': 149900,
            'currency': 'INR',
            'providerId': 'p1',
            'providerName': 'Ravi',
            'distanceM': 1500,
            'ratingAvg': 4.5,
            'ratingCount': 2,
            'completedJobs': 3,
          },
        ],
      );
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final state = await _state(s);
    await tester.pumpWidget(SahaiyaApp(state: state));

    await tester.enterText(find.byKey(const Key('email')), 'asha@example.org');
    await tester.enterText(find.byKey(const Key('password')), 'longpassword1');
    await tester.tap(find.byKey(const Key('submit')));
    await tester.pumpAndSettle();

    expect(find.text('2BHK deep clean'), findsOneWidget);
    expect(find.text('Ravi'), findsOneWidget);
    expect(find.text('~1.5 km'), findsOneWidget);
    expect(find.text('4.5'), findsOneWidget);
    expect(find.text('3 jobs done'), findsOneWidget);
    expect(find.byKey(const Key('book-l1')), findsOneWidget);
    expect(s.last('GET /discovery')!.url.queryParameters['category'], 'house-cleaning');
    expect(s.last('GET /categories')!.headers['authorization'], 'Bearer tok');
  });

  testWidgets('home fits a small 320dp phone without overflow', (tester) async {
    final s = FakeServer()
      ..on(
        'GET /categories',
        (_) => [
          for (final (slug, name) in [('bike-taxi', 'Bike taxi'), ('phone-help', 'Phone and tech help'), ('ui-ux-design', 'UI/UX design')])
            {'id': slug, 'slug': slug, 'name': name},
        ],
      )
      ..on('GET /discovery', (_) => [])
      ..on('GET /me/jobs', (_) => []);
    tester.view.physicalSize = const Size(640, 1280);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(SahaiyaApp(state: await _state(s, roles: ['CUSTOMER'])));
    await tester.pumpAndSettle();
    expect(find.text('Phone and tech help'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('validates the registration password before calling the server', (tester) async {
    final s = FakeServer();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(SahaiyaApp(state: await _state(s)));
    await tester.tap(find.text('Create account').first);
    await tester.pump();
    await tester.enterText(find.byKey(const Key('name')), 'Asha');
    await tester.enterText(find.byKey(const Key('email')), 'asha@example.org');
    await tester.enterText(find.byKey(const Key('password')), 'short');
    await tester.tap(find.byKey(const Key('submit')));
    await tester.pump();
    expect(find.text('At least 10 characters with a letter and a digit'), findsWidgets);
    expect(s.requests, isEmpty);
  });

  testWidgets('customer sees quote revisions and can accept only the live one', (tester) async {
    final s = FakeServer()
      ..on(
        'GET /requests/req-1',
        (_) => {
          'id': 'req-1',
          'description': 'Full 2BHK clean',
          'status': 'QUOTED',
          'category': {'name': 'House cleaning'},
          'exactAddress': '42, 4th Cross',
          'createdAt': now,
          'job': null,
        },
      )
      ..on(
        'GET /requests/req-1/quotes',
        (_) => [
          for (final (rev, amount, status) in [(1, 179900, 'SUPERSEDED'), (2, 159900, 'PROPOSED')])
            {
              'id': 'q$rev',
              'providerId': 'p1',
              'provider': {
                'user': {'displayName': 'Ravi'},
              },
              'revision': rev,
              'scope': 'Clean',
              'amountMinor': amount,
              'scheduledFor': now,
              'validUntil': now,
              'status': status,
            },
        ],
      )
      ..on('GET /requests/req-1/messages', (_) => [])
      ..on('POST /quotes/q2/accept', (_) => {'id': 'job-1'})
      ..on('GET /jobs/job-1', (_) => job(myRole: 'CUSTOMER', actions: ['cancel']))
      ..on('GET /jobs/job-1/consents', (_) => []);
    final state = await _state(s, roles: ['CUSTOMER']);
    await tester.pumpWidget(_wrap(state, const RequestScreen(requestId: 'req-1', live: false)));
    await tester.pumpAndSettle();

    expect(find.textContaining('revision 1'), findsOneWidget);
    expect(find.text('Superseded'), findsOneWidget);
    expect(find.byKey(const Key('accept-1')), findsNothing);
    await tester.tap(find.byKey(const Key('accept-2')));
    await tester.pumpAndSettle();
    expect(s.requests.where((r) => r.method == 'POST'), isEmpty, reason: 'accepting asks for confirmation first');
    await tester.tap(find.byKey(const Key('confirm-accept')));
    await tester.pumpAndSettle();
    expect(s.last('POST /quotes/q2/accept')!.headers['idempotency-key'], isNotEmpty);
  });

  testWidgets('job actions come from the server and send the version that was read', (tester) async {
    var current = job(version: 3);
    final s = FakeServer()
      ..on('GET /jobs/job-1', (_) => current)
      ..on('GET /jobs/job-1/consents', (_) => [])
      ..on('POST /jobs/job-1/transitions', (req) {
        current = job(status: 'IN_PROGRESS', version: 4, actions: ['submitCompletion', 'openDispute']);
        return {'replayed': false, 'job': current};
      });
    final state = await _state(s, roles: ['PROVIDER']);
    await tester.pumpWidget(_wrap(state, const JobScreen(jobId: 'job-1', live: false)));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('action-start')), findsOneWidget);
    expect(find.byKey(const Key('action-confirmCompletion')), findsNothing);
    await tester.tap(find.byKey(const Key('action-start')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Yes'));
    await tester.pumpAndSettle();

    final sent = jsonDecode(s.last('POST /jobs/job-1/transitions')!.body) as Map<String, dynamic>;
    expect(sent, {'action': 'start', 'expectedVersion': 3});
    expect(find.text('In progress'), findsOneWidget);
    expect(find.byKey(const Key('action-submitCompletion')), findsOneWidget);
  });

  testWidgets('analytics show each value with its definition', (tester) async {
    final s = FakeServer()
      ..on(
        'GET /me/analytics',
        (_) => {
          'earningsMinor': {'value': 180000, 'definition': 'Payouts minus refund adjustments, in paise, from the ledger'},
          'jobsCompleted': {'value': 1, 'definition': 'Jobs whose customer confirmed completion'},
          'ratingAverage': {'value': null, 'definition': 'Mean of 1-5 star reviews'},
        },
      );
    final state = await _state(s, roles: ['PROVIDER']);
    await tester.pumpWidget(_wrap(state, const Scaffold(body: AnalyticsScreen())));
    await tester.pumpAndSettle();
    expect(find.text('₹1,800'), findsOneWidget);
    expect(find.text('—'), findsOneWidget);
    await tester.tap(find.byKey(const Key('metric-earningsMinor')));
    await tester.pumpAndSettle();
    expect(find.textContaining('from the ledger'), findsOneWidget);
  });

  testWidgets('ask shows the answer with the records it cites, and refusals', (tester) async {
    final s = FakeServer()
      ..on('POST /assistant/ask', (req) {
        final q = (jsonDecode(req.body) as Map<String, dynamic>)['question'] as String;
        return q.startsWith('Cancel')
            ? {'intent': 'refused', 'answer': "I can't take actions on your behalf.", 'citations': <Object>[], 'refused': true, 'reason': 'action'}
            : {
                'intent': 'status',
                'answer': 'Your house cleaning job 2366c189 is scheduled.',
                'refused': false,
                'citations': [
                  {'kind': 'job', 'id': 'job-1', 'label': 'Job 2366c189 (house cleaning)'},
                ],
              };
      });
    final state = await _state(s, roles: ['CUSTOMER']);
    await tester.pumpWidget(_wrap(state, const Scaffold(body: AskScreen())));
    await tester.tap(find.text('What is the status of my job?'));
    await tester.pumpAndSettle();
    expect(find.text('Your house cleaning job 2366c189 is scheduled.'), findsOneWidget);
    expect(find.text('Job 2366c189 (house cleaning)'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('ask-field')), 'Cancel my job');
    await tester.tap(find.byKey(const Key('ask-send')));
    await tester.pumpAndSettle();
    expect(find.text("I can't take actions on your behalf."), findsOneWidget);
    expect(find.byIcon(Icons.block), findsOneWidget);
  });

  testWidgets('provider profile shows trust stats and every service can be booked', (tester) async {
    final s = FakeServer()
      ..on(
        'GET /providers/p1',
        (_) => {
          'id': 'p1',
          'bio': 'Ten years of deep cleaning in South Bengaluru.',
          'verifiedAt': now,
          'user': {'displayName': 'Ravi Kumar'},
          'ratingAvg': 4.5,
          'ratingCount': 2,
          'completedJobs': 3,
          'listings': [
            {
              'id': 'l1',
              'title': '2BHK deep clean',
              'description': 'Kitchen, bathrooms, floors',
              'basePriceMinor': 149900,
              'category': {'id': 'c1', 'slug': 'house-cleaning', 'name': 'House cleaning'},
            },
          ],
          'reviews': [
            {'rating': 5, 'comment': 'Spotless', 'createdAt': now},
          ],
        },
      );
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final state = await _state(s, roles: ['CUSTOMER']);
    await tester.pumpWidget(_wrap(state, ProviderScreen(providerId: 'p1', locality: localities.first)));
    await tester.pumpAndSettle();
    expect(find.text('ID verified'), findsOneWidget);
    expect(find.text('4.5'), findsOneWidget);
    expect(find.text('Jobs done'), findsOneWidget);
    await tester.tap(find.byKey(const Key('book-l1')));
    await tester.pumpAndSettle();
    expect(find.text('with Ravi Kumar'), findsOneWidget);
    expect(find.byKey(const Key('send-request')), findsOneWidget);
  });

  testWidgets('job shows its service, price, schedule and progress', (tester) async {
    final s = FakeServer()
      ..on(
        'GET /jobs/job-1',
        (_) => {
          ...job(myRole: 'CUSTOMER', actions: ['cancel']),
          'acceptedQuote': {'amountMinor': 159900, 'scope': 'Kitchen, bathrooms and floors', 'scheduledFor': now},
          'request': {
            'description': 'Full 2BHK clean',
            'category': {'slug': 'house-cleaning', 'name': 'House cleaning'},
          },
        },
      )
      ..on('GET /jobs/job-1/consents', (_) => []);
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final state = await _state(s, roles: ['CUSTOMER']);
    await tester.pumpWidget(_wrap(state, const JobScreen(jobId: 'job-1', live: false)));
    await tester.pumpAndSettle();
    expect(find.text('House cleaning'), findsOneWidget);
    expect(find.text('with Ravi'), findsOneWidget);
    expect(find.text('₹1,599'), findsOneWidget);
    expect(find.text('Booked'), findsOneWidget);
    expect(find.text('Full 2BHK clean'), findsOneWidget);
    expect(find.byKey(const Key('action-cancel')), findsOneWidget);
  });
}
