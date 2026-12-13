import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';

/// Provider proposes a quote revision: scope, price and time are fixed in one record.
Future<bool> showQuoteSheet(BuildContext context, String requestId) async {
  final scope = TextEditingController();
  final amount = TextEditingController();
  var date = DateTime.now().add(const Duration(days: 1));
  final form = GlobalKey<FormState>();
  final ok = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => Padding(
        padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(ctx).viewInsets.bottom + 16),
        child: Form(
          key: form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Send a quote', style: Theme.of(ctx).textTheme.titleLarge),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('quote-scope'),
                controller: scope,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'What is included'),
                validator: (v) => (v ?? '').trim().length < 5 ? 'Describe the scope' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                key: const Key('quote-amount'),
                controller: amount,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Price (₹)'),
                validator: (v) => rupeesToPaise(v ?? '') == null ? 'Enter a price' : null,
              ),
              const SizedBox(height: 12),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.event_outlined),
                title: Text('Scheduled for ${when(date)}'),
                trailing: const Text('Change'),
                onTap: () async {
                  final d = await showDatePicker(
                    context: ctx,
                    firstDate: DateTime.now(),
                    lastDate: DateTime.now().add(const Duration(days: 60)),
                    initialDate: date,
                  );
                  if (d == null || !ctx.mounted) return;
                  final t = await showTimePicker(context: ctx, initialTime: TimeOfDay.fromDateTime(date));
                  setState(() => date = DateTime(d.year, d.month, d.day, t?.hour ?? 10, t?.minute ?? 0));
                },
              ),
              const SizedBox(height: 8),
              FilledButton(
                key: const Key('quote-send'),
                onPressed: () {
                  if (form.currentState!.validate()) Navigator.pop(ctx, true);
                },
                child: const Text('Send quote'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
  if (ok != true || !context.mounted) return false;
  final validUntil = date.isBefore(DateTime.now().add(const Duration(days: 2))) ? date : DateTime.now().add(const Duration(days: 2));
  final res = await context.guard(
    () => context.api
        .proposeQuote(requestId, scope: scope.text.trim(), amountMinor: rupeesToPaise(amount.text)!, scheduledFor: date, validUntil: validUntil)
        .then((_) => true),
  );
  return res ?? false;
}
