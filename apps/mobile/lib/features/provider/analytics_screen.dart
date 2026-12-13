import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';

/// Every number comes with the definition the server used to compute it.
class AnalyticsScreen extends StatelessWidget {
  const AnalyticsScreen({super.key});

  static const _order = [
    ('earningsMinor', 'Earnings', true),
    ('heldMinor', 'On hold (disputes)', true),
    ('jobsCompleted', 'Jobs completed', false),
    ('activeJobs', 'Active jobs', false),
    ('completionRate', 'Completion rate %', false),
    ('ratingAverage', 'Average rating', false),
    ('ratingCount', 'Reviews', false),
    ('medianResponseMinutes', 'Median response (min)', false),
    ('repeatCustomers', 'Repeat customers', false),
    ('jobsCancelled', 'Cancelled', false),
    ('jobsDisputed', 'Disputed', false),
  ];

  @override
  Widget build(BuildContext context) {
    return Loader<Map<String, Metric>>(
      load: context.api.analytics,
      builder: (context, m, _) => m.isEmpty
          ? const EmptyState('Set up your profile to see insights.', icon: Icons.insights_outlined)
          : GridView.extent(
              maxCrossAxisExtent: 260,
              childAspectRatio: 1.5,
              padding: const EdgeInsets.all(12),
              children: [
                for (final (k, label, isMoney) in _order)
                  if (m[k] != null)
                    Tooltip(
                      message: m[k]!.definition,
                      child: Card(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(label, style: Theme.of(context).textTheme.labelLarge),
                              Text(
                                m[k]!.value == null ? '—' : (isMoney ? money(m[k]!.value!.toInt()) : '${m[k]!.value}'),
                                key: Key('metric-$k'),
                                style: Theme.of(context).textTheme.headlineSmall,
                              ),
                              Text(m[k]!.definition, maxLines: 2, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.bodySmall),
                            ],
                          ),
                        ),
                      ),
                    ),
              ],
            ),
    );
  }
}
