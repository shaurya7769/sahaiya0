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
          ? const EmptyState('No open disputes.', icon: Icons.gavel_outlined)
          : ListView(
              children: [
                for (final j in jobs)
                  Card(
                    child: ListTile(
                      title: Text('${j.customerName} vs ${j.providerName}'),
                      subtitle: Text('${j.amountMinor == null ? '' : money(j.amountMinor!)} · ${j.events.isEmpty ? '' : (j.events.last.note ?? '')}'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: j.id)));
                        reload();
                      },
                    ),
                  ),
              ],
            ),
    );
  }
}
