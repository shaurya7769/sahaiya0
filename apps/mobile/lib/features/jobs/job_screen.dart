import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/realtime.dart';
import '../../core/widgets.dart';
import '../../main.dart' show apiUrl;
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
        baseUrl: apiUrl,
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

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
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
          return ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              ListTile(
                title: Text(job.title ?? 'Job', style: t.titleLarge),
                subtitle: Text(isCustomer ? 'with ${job.providerName}' : 'for ${job.customerName}'),
                trailing: StatusChip(job.status),
              ),
              if (job.amountMinor != null)
                ListTile(leading: const Icon(Icons.request_quote_outlined), title: Text(money(job.amountMinor!)), subtitle: Text(job.scope ?? '')),
              ListTile(
                leading: const Icon(Icons.forum_outlined),
                title: const Text('Request and conversation'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => RequestScreen(requestId: job.requestId, live: widget.live),
                  ),
                ),
              ),
              if (job.availableActions.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final a in job.availableActions)
                        (a == 'cancel' || a == 'openDispute' ? OutlinedButton.new : FilledButton.new)(
                          key: Key('action-$a'),
                          onPressed: () => _act(job, a),
                          child: Text(actionLabel(a)),
                        ),
                    ],
                  ),
                ),
              if (isCustomer && job.status == 'COMPLETED' && !job.hasReview) _ReviewCard(jobId: job.id, onDone: reload),
              if (isCustomer) _ConsentCard(jobId: job.id, consents: consents, onChanged: reload),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Text('Timeline', style: t.titleMedium),
              ),
              for (final e in job.events.reversed)
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.circle, size: 10),
                  title: Text('${actionLabel(e.action)} → ${statusLabel(e.toStatus)}'),
                  subtitle: Text('${e.actorRole.toLowerCase()} · ${when(e.createdAt)}${e.note == null ? '' : '\n“${e.note}”'}'),
                ),
            ],
          );
        },
      ),
    );
  }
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
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('How did it go?', style: Theme.of(context).textTheme.titleMedium),
          Row(
            children: [
              for (var i = 1; i <= 5; i++)
                IconButton(key: Key('star-$i'), icon: Icon(i <= _rating ? Icons.star : Icons.star_border), onPressed: () => setState(() => _rating = i)),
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
    return Card(
      child: Column(
        children: [
          const ListTile(title: Text('Privacy for this job'), leading: Icon(Icons.shield_outlined)),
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
