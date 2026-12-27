import 'package:material_ui/material_ui.dart';

/// SAHAIYA's visual system. One brand colour (deep teal, for trust), one warm accent
/// (marigold, for the moments that matter: prices, ratings, the next step), warm neutral
/// surfaces and a single typeface, Plus Jakarta Sans (bundled, OFL).
abstract final class Brand {
  static const teal = Color(0xFF0B5D57);
  static const tealDeep = Color(0xFF073F3B);
  static const marigold = Color(0xFFF2A33A);
  static const ink = Color(0xFF16201F);
  static const sand = Color(0xFFF7F4EE);
  static const success = Color(0xFF1E8E5A);
  static const warning = Color(0xFFB7791F);
  static const danger = Color(0xFFC0392B);

  static const radius = 18.0;
  static const font = 'PlusJakartaSans';

  /// Gradient for hero panels: the login header, the earnings card and job headers.
  static const hero = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0E7068), tealDeep]);
}

ThemeData sahaiyaTheme({Brightness brightness = Brightness.light}) {
  final dark = brightness == Brightness.dark;
  final base = ColorScheme.fromSeed(seedColor: Brand.teal, brightness: brightness, dynamicSchemeVariant: DynamicSchemeVariant.fidelity);
  final scheme = base.copyWith(
    primary: dark ? const Color(0xFF7FD3C8) : Brand.teal,
    onPrimary: dark ? Brand.tealDeep : Colors.white,
    tertiary: Brand.marigold,
    onTertiary: Brand.ink,
    tertiaryContainer: dark ? const Color(0xFF5A3D10) : const Color(0xFFFFE8C7),
    onTertiaryContainer: dark ? const Color(0xFFFFE8C7) : const Color(0xFF5A3D10),
    surface: dark ? const Color(0xFF0F1514) : Brand.sand,
    onSurface: dark ? const Color(0xFFE6ECEA) : Brand.ink,
    surfaceContainerLowest: dark ? const Color(0xFF151C1B) : Colors.white,
    surfaceContainerLow: dark ? const Color(0xFF19211F) : const Color(0xFFFBF9F5),
    surfaceContainer: dark ? const Color(0xFF1D2624) : const Color(0xFFF1EDE6),
    surfaceContainerHigh: dark ? const Color(0xFF232D2B) : const Color(0xFFEAE6DE),
    outlineVariant: dark ? const Color(0xFF2E3937) : const Color(0xFFE3DED4),
    error: Brand.danger,
  );

  final text = Typography.material2021(platform: TargetPlatform.android).black.apply(fontFamily: Brand.font);
  final textTheme = (dark ? Typography.material2021().white.apply(fontFamily: Brand.font) : text)
      .copyWith(
        displaySmall: TextStyle(fontFamily: Brand.font, fontSize: 34, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.1),
        headlineMedium: TextStyle(fontFamily: Brand.font, fontSize: 28, fontWeight: FontWeight.w800, letterSpacing: -0.6),
        headlineSmall: TextStyle(fontFamily: Brand.font, fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.4),
        titleLarge: TextStyle(fontFamily: Brand.font, fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.2),
        titleMedium: TextStyle(fontFamily: Brand.font, fontSize: 16, fontWeight: FontWeight.w700),
        titleSmall: TextStyle(fontFamily: Brand.font, fontSize: 14, fontWeight: FontWeight.w600),
        labelLarge: TextStyle(fontFamily: Brand.font, fontSize: 14, fontWeight: FontWeight.w600),
        labelMedium: TextStyle(fontFamily: Brand.font, fontSize: 12, fontWeight: FontWeight.w600),
      )
      .apply(bodyColor: scheme.onSurface, displayColor: scheme.onSurface);

  final rounded = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
  const buttonPadding = EdgeInsets.symmetric(horizontal: 20, vertical: 16);
  final buttonText = textTheme.labelLarge?.copyWith(fontSize: 15);

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    fontFamily: Brand.font,
    textTheme: textTheme,
    scaffoldBackgroundColor: scheme.surface,
    splashFactory: InkSparkle.splashFactory,
    appBarTheme: AppBarTheme(
      backgroundColor: scheme.surface,
      foregroundColor: scheme.onSurface,
      surfaceTintColor: Colors.transparent,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: textTheme.titleLarge,
    ),
    cardTheme: CardThemeData(
      color: scheme.surfaceContainerLowest,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Brand.radius),
        side: BorderSide(color: scheme.outlineVariant),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(shape: rounded, padding: buttonPadding, textStyle: buttonText),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: rounded,
        padding: buttonPadding,
        textStyle: buttonText,
        side: BorderSide(color: scheme.outlineVariant, width: 1.5),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(shape: rounded, textStyle: buttonText),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainerLowest,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: scheme.primary, width: 2),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: scheme.error),
      ),
    ),
    chipTheme: ChipThemeData(
      shape: const StadiumBorder(),
      side: BorderSide(color: scheme.outlineVariant),
      backgroundColor: scheme.surfaceContainerLowest,
      selectedColor: scheme.primary,
      secondarySelectedColor: scheme.primary,
      labelStyle: textTheme.labelLarge,
      secondaryLabelStyle: textTheme.labelLarge?.copyWith(color: scheme.onPrimary),
      checkmarkColor: scheme.onPrimary,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: scheme.surfaceContainerLowest,
      surfaceTintColor: Colors.transparent,
      indicatorColor: scheme.primary.withValues(alpha: 0.12),
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => textTheme.labelMedium?.copyWith(color: s.contains(WidgetState.selected) ? scheme.primary : scheme.onSurfaceVariant),
      ),
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(color: s.contains(WidgetState.selected) ? scheme.primary : scheme.onSurfaceVariant)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    ),
    dialogTheme: DialogThemeData(backgroundColor: scheme.surface, surfaceTintColor: Colors.transparent),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, shape: rounded, backgroundColor: Brand.ink),
    dividerTheme: DividerThemeData(color: scheme.outlineVariant, space: 1),
    listTileTheme: ListTileThemeData(shape: rounded, iconColor: scheme.onSurfaceVariant),
    switchTheme: SwitchThemeData(trackOutlineColor: WidgetStateProperty.all(Colors.transparent)),
  );
}
