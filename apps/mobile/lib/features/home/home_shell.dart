import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../account/account_screen.dart';
import '../admin/disputes_screen.dart';
import '../assistant/ask_screen.dart';
import '../discovery/discovery_screen.dart';
import '../jobs/bookings_screen.dart';
import '../jobs/jobs_screen.dart';
import '../provider/analytics_screen.dart';
import '../provider/listings_screen.dart';
import '../requests/inbox_screen.dart';

class _Tab {
  const _Tab(this.label, this.icon, this.selectedIcon, this.build, {this.title});
  final String label;
  final IconData icon, selectedIcon;
  final Widget Function() build;

  /// Large page title shown above the tab. Null when the tab draws its own header.
  final String? title;
}

/// Bottom navigation that adapts to the signed-in role.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  List<_Tab> _tabs(BuildContext context) {
    final s = context.app.session!;
    const account = _Tab('Account', Icons.person_outline, Icons.person, AccountScreen.new, title: 'Account');
    if (s.isAdmin) {
      return [_Tab('Disputes', Icons.gavel_outlined, Icons.gavel, DisputesScreen.new, title: 'Open disputes'), account];
    }
    if (s.isProvider) {
      return [
        _Tab('Inbox', Icons.inbox_outlined, Icons.inbox, InboxScreen.new, title: 'New requests'),
        _Tab('Jobs', Icons.work_outline, Icons.work, JobsScreen.new, title: 'Your jobs'),
        _Tab('Services', Icons.storefront_outlined, Icons.storefront, ListingsScreen.new, title: 'Your services'),
        _Tab('Insights', Icons.insights_outlined, Icons.insights, AnalyticsScreen.new, title: 'Insights'),
        account,
      ];
    }
    return [
      _Tab('Home', Icons.home_outlined, Icons.home, DiscoveryScreen.new),
      _Tab('Bookings', Icons.event_note_outlined, Icons.event_note, BookingsScreen.new, title: 'Bookings'),
      _Tab('Ask', Icons.forum_outlined, Icons.forum, AskScreen.new, title: 'Ask SAHAIYA'),
      account,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _tabs(context);
    final i = _index.clamp(0, tabs.length - 1);
    final tab = tabs[i];
    final s = context.app.session!;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (tab.title != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 12, 8),
                child: Row(
                  children: [
                    Expanded(child: Text(tab.title!, style: Theme.of(context).textTheme.headlineMedium)),
                    if (!s.isCustomer && tab.label != 'Account')
                      IconButton.filledTonal(
                        key: const Key('open-ask'),
                        tooltip: 'Ask SAHAIYA',
                        icon: const Icon(Icons.forum_outlined),
                        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AskPage())),
                      ),
                  ],
                ),
              ),
            Expanded(
              child: KeyedSubtree(key: ValueKey('${s.userId}-$i'), child: tab.build()),
            ),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: i,
        onDestinationSelected: (v) => setState(() => _index = v),
        destinations: [for (final t in tabs) NavigationDestination(icon: Icon(t.icon), selectedIcon: Icon(t.selectedIcon), label: t.label)],
      ),
    );
  }
}
