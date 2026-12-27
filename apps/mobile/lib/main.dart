import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:material_ui/material_ui.dart';

import 'core/api_client.dart';
import 'core/app_state.dart';
import 'core/theme.dart';
import 'features/auth/login_screen.dart';
import 'features/home/home_shell.dart';

const _apiUrlDefine = String.fromEnvironment('API_URL');

/// API base URL. Override at build time: flutter run --dart-define=API_URL=http://10.0.2.2:3000
/// (10.0.2.2 is the host machine as seen from the Android emulator.) Without it, the web build
/// talks to port 3000 on whatever machine served the page, so one PC can serve both the web app
/// and the API to every device on its network.
String get apiUrl {
  if (_apiUrlDefine.isNotEmpty) return _apiUrlDefine;
  if (kIsWeb && Uri.base.host.isNotEmpty) return '${Uri.base.scheme}://${Uri.base.host}:3000';
  return 'http://127.0.0.1:3000';
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final state = AppState(ApiClient(baseUrl: apiUrl));
  await state.restore();
  runApp(SahaiyaApp(state: state));
}

class SahaiyaApp extends StatelessWidget {
  const SahaiyaApp({super.key, required this.state});
  final AppState state;

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: state,
      child: MaterialApp(
        title: 'SAHAIYA',
        debugShowCheckedModeBanner: false,
        theme: sahaiyaTheme(),
        darkTheme: sahaiyaTheme(brightness: Brightness.dark),
        home: ListenableBuilder(listenable: state, builder: (context, _) => state.session == null ? const LoginScreen() : const HomeShell()),
      ),
    );
  }
}
