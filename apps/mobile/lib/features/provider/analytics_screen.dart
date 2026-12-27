import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

/// Every number comes with the definition the server used to compute it (tap a tile to read it).
class AnalyticsScreen extends StatelessWidget {
  const AnalyticsScreen({super.key});

  static const _tiles = [
    ('jobsCompleted', 'Jobs completed', Icons.task_alt),
    ('activeJobs', 'Active jobs', Icons.pending_actions),
    ('ratingAverage', 'Average rating', Icons.star_rounded),
    ('ratingCount', 'Reviews', Icons.reviews_outlined),
    ('completionRate', 'Completion rate', Icons.donut_large),
    ('medianResponseMinutes', 'Median reply time', Icons.bolt),
    ('repeatCustomers', 'Repeat customers', Icons.favorite_outline),
    ('jobsCancelled', 'Cancelled', Icons.event_busy_outlined),
    ('jobsDisputed', 'Disputed', Icons.gavel_outlined),
  ];

  static String _format(String key, num? v) {
    if (v == null) return '—';
    return switch (key) {
      'completionRate' => '${v.round()}%',
      'ratingAverage' => v.toStringAsFixed(1),
      'medianResponseMinutes' => '${v.round()} min',
      _ => '$v',
    };
  }

  void _explain(BuildContext context, String label, Metric m) => showSheet<void>(context, title: label, builder: (_) => Text(m.definition));

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Loader<Map<String, Metric>>(
      load: context.api.analytics,
      builder: (context, m, _) {
        if (m.isEmpty) {
          return const EmptyState(icon: Icons.insights_outlined, title: 'No insights yet', message: 'Set up your profile and publish a service to start.');
        }
        final earnings = m['earningsMinor'];
        final held = m['heldMinor'];
        return ListView(
          padding: pagePadding,
          children: [
            if (earnings != null)
              GestureDetector(
                onTap: () => _explain(context, 'Earnings', earnings),
                child: HeroPanel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Earnings', style: t.labelLarge?.copyWith(color: Colors.white70)),
                      const SizedBox(height: 4),
                      Text(
                        earnings.value == null ? '—' : money(earnings.value!.toInt()),
                        key: const Key('metric-earningsMinor'),
                        style: t.displaySmall?.copyWith(color: Colors.white),
                      ),
                      if (held != null) ...[
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            const Icon(Icons.lock_clock, size: 16, color: Brand.marigold),
                            const SizedBox(width: 6),
                            Text(
                              '${held.value == null ? '—' : money(held.value!.toInt())} on hold in disputes',
                              key: const Key('metric-heldMinor'),
                              style: t.bodySmall?.copyWith(color: Colors.white70),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 16),
            LayoutBuilder(
              builder: (context, c) {
                final w = (c.maxWidth - 12) / 2;
                return Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    for (final (k, label, icon) in _tiles)
                      if (m[k] != null)
                        SizedBox(
                          width: w,
                          child: Panel(
                            onTap: () => _explain(context, label, m[k]!),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    IconTile(icon, size: 34, color: k == 'ratingAverage' ? Brand.marigold : null),
                                    const Spacer(),
                                    Icon(Icons.info_outline, size: 16, color: Theme.of(context).colorScheme.outline),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                Text(_format(k, m[k]!.value), key: Key('metric-$k'), style: t.headlineSmall),
                                Text(label, style: t.labelMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
                              ],
                            ),
                          ),
                        ),
                  ],
                );
              },
            ),
          ],
        );
      },
    );
  }
}
