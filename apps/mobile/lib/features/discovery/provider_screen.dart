import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../requests/new_request_screen.dart';

/// A provider's public profile: who they are, what they offer (each bookable), and reviews
/// that only customers with a completed job could leave.
class ProviderScreen extends StatelessWidget {
  const ProviderScreen({super.key, required this.providerId, required this.locality});
  final String providerId;
  final Locality locality;

  void _book(BuildContext context, Json l, String providerName) {
    final c = l['category'] as Json;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NewRequestScreen(
          category: Category.fromJson(c),
          locality: locality,
          listingId: l['id'] as String,
          listingTitle: l['title'] as String,
          providerName: providerName,
          priceMinor: l['basePriceMinor'] as int,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(),
      body: Loader<Json>(
        load: () => context.api.provider(providerId),
        builder: (context, p, _) {
          final listings = (p['listings'] as List).cast<Json>();
          final reviews = (p['reviews'] as List).cast<Json>();
          final name = (p['user'] as Json)['displayName'] as String;
          final verified = p['verifiedAt'] != null;
          final ratingAvg = (p['ratingAvg'] as num?)?.toDouble();
          return ListView(
            padding: pagePadding,
            children: [
              Row(
                children: [
                  Avatar(name, size: 72),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(name, style: t.headlineSmall),
                        const SizedBox(height: 6),
                        verified
                            ? const Pill('ID verified', tone: Tone.good, icon: Icons.verified)
                            : const Pill('ID check pending', tone: Tone.neutral, icon: Icons.hourglass_empty),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              Panel(
                padding: const EdgeInsets.symmetric(vertical: 14),
                child: Row(
                  children: [
                    _Stat(ratingAvg == null ? 'New' : ratingAvg.toStringAsFixed(1), 'Rating', icon: Icons.star_rounded),
                    _divider(scheme),
                    _Stat('${p['ratingCount'] ?? reviews.length}', 'Reviews'),
                    _divider(scheme),
                    _Stat('${p['completedJobs'] ?? 0}', 'Jobs done'),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Text(p['bio'] as String, style: t.bodyLarge?.copyWith(height: 1.5)),
              const SectionHeader('Services'),
              if (listings.isEmpty) const Text('No services published right now.'),
              for (final l in listings) ...[
                Panel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          IconTile(
                            categoryStyle((l['category'] as Json)['slug'] as String).$1,
                            color: categoryStyle((l['category'] as Json)['slug'] as String).$2,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(l['title'] as String, style: t.titleMedium),
                                Text((l['category'] as Json)['name'] as String, style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant)),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(l['description'] as String, style: t.bodyMedium),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: Text.rich(
                              TextSpan(
                                children: [
                                  TextSpan(
                                    text: 'from ',
                                    style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                                  ),
                                  TextSpan(text: money(l['basePriceMinor'] as int), style: t.titleLarge),
                                ],
                              ),
                            ),
                          ),
                          FilledButton(
                            key: Key('book-${l['id']}'),
                            style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12)),
                            onPressed: () => _book(context, l, name),
                            child: const Text('Book'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              const SectionHeader('Reviews from completed jobs'),
              if (reviews.isEmpty)
                Text(
                  'No reviews yet. Reviews can only come from customers whose job was completed.',
                  style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                ),
              for (final r in reviews) ...[
                Panel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          for (var i = 1; i <= 5; i++)
                            Icon(i <= (r['rating'] as int) ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: Brand.marigold),
                          const Spacer(),
                          Text(when(DateTime.parse(r['createdAt'] as String).toLocal()), style: t.labelSmall?.copyWith(color: scheme.onSurfaceVariant)),
                        ],
                      ),
                      if (r['comment'] != null) ...[const SizedBox(height: 8), Text(r['comment'] as String)],
                    ],
                  ),
                ),
                const SizedBox(height: 10),
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _divider(ColorScheme scheme) => Container(width: 1, height: 32, color: scheme.outlineVariant);
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label, {this.icon});
  final String value, label;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Expanded(
      child: Column(
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) Icon(icon, size: 20, color: Brand.marigold),
              Text(value, style: t.titleLarge),
            ],
          ),
          Text(label, style: t.labelMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
        ],
      ),
    );
  }
}
