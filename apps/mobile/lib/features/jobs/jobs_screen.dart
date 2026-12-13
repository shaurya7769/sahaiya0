import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'job_screen.dart';

class JobsScreen extends StatelessWidget {
  const JobsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<Job>>(
      load: context.api.myJobs,
      builder: (context, jobs, reload) => jobs.isEmpty
          ? const EmptyState('No jobs yet.', icon: Icons.work_outline)
          : ListView(
              children: [
                for (final j in jobs)
                  Card(
                    child: ListTile(
                      title: Text(j.title ?? 'Job'),
                      subtitle: Text('${j.scope ?? ''}\n${j.amountMinor == null ? '' : money(j.amountMinor!)}', maxLines: 2),
                      isThreeLine: true,
                      trailing: StatusChip(j.status),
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
