import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import '../chat/chat_panel.dart';
import '../jobs/job_screen.dart';
import 'quote_sheet.dart';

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
          final byProvider = <String, List<Quote>>{};
          for (final q in quotes) {
            byProvider.putIfAbsent(q.providerId, () => []).add(q);
          }
          final open = r.status == 'OPEN' || r.status == 'QUOTED';
          final t = Theme.of(context).textTheme;
          return ListView(
            children: [
              ListTile(title: Text(r.description), subtitle: Text(r.categoryName ?? ''), trailing: StatusChip(r.status)),
              if (r.exactAddress != null) ListTile(leading: const Icon(Icons.home_outlined), title: Text(r.exactAddress!)),
              if (r.jobId != null)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: FilledButton.icon(
                    icon: const Icon(Icons.work_outline),
                    label: const Text('Open job'),
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: r.jobId!))),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                child: Text(isCustomer ? 'Quotes' : 'Your quotes', style: t.titleMedium),
              ),
              if (quotes.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('No quotes yet.')),
              for (final entry in byProvider.entries)
                Card(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (isCustomer) ListTile(title: Text(entry.value.first.providerName ?? 'Provider', style: t.titleSmall)),
                      for (final q in entry.value.reversed)
                        ListTile(
                          title: Text('${money(q.amountMinor)} · revision ${q.revision}'),
                          subtitle: Text('${q.scope}\nScheduled ${when(q.scheduledFor)} · valid until ${when(q.validUntil)}'),
                          isThreeLine: true,
                          trailing: isCustomer && q.status == 'PROPOSED' && open
                              ? FilledButton(
                                  key: Key('accept-${q.revision}'),
                                  onPressed: () async {
                                    final jobId = await context.guard(() => context.api.acceptQuote(q.id));
                                    if (jobId != null && context.mounted) {
                                      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: jobId)));
                                      setState(() => _reloads++);
                                    }
                                  },
                                  child: const Text('Accept'),
                                )
                              : StatusChip(q.status),
                        ),
                    ],
                  ),
                ),
              if (!isCustomer && open)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: FilledButton.icon(
                    key: const Key('propose'),
                    icon: const Icon(Icons.request_quote_outlined),
                    label: Text(quotes.isEmpty ? 'Send a quote' : 'Send a revised quote'),
                    onPressed: () async {
                      if (await showQuoteSheet(context, r.id)) reload();
                    },
                  ),
                ),
              if (isCustomer && open)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: TextButton(
                    onPressed: () async {
                      await context.guard(() => context.api.withdraw(r.id));
                      reload();
                    },
                    child: const Text('Withdraw request'),
                  ),
                ),
              const Divider(height: 32),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Text('Conversation', style: t.titleMedium),
              ),
              ChatPanel(requestId: r.id, live: widget.live),
            ],
          );
        },
      ),
    );
  }
}
