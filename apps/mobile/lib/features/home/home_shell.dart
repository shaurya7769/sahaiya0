import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../admin/disputes_screen.dart';
import '../assistant/ask_screen.dart';
import '../discovery/discovery_screen.dart';
import '../jobs/jobs_screen.dart';
import '../provider/analytics_screen.dart';
import '../provider/listings_screen.dart';
import '../requests/inbox_screen.dart';
import '../requests/my_requests_screen.dart';

class _Tab {
  const _Tab(this.label, this.icon, this.build);
  final String label;
  final IconData icon;
  final Widget Function() build;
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
    if (s.isAdmin) {
      return [_Tab('Disputes', Icons.gavel_outlined, () => const DisputesScreen())];
    }
    if (s.isProvider) {
      return [
        _Tab('Inbox', Icons.inbox_outlined, () => const InboxScreen()),
        _Tab('Jobs', Icons.work_outline, () => const JobsScreen()),
        _Tab('Services', Icons.storefront_outlined, () => const ListingsScreen()),
        _Tab('Insights', Icons.insights_outlined, () => const AnalyticsScreen()),
        _Tab('Ask', Icons.support_agent_outlined, () => const AskScreen()),
      ];
    }
    return [
      _Tab('Explore', Icons.search, () => const DiscoveryScreen()),
      _Tab('Requests', Icons.receipt_long_outlined, () => const MyRequestsScreen()),
      _Tab('Jobs', Icons.work_outline, () => const JobsScreen()),
      _Tab('Ask', Icons.support_agent_outlined, () => const AskScreen()),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _tabs(context);
    final i = _index.clamp(0, tabs.length - 1);
    return Scaffold(
      appBar: AppBar(
        title: Text(tabs[i].label),
        actions: [IconButton(tooltip: 'Sign out', icon: const Icon(Icons.logout), onPressed: () => context.app.signOut())],
      ),
      body: KeyedSubtree(key: ValueKey(i), child: tabs[i].build()),
      bottomNavigationBar: tabs.length < 2
          ? null
          : NavigationBar(
              selectedIndex: i,
              onDestinationSelected: (v) => setState(() => _index = v),
              destinations: [for (final t in tabs) NavigationDestination(icon: Icon(t.icon), label: t.label)],
            ),
    );
  }
}
