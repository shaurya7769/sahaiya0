import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  bool _register = false;
  String _role = 'CUSTOMER';
  bool _busy = false;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final api = context.api;
    final session = await context.guard(
      () => _register ? api.register(_email.text.trim(), _password.text, _name.text.trim(), _role) : api.login(_email.text.trim(), _password.text),
    );
    if (!mounted) return;
    setState(() => _busy = false);
    if (session != null) await context.app.signIn(session);
  }

  Future<void> _editServer() async {
    final app = context.app;
    final field = TextEditingController(text: app.api.baseUrl);
    final url = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('API server'),
        content: TextField(
          key: const Key('server-url'),
          controller: field,
          keyboardType: TextInputType.url,
          decoration: const InputDecoration(
            helperText: 'Emulator: http://10.0.2.2:3000\nPhone on the same Wi-Fi: http://<laptop IP>:3000',
            helperMaxLines: 3,
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, field.text), child: const Text('Save')),
        ],
      ),
    );
    field.dispose();
    if (url == null || Uri.tryParse(url.trim())?.hasScheme != true) return;
    await app.setServer(url);
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Form(
              key: _form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'SAHAIYA',
                    style: t.displaySmall?.copyWith(fontWeight: FontWeight.w700),
                    textAlign: TextAlign.center,
                  ),
                  Text('Trusted local services, clearly agreed.', style: t.bodyLarge, textAlign: TextAlign.center),
                  const SizedBox(height: 32),
                  SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: false, label: Text('Sign in')),
                      ButtonSegment(value: true, label: Text('Create account')),
                    ],
                    selected: {_register},
                    onSelectionChanged: (s) => setState(() => _register = s.first),
                  ),
                  const SizedBox(height: 16),
                  if (_register) ...[
                    TextFormField(
                      key: const Key('name'),
                      controller: _name,
                      decoration: const InputDecoration(labelText: 'Your name'),
                      validator: (v) => (v ?? '').trim().isEmpty ? 'Enter your name' : null,
                    ),
                    const SizedBox(height: 12),
                  ],
                  TextFormField(
                    key: const Key('email'),
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(labelText: 'Email'),
                    validator: (v) => (v ?? '').contains('@') ? null : 'Enter a valid email',
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const Key('password'),
                    controller: _password,
                    obscureText: true,
                    decoration: InputDecoration(labelText: 'Password', helperText: _register ? 'At least 10 characters with a letter and a digit' : null),
                    validator: (v) {
                      if ((v ?? '').isEmpty) return 'Enter your password';
                      if (_register && !RegExp(r'^(?=.*[A-Za-z])(?=.*\d).{10,}$').hasMatch(v!)) return 'At least 10 characters with a letter and a digit';
                      return null;
                    },
                    onFieldSubmitted: (_) => _submit(),
                  ),
                  if (_register) ...[
                    const SizedBox(height: 16),
                    Text('I want to', style: t.labelLarge),
                    RadioGroup<String>(
                      groupValue: _role,
                      onChanged: (v) => setState(() => _role = v!),
                      child: const Column(
                        children: [
                          RadioListTile(value: 'CUSTOMER', title: Text('Book services')),
                          RadioListTile(value: 'PROVIDER', title: Text('Offer my services')),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    key: const Key('submit'),
                    onPressed: _busy ? null : _submit,
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: _busy
                          ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : Text(_register ? 'Create account' : 'Sign in'),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextButton.icon(
                    key: const Key('server'),
                    onPressed: _editServer,
                    icon: const Icon(Icons.dns_outlined, size: 18),
                    label: Text('Server: ${context.api.baseUrl}', overflow: TextOverflow.ellipsis),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
