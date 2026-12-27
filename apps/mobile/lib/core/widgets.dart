import 'package:material_ui/material_ui.dart';

import 'format.dart';
import 'theme.dart';

/// Standard page padding, so every screen lines up.
const pagePadding = EdgeInsets.fromLTRB(20, 8, 20, 32);

/// Loads data with [load], shows a spinner, an error with retry, or [builder]. Pull to refresh.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  late Future<T> _future = widget.load();

  Future<void> _reload() async {
    final f = widget.load();
    setState(() {
      _future = f;
    });
    await f.catchError((_) => null as T);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<T>(
      future: _future,
      builder: (context, snap) {
        if (snap.hasError) {
          return EmptyState(
            icon: Icons.cloud_off_outlined,
            title: 'Something went wrong',
            message: '${snap.error}'.contains('Exception') ? 'Could not reach SAHAIYA. Check your connection.' : '${snap.error}',
            action: FilledButton.tonal(onPressed: _reload, child: const Text('Try again')),
          );
        }
        if (!snap.hasData) return const Center(child: CircularProgressIndicator(strokeWidth: 3));
        return RefreshIndicator(onRefresh: _reload, child: widget.builder(context, snap.data as T, _reload));
      },
    );
  }
}

enum Tone { info, waiting, good, bad, neutral }

Tone statusTone(String s) => switch (s) {
  'CANCELLED' || 'DISPUTED' || 'REJECTED' || 'EXPIRED' || 'WITHDRAWN' => Tone.bad,
  'COMPLETED' || 'RESOLVED' || 'ACCEPTED' => Tone.good,
  'COMPLETION_SUBMITTED' || 'QUOTED' || 'PROPOSED' => Tone.waiting,
  'SUPERSEDED' => Tone.neutral,
  _ => Tone.info,
};

(Color bg, Color fg) toneColors(BuildContext context, Tone t) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  Color mix(Color c) => dark ? c.withValues(alpha: 0.22) : c.withValues(alpha: 0.12);
  Color fg(Color c) => dark ? Color.lerp(c, Colors.white, 0.45)! : c;
  return switch (t) {
    Tone.info => (mix(Brand.teal), fg(Brand.teal)),
    Tone.waiting => (mix(Brand.marigold), dark ? Brand.marigold : const Color(0xFF8A5A12)),
    Tone.good => (mix(Brand.success), fg(Brand.success)),
    Tone.bad => (mix(Brand.danger), fg(Brand.danger)),
    Tone.neutral => (Theme.of(context).colorScheme.surfaceContainerHigh, Theme.of(context).colorScheme.onSurfaceVariant),
  };
}

/// A small coloured pill for a request, quote or job status.
class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) => Pill(statusLabel(status), tone: statusTone(status));
}

class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.tone = Tone.info, this.icon});
  final String label;
  final Tone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = toneColors(context, tone);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: 14, color: fg), const SizedBox(width: 4)],
          Flexible(
            child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: fg)),
          ),
        ],
      ),
    );
  }
}

/// Friendly empty or error state: an icon in a soft circle, a title, a line of help, an action.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, this.message, this.icon = Icons.inbox_outlined, this.action});
  final String title;
  final String? message;
  final IconData icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final t = Theme.of(context).textTheme;
    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 72),
      children: [
        Center(
          child: Container(
            width: 88,
            height: 88,
            decoration: BoxDecoration(color: scheme.primary.withValues(alpha: 0.08), shape: BoxShape.circle),
            child: Icon(icon, size: 40, color: scheme.primary),
          ),
        ),
        const SizedBox(height: 20),
        Text(title, style: t.titleMedium, textAlign: TextAlign.center),
        if (message != null) ...[
          const SizedBox(height: 6),
          Text(
            message!,
            style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
            textAlign: TextAlign.center,
          ),
        ],
        if (action != null) ...[const SizedBox(height: 20), Center(child: action!)],
      ],
    );
  }
}

class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.trailing, this.padding = const EdgeInsets.fromLTRB(0, 24, 0, 12)});
  final String title;
  final Widget? trailing;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Padding(
    padding: padding,
    child: Row(
      children: [
        Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
        ?trailing,
      ],
    ),
  );
}

/// The standard surface: a bordered, rounded card with padding and an optional tap.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16), this.color});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final Color? color;

  @override
  Widget build(BuildContext context) => Card(
    color: color,
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(padding: padding, child: child),
    ),
  );
}

/// Gradient panel for the one most important thing on a screen.
class HeroPanel extends StatelessWidget {
  const HeroPanel({super.key, required this.child, this.padding = const EdgeInsets.all(20)});
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    decoration: BoxDecoration(gradient: Brand.hero, borderRadius: BorderRadius.circular(Brand.radius + 4)),
    child: DefaultTextStyle.merge(
      style: const TextStyle(color: Colors.white),
      child: IconTheme.merge(
        data: const IconThemeData(color: Colors.white),
        child: child,
      ),
    ),
  );
}

/// Round avatar with initials and a colour derived from the name.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 44});
  final String name;
  final double size;

  static const _palette = [Color(0xFF0B5D57), Color(0xFF7A4E9E), Color(0xFFB4532A), Color(0xFF2E6DB4), Color(0xFF8A6D12), Color(0xFF2F7D4F)];

  @override
  Widget build(BuildContext context) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    final initials = parts.isEmpty ? '?' : (parts.length == 1 ? parts.first[0] : '${parts.first[0]}${parts.last[0]}').toUpperCase();
    final color = _palette[name.codeUnits.fold<int>(0, (a, b) => a + b) % _palette.length];
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: color.withValues(alpha: 0.14), shape: BoxShape.circle),
      child: Text(
        initials,
        style: TextStyle(fontFamily: Brand.font, fontWeight: FontWeight.w800, fontSize: size * 0.36, color: color),
      ),
    );
  }
}

/// A rounded square holding an icon: used for categories and list leading icons.
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, this.color, this.size = 44});
  final IconData icon;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = color ?? Theme.of(context).colorScheme.primary;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(size * 0.32)),
      child: Icon(icon, color: c, size: size * 0.5),
    );
  }
}

/// Icon and colour for each service category, by slug (falls back by name).
(IconData, Color) categoryStyle(String? slugOrName) {
  final k = (slugOrName ?? '').toLowerCase();
  if (k.contains('clean')) return (Icons.cleaning_services_outlined, const Color(0xFF0B7A70));
  if (k.contains('cook')) return (Icons.soup_kitchen_outlined, const Color(0xFFC2611F));
  if (k.contains('taxi') || k.contains('bike')) return (Icons.two_wheeler_outlined, const Color(0xFF2E6DB4));
  if (k.contains('phone') || k.contains('tech')) return (Icons.phone_android_outlined, const Color(0xFF6A4BB0));
  if (k.contains('video')) return (Icons.movie_edit, const Color(0xFFB03A5B));
  if (k.contains('design') || k.contains('ui')) return (Icons.design_services_outlined, const Color(0xFF8A6D12));
  return (Icons.handyman_outlined, Brand.teal);
}

/// Label and value with an icon, for facts on detail screens.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label, value;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: scheme.onSurfaceVariant),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: t.labelMedium?.copyWith(color: scheme.onSurfaceVariant)),
                const SizedBox(height: 2),
                Text(value, style: t.bodyLarge),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Horizontal progress through a flow, e.g. Requested → Quoted → Booked.
class StepTracker extends StatelessWidget {
  const StepTracker({super.key, required this.steps, required this.current, this.failed = false});
  final List<String> steps;
  final int current;
  final bool failed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final t = Theme.of(context).textTheme;
    final active = failed ? Brand.danger : scheme.primary;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var i = 0; i < steps.length; i++)
          Expanded(
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(child: Container(height: 3, color: i == 0 ? Colors.transparent : (i <= current ? active : scheme.outlineVariant))),
                    Container(
                      width: 22,
                      height: 22,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i <= current ? active : scheme.surfaceContainerLowest,
                        border: Border.all(color: i <= current ? active : scheme.outlineVariant, width: 2),
                      ),
                      child: i < current || (i == current && i == steps.length - 1 && !failed)
                          ? const Icon(Icons.check, size: 14, color: Colors.white)
                          : (i == current ? Icon(failed ? Icons.close : Icons.circle, size: failed ? 14 : 8, color: Colors.white) : null),
                    ),
                    Expanded(child: Container(height: 3, color: i == steps.length - 1 ? Colors.transparent : (i < current ? active : scheme.outlineVariant))),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  steps[i],
                  textAlign: TextAlign.center,
                  style: t.labelSmall?.copyWith(
                    color: i <= current ? scheme.onSurface : scheme.onSurfaceVariant,
                    fontWeight: i == current ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// A primary action pinned above the system navigation area.
class BottomAction extends StatelessWidget {
  const BottomAction({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      border: Border(top: BorderSide(color: Theme.of(context).colorScheme.outlineVariant)),
    ),
    child: SafeArea(
      top: false,
      child: Padding(padding: const EdgeInsets.fromLTRB(20, 12, 20, 12), child: child),
    ),
  );
}

class RatingText extends StatelessWidget {
  const RatingText({super.key, required this.avg, required this.count});
  final double? avg;
  final int count;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    if (avg == null) return Pill('New', tone: Tone.waiting, icon: Icons.auto_awesome);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.star_rounded, size: 18, color: Brand.marigold),
        const SizedBox(width: 2),
        Text(avg!.toStringAsFixed(1), style: t.labelLarge),
        Text(' ($count)', style: t.labelMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
      ],
    );
  }
}

/// Shows a modal bottom sheet with a title and scrollable content that stays above the keyboard.
Future<T?> showSheet<T>(BuildContext context, {required String title, required Widget Function(BuildContext) builder}) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (ctx) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: Theme.of(ctx).textTheme.titleLarge),
          const SizedBox(height: 16),
          builder(ctx),
        ],
      ),
    ),
  ),
);
