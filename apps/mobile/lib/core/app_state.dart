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

  /// The signed-in user's own record (name, email, provider profile), loaded after sign-in.
  Json? me;
  static const _key = 'sahaiya.session';
  static const _serverKey = 'sahaiya.server';

  Future<void> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final server = prefs.getString(_serverKey);
    if (server != null) api.baseUrl = server;
    final raw = prefs.getString(_key);
    if (raw != null) _set(Session.fromJson(jsonDecode(raw) as Json));
  }

  Future<void> signIn(Session s) async {
    _set(s);
    await (await SharedPreferences.getInstance()).setString(_key, jsonEncode(s.toJson()));
  }

  /// Points the app at another API server, e.g. http://192.168.1.20:3000 for a phone on the
  /// laptop's Wi-Fi. Signs out, because a token from one server means nothing to another.
  Future<void> setServer(String url) async {
    api.baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    await (await SharedPreferences.getInstance()).setString(_serverKey, api.baseUrl);
    await signOut();
  }

  Future<void> signOut() async {
    session = null;
    me = null;
    api.token = null;
    notifyListeners();
    await (await SharedPreferences.getInstance()).remove(_key);
  }

  void _set(Session s) {
    session = s;
    api.token = s.token;
    notifyListeners();
    refreshMe();
  }

  Future<void> refreshMe() async {
    try {
      me = await api.me();
      notifyListeners();
    } catch (_) {
      // Name and email are decoration; screens still work without them.
    }
  }

  String? get displayName => me?['displayName'] as String?;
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
