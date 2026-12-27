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
          ? const EmptyState(icon: Icons.receipt_long_outlined, title: 'No requests yet', message: 'Pick a service on Home to ask for quotes.')
          : ListView(
              padding: pagePadding,
              children: [
                for (final r in list) ...[RequestCard(request: r, onReturn: reload), const SizedBox(height: 12)],
              ],
            ),
    );
  }
}

class RequestCard extends StatelessWidget {
  const RequestCard({super.key, required this.request, required this.onReturn, this.trailing});
  final ServiceRequest request;
  final Future<void> Function() onReturn;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final r = request;
    final (icon, color) = categoryStyle(r.categorySlug ?? r.categoryName);
    return Panel(
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: r.id)));
        onReturn();
      },
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          IconTile(icon, color: color),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(r.categoryName ?? 'Request', style: t.titleMedium)),
                    trailing ?? StatusChip(r.status),
                  ],
                ),
                const SizedBox(height: 4),
                Text(r.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodyMedium),
                const SizedBox(height: 8),
                Text('Posted ${friendlyWhen(r.createdAt)}', style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
