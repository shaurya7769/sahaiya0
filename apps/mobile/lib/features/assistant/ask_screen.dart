import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/models.dart';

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
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
          child: TextField(
            key: const Key('ask-field'),
            controller: _question,
            textInputAction: TextInputAction.send,
            onSubmitted: _ask,
            decoration: InputDecoration(
              hintText: 'Ask about your jobs, quotes, messages or the rules',
              border: const OutlineInputBorder(),
              suffixIcon: _busy
                  ? const Padding(padding: EdgeInsets.all(12), child: SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)))
                  : IconButton(key: const Key('ask-send'), tooltip: 'Ask', icon: const Icon(Icons.send), onPressed: () => _ask(_question.text)),
            ),
          ),
        ),
        SizedBox(
          height: 48,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              for (final s in _suggestions(context))
                Padding(padding: const EdgeInsets.only(right: 8), child: ActionChip(label: Text(s), onPressed: () => _ask(s))),
            ],
          ),
        ),
        Expanded(
          child: _turns.isEmpty
              ? const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Text(
                      'Answers come only from your own records and SAHAIYA\'s rules, and show the records they used. '
                      'The helper cannot take actions or share other people\'s details.',
                      textAlign: TextAlign.center,
                    ),
                  ),
                )
              : ListView.separated(
                  padding: const EdgeInsets.all(12),
                  itemCount: _turns.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 12),
                  itemBuilder: (context, i) => _Turn(question: _turns[i].$1, answer: _turns[i].$2),
                ),
        ),
      ],
    );
  }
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
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(question, style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: 6),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (answer.refused) Padding(padding: const EdgeInsets.only(right: 6), child: Icon(Icons.block, size: 18, color: scheme.error)),
                Expanded(child: Text(answer.answer)),
              ],
            ),
            if (answer.citations.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final c in answer.citations)
                    Chip(
                      visualDensity: VisualDensity.compact,
                      avatar: Icon(_icons[c.kind] ?? Icons.link, size: 16),
                      label: Text(c.label, style: Theme.of(context).textTheme.labelSmall),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
