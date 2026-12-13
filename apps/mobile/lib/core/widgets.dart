import 'package:material_ui/material_ui.dart';

import '../core/format.dart';

/// Loads data with [load], shows a spinner, an error with retry, or [builder]. Pull to refresh.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  late Future<T> _future = widget.load();

  Future<void> _reload() async {
    final f = widget.load();
    setState(() {
      _future = f;
    });
    await f.catchError((_) => null as T);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<T>(
      future: _future,
      builder: (context, snap) {
        if (snap.hasError) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('${snap.error}', textAlign: TextAlign.center),
                const SizedBox(height: 8),
                FilledButton.tonal(onPressed: _reload, child: const Text('Retry')),
              ],
            ),
          );
        }
        if (!snap.hasData) return const Center(child: CircularProgressIndicator());
        return RefreshIndicator(onRefresh: _reload, child: widget.builder(context, snap.data as T, _reload));
      },
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final bad = {'CANCELLED', 'DISPUTED', 'REJECTED', 'EXPIRED', 'WITHDRAWN', 'SUPERSEDED'}.contains(status);
    final done = {'COMPLETED', 'RESOLVED', 'ACCEPTED'}.contains(status);
    final color = bad ? scheme.errorContainer : (done ? scheme.primaryContainer : scheme.secondaryContainer);
    return Chip(label: Text(statusLabel(status)), backgroundColor: color, visualDensity: VisualDensity.compact, side: BorderSide.none);
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState(this.message, {super.key, this.icon = Icons.inbox_outlined});
  final String message;
  final IconData icon;

  @override
  Widget build(BuildContext context) => ListView(
    children: [
      const SizedBox(height: 120),
      Icon(icon, size: 48, color: Theme.of(context).colorScheme.outline),
      const SizedBox(height: 12),
      Center(child: Text(message, textAlign: TextAlign.center)),
    ],
  );
}
