import 'package:material_ui/material_ui.dart';

const _seed = Color(0xFF0F766E); // teal: calm, trustworthy

ThemeData sahaiyaTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: _seed);
  return ThemeData(
    colorScheme: scheme,
    useMaterial3: true,
    appBarTheme: AppBarTheme(backgroundColor: scheme.surface, scrolledUnderElevation: 1),
    cardTheme: const CardThemeData(margin: EdgeInsets.symmetric(horizontal: 16, vertical: 6)),
    inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
  );
}
