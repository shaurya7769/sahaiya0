import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';
import 'models.dart';

/// Holds the API client and the signed-in session. Screens read it through [AppScope].
class AppState extends ChangeNotifier {
  AppState(this.api);

  final ApiClient api;
  Session? session;
  static const _key = 'sahaiya.session';

  Future<void> restore() async {
    final raw = (await SharedPreferences.getInstance()).getString(_key);
    if (raw != null) _set(Session.fromJson(jsonDecode(raw) as Json));
  }

  Future<void> signIn(Session s) async {
    _set(s);
    await (await SharedPreferences.getInstance()).setString(_key, jsonEncode(s.toJson()));
  }

  Future<void> signOut() async {
    session = null;
    api.token = null;
    notifyListeners();
    await (await SharedPreferences.getInstance()).remove(_key);
  }

  void _set(Session s) {
    session = s;
    api.token = s.token;
    notifyListeners();
  }
}

class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
}

extension AppContext on BuildContext {
  AppState get app => AppScope.of(this);
  ApiClient get api => AppScope.of(this).api;

  void toast(Object message) => ScaffoldMessenger.of(this).showSnackBar(SnackBar(content: Text('$message')));

  /// Runs an API call, shows its error as a snackbar and returns null on failure.
  Future<T?> guard<T>(Future<T> Function() f) async {
    try {
      return await f();
    } on ApiException catch (e) {
      if (mounted) toast(e.message);
    } catch (e) {
      if (mounted) toast('Could not reach the server');
    }
    return null;
  }
}
