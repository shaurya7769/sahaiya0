import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'request_screen.dart';

/// Open requests in the provider's categories and area. Locations are approximate; no address.
class InboxScreen extends StatelessWidget {
  const InboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<ServiceRequest>>(
      load: context.api.inbox,
      builder: (context, list, reload) => list.isEmpty
          ? const EmptyState('No open requests near you right now.\nMake sure your profile and a published service are set up.')
          : ListView(
              children: [
                for (final r in list)
                  Card(
                    child: ListTile(
                      title: Text(r.description, maxLines: 2, overflow: TextOverflow.ellipsis),
                      subtitle: Text('${r.categoryName ?? ''} · posted ${when(r.createdAt)}'),
                      trailing: r.latestOwnQuote == null ? const Chip(label: Text('New')) : Text('Your quote: ${money(r.latestOwnQuote!.amountMinor)}'),
                      onTap: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: r.id)));
                        reload();
                      },
                    ),
                  ),
              ],
            ),
    );
  }
}
