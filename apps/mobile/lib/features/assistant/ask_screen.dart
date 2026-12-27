import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';

/// Ask about your own jobs, quotes, messages and earnings. Every answer lists the records it used;
/// the helper never takes actions.
class AskScreen extends StatefulWidget {
  const AskScreen({super.key});

  @override
  State<AskScreen> createState() => _AskScreenState();
}

class _AskScreenState extends State<AskScreen> {
  final _question = TextEditingController();
  final _turns = <(String, AssistantAnswer)>[];
  bool _busy = false;

  List<String> _suggestions(BuildContext context) => context.app.session!.isProvider
      ? const ['How much have I earned?', 'What is my rating?', 'What should I do next?', 'What is the platform fee?']
      : const ['What is the status of my job?', 'When is my job scheduled?', 'What should I do next?', 'Who can see my exact address?'];

  Future<void> _ask(String q) async {
    if (q.trim().length < 3 || _busy) return;
    setState(() => _busy = true);
    await context.guard(() async {
      final a = await context.api.ask(q.trim());
      setState(() => _turns.insert(0, (q.trim(), a)));
      _question.clear();
    });
    if (mounted) setState(() => _busy = false);
  }

  @override
  void dispose() {
    _question.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    return Column(
      children: [
        Expanded(
          child: _turns.isEmpty
              ? ListView(
                  padding: pagePadding,
                  children: [
                    Panel(
                      color: scheme.primary.withValues(alpha: 0.06),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const IconTile(Icons.forum_outlined),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Text(
                              'Ask about your jobs, quotes, messages, earnings or SAHAIYA\'s rules. Answers come only from your own records and show '
                              'the records they used. The helper cannot take actions or share other people\'s details.',
                              style: t.bodyMedium,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SectionHeader('Try asking'),
                    for (final q in _suggestions(context))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Panel(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                          onTap: () => _ask(q),
                          child: Row(
                            children: [
                              Expanded(child: Text(q, style: t.bodyLarge)),
                              Icon(Icons.north_east, size: 18, color: scheme.primary),
                            ],
                          ),
                        ),
                      ),
                  ],
                )
              : ListView.separated(
                  reverse: true,
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                  itemCount: _turns.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 16),
                  itemBuilder: (context, i) => _Turn(question: _turns[i].$1, answer: _turns[i].$2),
                ),
        ),
        if (_turns.isNotEmpty)
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                for (final s in _suggestions(context))
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ActionChip(label: Text(s), onPressed: () => _ask(s)),
                  ),
              ],
            ),
          ),
        Container(
          decoration: BoxDecoration(
            color: scheme.surfaceContainerLowest,
            border: Border(top: BorderSide(color: scheme.outlineVariant)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 10, 10, 10),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  key: const Key('ask-field'),
                  controller: _question,
                  textInputAction: TextInputAction.send,
                  onSubmitted: _ask,
                  decoration: InputDecoration(
                    hintText: 'Ask a question',
                    isDense: true,
                    fillColor: scheme.surfaceContainerLow,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: BorderSide.none),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: BorderSide.none),
                  ),
                ),
              ),
              const SizedBox(width: 6),
              _busy
                  ? const Padding(
                      padding: EdgeInsets.all(12),
                      child: SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2)),
                    )
                  : IconButton.filled(key: const Key('ask-send'), tooltip: 'Ask', icon: const Icon(Icons.send_rounded), onPressed: () => _ask(_question.text)),
            ],
          ),
        ),
      ],
    );
  }
}

/// The assistant as its own page, for providers and support (customers have it as a tab).
class AskPage extends StatelessWidget {
  const AskPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Ask SAHAIYA')),
    body: const SafeArea(top: false, child: AskScreen()),
  );
}

class _Turn extends StatelessWidget {
  const _Turn({required this.question, required this.answer});
  final String question;
  final AssistantAnswer answer;

  static const _icons = {
    'job': Icons.work_outline,
    'jobEvent': Icons.timeline,
    'quote': Icons.request_quote_outlined,
    'message': Icons.chat_bubble_outline,
    'review': Icons.star_outline,
    'ledger': Icons.account_balance_wallet_outlined,
    'request': Icons.receipt_long_outlined,
    'metric': Icons.insights_outlined,
    'policy': Icons.policy_outlined,
  };

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: Alignment.centerRight,
          child: Container(
            constraints: const BoxConstraints(maxWidth: 300),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: scheme.primary,
              borderRadius: const BorderRadius.only(
                topLeft: Radius.circular(18),
                topRight: Radius.circular(18),
                bottomLeft: Radius.circular(18),
                bottomRight: Radius.circular(4),
              ),
            ),
            child: Text(question, style: t.bodyMedium?.copyWith(color: scheme.onPrimary)),
          ),
        ),
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerLeft,
          child: Container(
            constraints: const BoxConstraints(maxWidth: 340),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: scheme.surfaceContainerLowest,
              border: Border.all(color: scheme.outlineVariant),
              borderRadius: const BorderRadius.only(
                topLeft: Radius.circular(18),
                topRight: Radius.circular(18),
                bottomLeft: Radius.circular(4),
                bottomRight: Radius.circular(18),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (answer.refused)
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: Icon(Icons.block, size: 18, color: scheme.error),
                      ),
                    Expanded(child: Text(answer.answer, style: t.bodyMedium)),
                  ],
                ),
                if (answer.citations.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text('From your records', style: t.labelSmall?.copyWith(color: scheme.onSurfaceVariant)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final c in answer.citations)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(color: scheme.surfaceContainer, borderRadius: BorderRadius.circular(8)),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(_icons[c.kind] ?? Icons.link, size: 14, color: scheme.onSurfaceVariant),
                              const SizedBox(width: 4),
                              Flexible(child: Text(c.label, style: t.labelSmall)),
                            ],
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
