import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'job_screen.dart';

/// Jobs for the signed-in user, active ones first.
class JobsScreen extends StatelessWidget {
  const JobsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<Job>>(
      load: context.api.myJobs,
      builder: (context, jobs, reload) => JobList(jobs: jobs, reload: reload),
    );
  }
}

class JobList extends StatelessWidget {
  const JobList({super.key, required this.jobs, required this.reload});
  final List<Job> jobs;
  final Future<void> Function() reload;

  @override
  Widget build(BuildContext context) {
    if (jobs.isEmpty) {
      return const EmptyState(icon: Icons.event_available_outlined, title: 'No jobs yet', message: 'When a quote is accepted, the job appears here.');
    }
    final active = jobs.where((j) => j.isActive).toList();
    final past = jobs.where((j) => !j.isActive).toList();
    return ListView(
      padding: pagePadding,
      children: [
        if (active.isNotEmpty) SectionHeader('Active', padding: const EdgeInsets.fromLTRB(0, 8, 0, 12), trailing: Pill('${active.length}')),
        for (final j in active) ...[JobCard(job: j, onReturn: reload), const SizedBox(height: 12)],
        if (past.isNotEmpty) SectionHeader('Past', padding: EdgeInsets.fromLTRB(0, active.isEmpty ? 8 : 16, 0, 12)),
        for (final j in past) ...[JobCard(job: j, onReturn: reload), const SizedBox(height: 12)],
      ],
    );
  }
}

class JobCard extends StatelessWidget {
  const JobCard({super.key, required this.job, required this.onReturn});
  final Job job;
  final Future<void> Function() onReturn;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final (icon, color) = categoryStyle(job.categorySlug ?? job.title);
    // The list endpoint doesn't say which side of the job you are on; the session does.
    final asProvider = job.myRole == 'PROVIDER' || (job.myRole == null && context.app.session!.isProvider);
    final other = asProvider ? job.customerName : job.providerName;
    return Panel(
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: job.id)));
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
                    Expanded(child: Text(job.title ?? 'Job', style: t.titleMedium)),
                    StatusChip(job.status),
                  ],
                ),
                if (job.scope != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    job.scope!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                  ),
                ],
                const SizedBox(height: 10),
                Row(
                  children: [
                    if (job.scheduledFor != null) ...[
                      Icon(Icons.event, size: 16, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(friendlyWhen(job.scheduledFor!), style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant)),
                      ),
                    ] else
                      const Spacer(),
                    if (job.amountMinor != null) Text(money(job.amountMinor!), style: t.titleSmall),
                  ],
                ),
                if (other != null) ...[
                  const SizedBox(height: 4),
                  Text(asProvider ? 'for $other' : 'with $other', style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant)),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
