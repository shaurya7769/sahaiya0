import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/realtime.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../requests/request_screen.dart';

/// One job: timeline of recorded events, the actions this user may take now, consent and review.
/// Buttons come from the server's `availableActions`, so the app never offers a move the
/// state machine would reject.
class JobScreen extends StatefulWidget {
  const JobScreen({super.key, required this.jobId, this.live = true});
  final String jobId;
  final bool live;

  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> {
  int _reloads = 0;
  RealtimeRoom? _room;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_room == null && widget.live) {
      _room = RealtimeRoom(
        baseUrl: context.api.baseUrl,
        token: context.app.session!.token,
        room: 'job:${widget.jobId}',
        onEvent: (e, _) {
          if (e == 'job' && mounted) setState(() => _reloads++);
        },
      );
    }
  }

  @override
  void dispose() {
    _room?.dispose();
    super.dispose();
  }

  Future<void> _act(Job job, String action) async {
    String? note;
    int? refund;
    if (action == 'openDispute' || action == 'requestRework') {
      note = await _ask(action == 'openDispute' ? 'What went wrong?' : 'What needs redoing?');
      if (note == null) return;
    } else if (action == 'resolveDispute') {
      final r = await _ask('Refund to customer in ₹ (0 for none)', numeric: true);
      if (r == null) return;
      refund = rupeesToPaise(r);
      if (refund == null) return;
    } else if (!await _confirm('${actionLabel(action)}?')) {
      return;
    }
    if (!mounted) return;
    await context.guard(() => context.api.transition(job.id, action, job.version, note: note, refundMinor: (refund ?? 0) > 0 ? refund : null));
    if (mounted) setState(() => _reloads++);
  }

  Future<bool> _confirm(String q) async =>
      await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(q),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Back')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Yes')),
          ],
        ),
      ) ??
      false;

  Future<String?> _ask(String label, {bool numeric = false}) {
    final c = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(label),
        content: TextField(key: const Key('dialog-input'), controller: c, autofocus: true, keyboardType: numeric ? TextInputType.number : TextInputType.text),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d), child: const Text('Back')),
          FilledButton(key: const Key('dialog-ok'), onPressed: () => Navigator.pop(d, c.text.trim().isEmpty ? null : c.text.trim()), child: const Text('OK')),
        ],
      ),
    );
  }

  static String _hint(Job job) {
    final customer = job.myRole == 'CUSTOMER';
    final admin = job.myRole == 'ADMIN';
    return switch (job.status) {
      'SCHEDULED' => customer ? 'Booked. The provider starts on the scheduled day.' : 'Start the job when you arrive.',
      'IN_PROGRESS' => customer ? 'Work is under way.' : 'Mark the work done when you finish.',
      'COMPLETION_SUBMITTED' =>
        customer ? 'The provider says the work is done. Check it, then confirm or ask for rework.' : 'Waiting for the customer to confirm.',
      'COMPLETED' => customer ? 'All done. Thank you for using SAHAIYA.' : 'Completed and confirmed by the customer.',
      'DISPUTED' =>
        admin ? 'Read the timeline and the conversation, then resolve.' : 'Support is reviewing this job. Payouts are on hold until it is resolved.',
      'RESOLVED' => 'Support has resolved this job.',
      'CANCELLED' => 'This job was cancelled.',
      _ => '',
    };
  }

  static (int, bool) _progress(String status) => switch (status) {
    'SCHEDULED' => (0, false),
    'IN_PROGRESS' => (1, false),
    'COMPLETION_SUBMITTED' => (2, false),
    'COMPLETED' || 'RESOLVED' => (3, false),
    'DISPUTED' => (2, true),
    'CANCELLED' => (0, true),
    _ => (0, false),
  };

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Job')),
      body: Loader<(Job, List<Consent>)>(
        key: ValueKey(_reloads),
        load: () async {
          final api = context.api;
          final j = await api.job(widget.jobId);
          final c = await api.consents(widget.jobId);
          return (j, c);
        },
        builder: (context, data, reload) {
          final (job, consents) = data;
          final isCustomer = job.myRole == 'CUSTOMER';
          final (step, failed) = _progress(job.status);
          const secondary = {'cancel', 'openDispute', 'requestRework'};
          final primary = job.availableActions.where((a) => !secondary.contains(a)).toList();
          final others = job.availableActions.where(secondary.contains).toList();
          final other = isCustomer ? job.providerName : job.customerName;
          return ListView(
            padding: pagePadding,
            children: [
              HeroPanel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(14)),
                          child: Icon(categoryStyle(job.categorySlug ?? job.title).$1),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(job.title ?? 'Job', style: t.titleLarge?.copyWith(color: Colors.white)),
                              if (other != null) Text(isCustomer ? 'with $other' : 'for $other', style: t.bodyMedium?.copyWith(color: Colors.white70)),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(99)),
                          child: Text(statusLabel(job.status), style: t.labelMedium?.copyWith(color: Colors.white)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        if (job.amountMinor != null)
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Agreed price', style: t.labelSmall?.copyWith(color: Colors.white70)),
                                Text(money(job.amountMinor!), style: t.headlineMedium?.copyWith(color: Colors.white)),
                              ],
                            ),
                          ),
                        if (job.scheduledFor != null)
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text('Scheduled', style: t.labelSmall?.copyWith(color: Colors.white70)),
                              Text(friendlyWhen(job.scheduledFor!), style: t.titleSmall?.copyWith(color: Brand.marigold)),
                            ],
                          ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Panel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    StepTracker(steps: const ['Booked', 'Started', 'Done', 'Confirmed'], current: step, failed: failed),
                    const SizedBox(height: 16),
                    Text(_hint(job), style: t.bodyMedium),
                    for (final a in primary) ...[
                      const SizedBox(height: 12),
                      FilledButton(key: Key('action-$a'), onPressed: () => _act(job, a), child: Text(actionLabel(a))),
                    ],
                    if (others.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Wrap(
                        alignment: WrapAlignment.center,
                        spacing: 8,
                        children: [
                          for (final a in others)
                            TextButton(
                              key: Key('action-$a'),
                              style: TextButton.styleFrom(foregroundColor: a == 'requestRework' ? scheme.primary : scheme.error),
                              onPressed: () => _act(job, a),
                              child: Text(actionLabel(a)),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              if (isCustomer && job.status == 'COMPLETED' && !job.hasReview) ...[const SizedBox(height: 16), _ReviewCard(jobId: job.id, onDone: reload)],
              const SectionHeader('Details'),
              Panel(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (job.scope != null) InfoRow(icon: Icons.checklist, label: 'What is included', value: job.scope!),
                    if (job.description != null) InfoRow(icon: Icons.notes, label: 'Original request', value: job.description!),
                    const Divider(height: 16),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.forum_outlined),
                      title: const Text('Request and conversation'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => RequestScreen(requestId: job.requestId, live: widget.live),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (isCustomer) ...[const SectionHeader('Privacy for this job'), _ConsentCard(jobId: job.id, consents: consents, onChanged: reload)],
              const SectionHeader('Timeline'),
              Panel(
                child: Column(
                  children: [
                    for (final (i, e) in job.events.reversed.indexed)
                      IntrinsicHeight(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Column(
                              children: [
                                Container(
                                  width: 12,
                                  height: 12,
                                  margin: const EdgeInsets.only(top: 4),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: i == 0 ? scheme.primary : scheme.surfaceContainerLowest,
                                    border: Border.all(color: scheme.primary, width: 2),
                                  ),
                                ),
                                if (i < job.events.length - 1) Expanded(child: Container(width: 2, color: scheme.outlineVariant)),
                              ],
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Padding(
                                padding: const EdgeInsets.only(bottom: 16),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text('${actionLabel(e.action)} → ${statusLabel(e.toStatus)}', style: t.titleSmall),
                                    Text('${_who(e.actorRole)} · ${when(e.createdAt)}', style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant)),
                                    if (e.note != null) ...[
                                      const SizedBox(height: 4),
                                      Text('“${e.note}”', style: t.bodyMedium?.copyWith(fontStyle: FontStyle.italic)),
                                    ],
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  static String _who(String role) => switch (role) {
    'CUSTOMER' => 'Customer',
    'PROVIDER' => 'Provider',
    'ADMIN' => 'Support',
    'SYSTEM' => 'SAHAIYA',
    _ => role.toLowerCase(),
  };
}

class _ReviewCard extends StatefulWidget {
  const _ReviewCard({required this.jobId, required this.onDone});
  final String jobId;
  final Future<void> Function() onDone;

  @override
  State<_ReviewCard> createState() => _ReviewCardState();
}

class _ReviewCardState extends State<_ReviewCard> {
  int _rating = 5;
  final _comment = TextEditingController();

  @override
  Widget build(BuildContext context) => Panel(
    color: Theme.of(context).colorScheme.tertiaryContainer,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('How did it go?', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 4),
        const Text('Your review helps neighbours choose. Only customers with a completed job can review.'),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 1; i <= 5; i++)
              IconButton(
                key: Key('star-$i'),
                iconSize: 36,
                icon: Icon(i <= _rating ? Icons.star_rounded : Icons.star_outline_rounded, color: Brand.marigold),
                onPressed: () => setState(() => _rating = i),
              ),
          ],
        ),
        TextField(
          controller: _comment,
          decoration: const InputDecoration(labelText: 'Comment (optional)'),
        ),
        const SizedBox(height: 8),
        FilledButton(
          key: const Key('submit-review'),
          onPressed: () async {
            await context.guard(() => context.api.review(widget.jobId, _rating, _comment.text.trim()));
            await widget.onDone();
          },
          child: const Text('Submit review'),
        ),
      ],
    ),
  );
}

class _ConsentCard extends StatelessWidget {
  const _ConsentCard({required this.jobId, required this.consents, required this.onChanged});
  final String jobId;
  final List<Consent> consents;
  final Future<void> Function() onChanged;

  static const _labels = {
    'LOCATION_SHARING': ('Share my address with the provider', 'Granted when you accepted the quote'),
    'PROOF_MEDIA': ('Allow before/after photos as proof', 'Kept 90 days, visible only to you, the provider and support'),
  };

  @override
  Widget build(BuildContext context) {
    return Panel(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Column(
        children: [
          for (final purpose in _labels.keys)
            Builder(
              builder: (context) {
                final active = consents.where((c) => c.purpose == purpose && !c.revoked).firstOrNull;
                return SwitchListTile(
                  key: Key('consent-$purpose'),
                  title: Text(_labels[purpose]!.$1),
                  subtitle: Text(_labels[purpose]!.$2),
                  value: active != null,
                  onChanged: (on) async {
                    if (on) {
                      if (purpose == 'LOCATION_SHARING') {
                        context.toast('Location sharing can only be re-enabled by support');
                        return;
                      }
                      await context.guard(() => context.api.grantConsent(jobId, purpose));
                    } else {
                      await context.guard(() => context.api.revokeConsent(active!.id));
                    }
                    await onChanged();
                  },
                );
              },
            ),
        ],
      ),
    );
  }
}
