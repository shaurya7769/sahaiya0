import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../chat/chat_panel.dart';
import '../jobs/job_screen.dart';
import 'quote_sheet.dart';

/// One request: its progress, the quotes on it (every revision kept), and the conversation.
class RequestScreen extends StatefulWidget {
  const RequestScreen({super.key, required this.requestId, this.live = true});
  final String requestId;
  final bool live;

  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> {
  int _reloads = 0;

  Future<(ServiceRequest, List<Quote>)> _load() async {
    final api = context.api;
    final r = await api.request(widget.requestId);
    final q = await api.quotes(widget.requestId).catchError((_) => <Quote>[]);
    return (r, q);
  }

  Future<void> _accept(Quote q) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Accept ${money(q.amountMinor)}?'),
        content: Text(
          '${q.providerName ?? 'The provider'} will be booked for ${friendlyWhen(q.scheduledFor)}. Your address is shared with them, and other quotes are declined.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Back')),
          FilledButton(key: const Key('confirm-accept'), onPressed: () => Navigator.pop(c, true), child: const Text('Accept and book')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final jobId = await context.guard(() => context.api.acceptQuote(q.id));
    if (jobId != null && mounted) {
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: jobId)));
      setState(() => _reloads++);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isCustomer = context.app.session!.isCustomer;
    return Scaffold(
      appBar: AppBar(title: const Text('Request')),
      body: Loader<(ServiceRequest, List<Quote>)>(
        key: ValueKey(_reloads),
        load: _load,
        builder: (context, data, reload) {
          final (r, quotes) = data;
          final t = Theme.of(context).textTheme;
          final scheme = Theme.of(context).colorScheme;
          final byProvider = <String, List<Quote>>{};
          for (final q in quotes) {
            byProvider.putIfAbsent(q.providerId, () => []).add(q);
          }
          final open = r.status == 'OPEN' || r.status == 'QUOTED';
          final failed = r.status == 'WITHDRAWN' || r.status == 'EXPIRED';
          final step = switch (r.status) {
            'OPEN' => 0,
            'QUOTED' => 1,
            'ACCEPTED' => 2,
            _ => quotes.isEmpty ? 0 : 1,
          };
          final (icon, color) = categoryStyle(r.categorySlug ?? r.categoryName);
          return ListView(
            padding: pagePadding,
            children: [
              Panel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        IconTile(icon, color: color),
                        const SizedBox(width: 12),
                        Expanded(child: Text(r.categoryName ?? 'Request', style: t.titleMedium)),
                        StatusChip(r.status),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(r.description, style: t.bodyLarge),
                    const SizedBox(height: 4),
                    Text('Posted ${friendlyWhen(r.createdAt)}', style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant)),
                    if (r.exactAddress != null) InfoRow(icon: Icons.home_outlined, label: 'Address', value: r.exactAddress!),
                    const SizedBox(height: 16),
                    StepTracker(steps: const ['Requested', 'Quotes in', 'Booked'], current: step, failed: failed),
                  ],
                ),
              ),
              if (r.jobId != null) ...[
                const SizedBox(height: 12),
                FilledButton.icon(
                  icon: const Icon(Icons.event_available),
                  label: const Text('Open booked job'),
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: r.jobId!))),
                ),
              ],
              SectionHeader(
                isCustomer ? 'Quotes' : 'Your quotes',
                trailing: quotes.isEmpty ? null : Pill(isCustomer ? '${byProvider.length} ${byProvider.length == 1 ? 'provider' : 'providers'}' : '${quotes.length} sent', tone: Tone.neutral),
              ),
              if (quotes.isEmpty)
                Panel(
                  child: Row(
                    children: [
                      IconTile(Icons.hourglass_top, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          isCustomer ? 'No quotes yet. Providers nearby have been told. You will see quotes here as they arrive.' : 'You have not quoted yet.',
                          style: t.bodyMedium,
                        ),
                      ),
                    ],
                  ),
                ),
              for (final entry in byProvider.entries) ...[
                Panel(
                  padding: EdgeInsets.zero,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (isCustomer)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
                          child: Row(
                            children: [
                              Avatar(entry.value.first.providerName ?? 'Provider', size: 36),
                              const SizedBox(width: 10),
                              Text(entry.value.first.providerName ?? 'Provider', style: t.titleSmall),
                            ],
                          ),
                        ),
                      for (final (i, q) in entry.value.reversed.indexed) ...[
                        if (i > 0) const Divider(indent: 16, endIndent: 16),
                        _QuoteTile(
                          quote: q,
                          live: q.status == 'PROPOSED',
                          action: isCustomer && q.status == 'PROPOSED' && open
                              ? FilledButton(
                                  key: Key('accept-${q.revision}'),
                                  style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12)),
                                  onPressed: () => _accept(q),
                                  child: const Text('Accept'),
                                )
                              : StatusChip(q.status),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (!isCustomer && open) ...[
                const SizedBox(height: 4),
                FilledButton.icon(
                  key: const Key('propose'),
                  icon: const Icon(Icons.request_quote_outlined),
                  label: Text(quotes.isEmpty ? 'Send a quote' : 'Send a revised quote'),
                  onPressed: () async {
                    if (await showQuoteSheet(context, r.id)) reload();
                  },
                ),
              ],
              if (isCustomer && open)
                TextButton(
                  style: TextButton.styleFrom(foregroundColor: scheme.error),
                  onPressed: () async {
                    await context.guard(() => context.api.withdraw(r.id));
                    reload();
                  },
                  child: const Text('Withdraw request'),
                ),
              const SectionHeader('Conversation'),
              Panel(
                padding: const EdgeInsets.only(top: 8),
                child: ChatPanel(requestId: r.id, live: widget.live),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _QuoteTile extends StatelessWidget {
  const _QuoteTile({required this.quote, required this.live, required this.action});
  final Quote quote;
  final bool live;
  final Widget action;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final q = quote;
    final muted = !live && q.status != 'ACCEPTED';
    return Opacity(
      opacity: muted ? 0.6 : 1,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(money(q.amountMinor), style: t.headlineSmall?.copyWith(decoration: q.status == 'SUPERSEDED' ? TextDecoration.lineThrough : null)),
                      Text('revision ${q.revision}', style: t.labelSmall?.copyWith(color: scheme.onSurfaceVariant)),
                    ],
                  ),
                ),
                action,
              ],
            ),
            const SizedBox(height: 8),
            Text(q.scope, style: t.bodyMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 14,
              runSpacing: 4,
              children: [
                _Meta(Icons.event, friendlyWhen(q.scheduledFor)),
                if (live) _Meta(Icons.timer_outlined, 'Valid until ${friendlyWhen(q.validUntil)}', color: Brand.warning),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta(this.icon, this.text, {this.color});
  final IconData icon;
  final String text;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: c),
        const SizedBox(width: 4),
        Text(text, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c)),
      ],
    );
  }
}
