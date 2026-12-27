import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/theme.dart';
import '../account/server_dialog.dart';

/// Shows one-tap demo accounts on the sign-in screen. Turn off for a public build with
/// --dart-define=DEMO=false.
const demoMode = bool.fromEnvironment('DEMO', defaultValue: true);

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
  bool _showPassword = false;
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

  void _demo(String who) {
    setState(() {
      _register = false;
      _email.text = '$who@example.org';
      _password.text = 'sahaiya-demo-1';
    });
    _submit();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: const BoxDecoration(
                gradient: Brand.hero,
                borderRadius: BorderRadius.vertical(bottom: Radius.circular(32)),
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(24, 8, 8, 36),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Align(
                        alignment: Alignment.centerRight,
                        child: IconButton(
                          key: const Key('server'),
                          tooltip: 'Server address',
                          color: Colors.white70,
                          icon: const Icon(Icons.settings_outlined),
                          onPressed: () async {
                            await editServer(context);
                            if (mounted) setState(() {});
                          },
                        ),
                      ),
                      Container(
                        width: 56,
                        height: 56,
                        decoration: BoxDecoration(color: Brand.marigold, borderRadius: BorderRadius.circular(18)),
                        child: const Icon(Icons.handshake_outlined, color: Brand.ink, size: 30),
                      ),
                      const SizedBox(height: 20),
                      Text('SAHAIYA', style: t.displaySmall?.copyWith(color: Colors.white, letterSpacing: 1)),
                      const SizedBox(height: 8),
                      Text(
                        'Trusted help at home, from people near you.\nClear prices, agreed before work starts.',
                        style: t.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: 0.85), height: 1.4),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
                  child: Form(
                    key: _form,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        SegmentedButton<bool>(
                          showSelectedIcon: false,
                          segments: const [
                            ButtonSegment(value: false, label: Text('Sign in')),
                            ButtonSegment(value: true, label: Text('Create account')),
                          ],
                          selected: {_register},
                          onSelectionChanged: (s) => setState(() => _register = s.first),
                        ),
                        const SizedBox(height: 20),
                        if (_register) ...[
                          Text('I want to', style: t.labelLarge),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: _RoleCard(
                                  icon: Icons.home_outlined,
                                  label: 'Book services',
                                  selected: _role == 'CUSTOMER',
                                  onTap: () => setState(() => _role = 'CUSTOMER'),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: _RoleCard(
                                  icon: Icons.handyman_outlined,
                                  label: 'Offer my services',
                                  selected: _role == 'PROVIDER',
                                  onTap: () => setState(() => _role = 'PROVIDER'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          TextFormField(
                            key: const Key('name'),
                            controller: _name,
                            textCapitalization: TextCapitalization.words,
                            decoration: const InputDecoration(labelText: 'Your name', prefixIcon: Icon(Icons.person_outline)),
                            validator: (v) => (v ?? '').trim().isEmpty ? 'Enter your name' : null,
                          ),
                          const SizedBox(height: 12),
                        ],
                        TextFormField(
                          key: const Key('email'),
                          controller: _email,
                          keyboardType: TextInputType.emailAddress,
                          autofillHints: const [AutofillHints.email],
                          decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                          validator: (v) => (v ?? '').contains('@') ? null : 'Enter a valid email',
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          key: const Key('password'),
                          controller: _password,
                          obscureText: !_showPassword,
                          autofillHints: const [AutofillHints.password],
                          decoration: InputDecoration(
                            labelText: 'Password',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              tooltip: _showPassword ? 'Hide password' : 'Show password',
                              icon: Icon(_showPassword ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                              onPressed: () => setState(() => _showPassword = !_showPassword),
                            ),
                            helperText: _register ? 'At least 10 characters with a letter and a digit' : null,
                          ),
                          validator: (v) {
                            if ((v ?? '').isEmpty) return 'Enter your password';
                            if (_register && !RegExp(r'^(?=.*[A-Za-z])(?=.*\d).{10,}$').hasMatch(v!)) return 'At least 10 characters with a letter and a digit';
                            return null;
                          },
                          onFieldSubmitted: (_) => _submit(),
                        ),
                        const SizedBox(height: 24),
                        FilledButton(
                          key: const Key('submit'),
                          onPressed: _busy ? null : _submit,
                          child: _busy
                              ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                              : Text(_register ? 'Create account' : 'Sign in'),
                        ),
                        if (demoMode && !_register) ...[
                          const SizedBox(height: 28),
                          Row(
                            children: [
                              const Expanded(child: Divider()),
                              Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 12),
                                child: Text('or try a demo account', style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant)),
                              ),
                              const Expanded(child: Divider()),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            alignment: WrapAlignment.center,
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final (who, label, icon) in const [
                                ('customer', 'Customer', Icons.home_outlined),
                                ('provider', 'Provider', Icons.handyman_outlined),
                                ('admin', 'Support', Icons.support_agent),
                              ])
                                ActionChip(key: Key('demo-$who'), avatar: Icon(icon, size: 18), label: Text(label), onPressed: _busy ? null : () => _demo(who)),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RoleCard extends StatelessWidget {
  const _RoleCard({required this.icon, required this.label, required this.selected, required this.onTap});
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      color: selected ? scheme.primary.withValues(alpha: 0.08) : scheme.surfaceContainerLowest,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 2 : 1),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              Icon(icon, color: selected ? scheme.primary : scheme.onSurfaceVariant),
              const SizedBox(height: 8),
              Text(label, textAlign: TextAlign.center, style: Theme.of(context).textTheme.labelLarge),
            ],
          ),
        ),
      ),
    );
  }
}
