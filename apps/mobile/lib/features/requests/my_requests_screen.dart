import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'request_screen.dart';

class MyRequestsScreen extends StatelessWidget {
  const MyRequestsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<ServiceRequest>>(
      load: context.api.myRequests,
      builder: (context, list, reload) => list.isEmpty
          ? const EmptyState('No requests yet. Find a service in Explore.')
          : ListView(
              children: [
                for (final r in list)
                  Card(
                    child: ListTile(
                      title: Text(r.description, maxLines: 2, overflow: TextOverflow.ellipsis),
                      subtitle: Text('${r.categoryName ?? ''} · ${when(r.createdAt)}'),
                      trailing: StatusChip(r.status),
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
