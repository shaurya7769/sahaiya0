import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';

/// Lets one build work on an emulator, a phone on the laptop's Wi-Fi or a hosted API.
/// Changing it signs the user out, because a token from one server means nothing to another.
Future<void> editServer(BuildContext context) async {
  final app = context.app;
  final field = TextEditingController(text: app.api.baseUrl);
  final url = await showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Server address'),
      content: TextField(
        key: const Key('server-url'),
        controller: field,
        keyboardType: TextInputType.url,
        decoration: const InputDecoration(helperText: 'Emulator: http://10.0.2.2:3000\nPhone on the same Wi-Fi: http://<laptop IP>:3000', helperMaxLines: 3),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
        FilledButton(key: const Key('server-save'), onPressed: () => Navigator.pop(context, field.text), child: const Text('Save')),
      ],
    ),
  );
  field.dispose();
  if (url == null || Uri.tryParse(url.trim())?.hasScheme != true) return;
  await app.setServer(url);
}
