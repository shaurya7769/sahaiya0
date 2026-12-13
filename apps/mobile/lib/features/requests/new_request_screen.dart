import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import 'request_screen.dart';

class NewRequestScreen extends StatefulWidget {
  const NewRequestScreen({super.key, required this.category, required this.locality, this.listingId, this.listingTitle});
  final Category category;
  final Locality locality;
  final String? listingId, listingTitle;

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
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => RequestScreen(requestId: r.id)));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.listingTitle ?? 'Request ${widget.category.name.toLowerCase()}')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              widget.listingId == null
                  ? 'Every ${widget.category.name.toLowerCase()} provider covering ${widget.locality.name} can send you a quote.'
                  : 'Only this provider will see your request.',
            ),
            const SizedBox(height: 16),
            TextFormField(
              key: const Key('description'),
              controller: _description,
              maxLines: 4,
              decoration: const InputDecoration(labelText: 'What do you need?', hintText: 'e.g. Deep clean of a 2BHK before guests arrive'),
              validator: (v) => (v ?? '').trim().length < 10 ? 'Describe the work in at least 10 characters' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('address'),
              controller: _address,
              decoration: const InputDecoration(
                labelText: 'Exact address',
                helperText: 'Shared only with the provider you choose, once the job is scheduled',
                helperMaxLines: 2,
              ),
              validator: (v) => (v ?? '').trim().length < 5 ? 'Enter your address' : null,
            ),
            const SizedBox(height: 24),
            FilledButton(key: const Key('send-request'), onPressed: _busy ? null : _submit, child: const Text('Send request')),
          ],
        ),
      ),
    );
  }
}
