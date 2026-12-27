import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/widgets.dart';
import '../assistant/ask_screen.dart';
import 'server_dialog.dart';

/// Who is signed in, how SAHAIYA handles their data, the connection setting and sign-out.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final s = app.session!;
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final name = app.displayName ?? '';
    final role = s.isAdmin ? 'Support' : (s.isProvider ? 'Service provider' : 'Customer');
    return ListView(
      padding: pagePadding,
      children: [
        Panel(
          child: Row(
            children: [
              Avatar(name.isEmpty ? role : name, size: 56),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name.isEmpty ? 'Signed in' : name, style: t.titleLarge),
                    if (app.me?['email'] != null) Text(app.me!['email'] as String, style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
                    const SizedBox(height: 8),
                    Pill(role, icon: s.isProvider ? Icons.handyman_outlined : (s.isAdmin ? Icons.support_agent : Icons.person_outline)),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SectionHeader('Help and privacy'),
        Panel(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              if (!s.isCustomer)
                ListTile(
                  leading: const Icon(Icons.forum_outlined),
                  title: const Text('Ask SAHAIYA'),
                  subtitle: const Text('Answers from your own records'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AskPage())),
                ),
              ListTile(
                leading: const Icon(Icons.verified_user_outlined),
                title: const Text('How SAHAIYA protects you'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _showPromises(context),
              ),
              ListTile(
                key: const Key('server'),
                leading: const Icon(Icons.dns_outlined),
                title: const Text('Connection'),
                subtitle: Text(app.api.baseUrl, maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => editServer(context),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          key: const Key('sign-out'),
          style: OutlinedButton.styleFrom(foregroundColor: scheme.error),
          onPressed: app.signOut,
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
        ),
        const SizedBox(height: 16),
        Text(
          'SAHAIYA 0.2.1',
          textAlign: TextAlign.center,
          style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }

  void _showPromises(BuildContext context) {
    const promises = [
      (
        Icons.request_quote_outlined,
        'Clear agreements',
        'Scope, price and time are fixed in one quote before any work starts. Changes need a new quote you accept.',
      ),
      (
        Icons.location_off_outlined,
        'Your address stays private',
        'Providers see only your rough area until you accept their quote. You can stop sharing at any time.',
      ),
      (Icons.star_outline, 'Reviews you can trust', 'Only customers with a completed job can leave a review, and only once per job.'),
      (Icons.gavel_outlined, 'Fair disputes', 'If something goes wrong, raise a dispute. Payouts on that job are held until support resolves it.'),
    ];
    showSheet<void>(
      context,
      title: 'How SAHAIYA protects you',
      builder: (ctx) => Column(
        children: [
          for (final (icon, title, body) in promises)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  IconTile(icon, size: 40),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: Theme.of(ctx).textTheme.titleSmall),
                        const SizedBox(height: 2),
                        Text(body, style: Theme.of(ctx).textTheme.bodyMedium),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
