import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import 'request_screen.dart';

/// Booking step one: describe the job. With a listing it goes to that provider only; without one
/// every provider of the category covering the area can quote.
class NewRequestScreen extends StatefulWidget {
  const NewRequestScreen({super.key, required this.category, required this.locality, this.listingId, this.listingTitle, this.providerName, this.priceMinor});
  final Category category;
  final Locality locality;
  final String? listingId, listingTitle, providerName;
  final int? priceMinor;

  @override
  State<NewRequestScreen> createState() => _NewRequestScreenState();
}

class _NewRequestScreenState extends State<NewRequestScreen> {
  final _form = GlobalKey<FormState>();
  final _description = TextEditingController();
  final _address = TextEditingController();
  bool _busy = false;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final r = await context.guard(
      () => context.api.createRequest(
        categorySlug: widget.category.slug,
        listingId: widget.listingId,
        description: _description.text.trim(),
        lat: widget.locality.lat,
        lng: widget.locality.lng,
        exactAddress: _address.text.trim(),
      ),
    );
    if (!mounted) return;
    setState(() => _busy = false);
    if (r != null) {
      context.toast(widget.listingId == null ? 'Request sent to providers nearby' : 'Request sent to ${widget.providerName ?? 'the provider'}');
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => RequestScreen(requestId: r.id)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final direct = widget.listingId != null;
    final (icon, color) = categoryStyle(widget.category.slug);
    return Scaffold(
      appBar: AppBar(title: Text(direct ? 'Book' : 'Get quotes')),
      body: Form(
        key: _form,
        child: ListView(
          padding: pagePadding,
          children: [
            Panel(
              child: Row(
                children: [
                  IconTile(icon, color: color),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(widget.listingTitle ?? widget.category.name, style: t.titleMedium),
                        Text(
                          direct ? 'with ${widget.providerName ?? 'this provider'}' : 'Every provider covering ${widget.locality.name}',
                          style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  if (widget.priceMinor != null)
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text('from', style: t.labelSmall?.copyWith(color: scheme.onSurfaceVariant)),
                        Text(money(widget.priceMinor!), style: t.titleMedium),
                      ],
                    ),
                ],
              ),
            ),
            const SectionHeader('Tell them about the job'),
            TextFormField(
              key: const Key('description'),
              controller: _description,
              maxLines: 4,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'What do you need?',
                hintText: 'e.g. Deep clean of a 2BHK before guests arrive on Saturday',
                alignLabelWithHint: true,
              ),
              validator: (v) => (v ?? '').trim().length < 10 ? 'Describe the work in at least 10 characters' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('address'),
              controller: _address,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(
                labelText: 'Exact address',
                prefixIcon: const Icon(Icons.home_outlined),
                hintText: 'Flat, street, ${widget.locality.name}',
              ),
              validator: (v) => (v ?? '').trim().length < 5 ? 'Enter your address' : null,
            ),
            const SizedBox(height: 16),
            Panel(
              color: scheme.primary.withValues(alpha: 0.06),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.lock_outline, size: 20, color: scheme.primary),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Your address stays hidden. ${direct ? 'The provider sees' : 'Providers see'} only ${widget.locality.name.split(' (').first} until you accept a quote.',
                      style: t.bodySmall,
                    ),
                  ),
                ],
              ),
            ),
            const SectionHeader('What happens next'),
            for (final (i, text) in [
              (1, direct ? 'The provider sends a quote with the exact price and time.' : 'Nearby providers send quotes with exact prices and times.'),
              (2, 'You chat, compare, and accept the one you want.'),
              (3, 'The job is booked at the quoted price and time.'),
            ])
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    CircleAvatar(
                      radius: 12,
                      backgroundColor: scheme.primary,
                      child: Text('$i', style: t.labelSmall?.copyWith(color: scheme.onPrimary)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(child: Text(text, style: t.bodyMedium)),
                  ],
                ),
              ),
          ],
        ),
      ),
      bottomNavigationBar: BottomAction(
        child: FilledButton(
          key: const Key('send-request'),
          onPressed: _busy ? null : _submit,
          child: _busy ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Send request'),
        ),
      ),
    );
  }
}
