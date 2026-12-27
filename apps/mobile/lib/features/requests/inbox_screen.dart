import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'my_requests_screen.dart';

/// Open requests in the provider's categories and area. Locations are approximate; no address.
class InboxScreen extends StatelessWidget {
  const InboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<ServiceRequest>>(
      load: context.api.inbox,
      builder: (context, list, reload) => list.isEmpty
          ? const EmptyState(
              icon: Icons.mark_email_read_outlined,
              title: 'You are all caught up',
              message: 'New requests near you will appear here. Customers can only find you once your profile and a service are published.',
            )
          : ListView(
              padding: pagePadding,
              children: [
                for (final r in list) ...[
                  RequestCard(
                    request: r,
                    onReturn: reload,
                    trailing: r.latestOwnQuote == null
                        ? const Pill('New', tone: Tone.waiting)
                        : Pill('Quoted ${money(r.latestOwnQuote!.amountMinor)}', tone: Tone.info),
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
    );
  }
}
