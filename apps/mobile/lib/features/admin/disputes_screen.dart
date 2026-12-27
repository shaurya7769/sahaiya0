import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import '../jobs/job_screen.dart';

class DisputesScreen extends StatelessWidget {
  const DisputesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<Job>>(
      load: context.api.disputes,
      builder: (context, jobs, reload) => jobs.isEmpty
          ? const EmptyState(
              icon: Icons.verified_outlined,
              title: 'No open disputes',
              message: 'Disputed jobs appear here, with payouts held until you resolve them.',
            )
          : ListView(
              padding: pagePadding,
              children: [
                for (final j in jobs) ...[
                  Panel(
                    onTap: () async {
                      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: j.id)));
                      reload();
                    },
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const IconTile(Icons.gavel_outlined, color: Color(0xFFC0392B)),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                '${j.customerName ?? 'Customer'} and ${j.providerName ?? 'provider'}',
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                            ),
                            if (j.amountMinor != null) Text(money(j.amountMinor!), style: Theme.of(context).textTheme.titleSmall),
                          ],
                        ),
                        if (j.events.isNotEmpty && j.events.last.note != null) ...[
                          const SizedBox(height: 10),
                          Text('“${j.events.last.note}”', style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontStyle: FontStyle.italic)),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
    );
  }
}
