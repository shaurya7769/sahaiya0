import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';

/// Provider setup: service area (profile) and the services they offer.
class ListingsScreen extends StatelessWidget {
  const ListingsScreen({super.key});

  Future<(Json, List<Listing>)> _load(BuildContext context) async {
    final api = context.api;
    final me = await api.me();
    final listings = me['providerProfile'] == null ? <Listing>[] : await api.myListings();
    return (me, listings);
  }

  @override
  Widget build(BuildContext context) {
    return Loader<(Json, List<Listing>)>(
      load: () => _load(context),
      builder: (context, data, reload) {
        final (me, listings) = data;
        final profile = me['providerProfile'] as Json?;
        final t = Theme.of(context).textTheme;
        final scheme = Theme.of(context).colorScheme;
        final live = listings.where((l) => l.published).length;
        return ListView(
          padding: pagePadding,
          children: [
            Panel(
              key: const Key('edit-profile'),
              color: profile == null ? scheme.tertiaryContainer : null,
              onTap: () async {
                if (await _editProfile(context, profile)) reload();
              },
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  IconTile(profile == null ? Icons.rocket_launch_outlined : Icons.badge_outlined, color: profile == null ? const Color(0xFF8A5A12) : null),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(profile == null ? 'Set up your profile' : 'Profile and service area', style: t.titleMedium),
                        const SizedBox(height: 4),
                        Text(
                          profile == null ? 'Customers can only find you once this is done.' : profile['bio'] as String,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: t.bodyMedium,
                        ),
                        if (profile != null) ...[
                          const SizedBox(height: 8),
                          Pill(
                            'Within ${distance(profile['areaRadiusM'] as int)} of ${nearestLocality(profile['areaLat'] as num, profile['areaLng'] as num).name.split(' (').first}',
                            icon: Icons.place_outlined,
                          ),
                        ],
                      ],
                    ),
                  ),
                  Icon(Icons.edit_outlined, color: scheme.onSurfaceVariant),
                ],
              ),
            ),
            if (profile != null) ...[
              SectionHeader('Services', trailing: Pill('$live live', tone: live == 0 ? Tone.waiting : Tone.good)),
              if (listings.isEmpty)
                Text('Add your first service so customers nearby can book you.', style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
              for (final l in listings) ...[
                Panel(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      IconTile(categoryStyle(l.categoryName).$1, color: categoryStyle(l.categoryName).$2),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(l.title, style: t.titleMedium),
                            Text('${l.categoryName ?? ''} · from ${money(l.basePriceMinor)}', style: t.bodySmall?.copyWith(color: scheme.onSurfaceVariant)),
                            const SizedBox(height: 8),
                            l.published ? const Pill('Visible to customers', tone: Tone.good) : const Pill('Draft, hidden', tone: Tone.neutral),
                          ],
                        ),
                      ),
                      Switch(
                        key: Key('publish-${l.id}'),
                        value: l.published,
                        onChanged: (v) async {
                          await context.guard(() => context.api.setPublished(l.id, v));
                          reload();
                        },
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              const SizedBox(height: 4),
              FilledButton.icon(
                key: const Key('add-listing'),
                icon: const Icon(Icons.add),
                label: const Text('Add a service'),
                onPressed: () async {
                  if (await _addListing(context)) reload();
                },
              ),
            ],
          ],
        );
      },
    );
  }

  Future<bool> _editProfile(BuildContext context, Json? current) async {
    final bio = TextEditingController(text: current?['bio'] as String?);
    var where = current == null ? localities.first : nearestLocality(current['areaLat'] as num, current['areaLng'] as num);
    var radiusKm = ((current?['areaRadiusM'] as int?) ?? 5000) / 1000;
    final form = GlobalKey<FormState>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, setState) => AlertDialog(
          title: const Text('Your profile'),
          content: Form(
            key: form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  key: const Key('bio'),
                  controller: bio,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'About you and your experience'),
                  validator: (v) => (v ?? '').trim().length < 10 ? 'At least 10 characters' : null,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<Locality>(
                  isExpanded: true,
                  initialValue: where,
                  decoration: const InputDecoration(labelText: 'Based near'),
                  items: [for (final l in localities) DropdownMenuItem(value: l, child: Text(l.name))],
                  onChanged: (l) => where = l!,
                ),
                const SizedBox(height: 12),
                Text('I travel up to ${radiusKm.toStringAsFixed(0)} km'),
                Slider(value: radiusKm, min: 1, max: 30, divisions: 29, onChanged: (v) => setState(() => radiusKm = v)),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
            FilledButton(
              key: const Key('save-profile'),
              onPressed: () {
                if (form.currentState!.validate()) Navigator.pop(c, true);
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return false;
    final r = await context.guard(() => context.api.saveProfile(bio: bio.text.trim(), lat: where.lat, lng: where.lng, radiusM: (radiusKm * 1000).round()));
    return r != null;
  }

  Future<bool> _addListing(BuildContext context) async {
    final categories = await context.guard(context.api.categories);
    if (categories == null || !context.mounted) return false;
    var category = categories.first;
    final title = TextEditingController();
    final description = TextEditingController();
    final price = TextEditingController();
    final form = GlobalKey<FormState>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('New service'),
        content: Form(
          key: form,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<Category>(
                  isExpanded: true,
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: [for (final x in categories) DropdownMenuItem(value: x, child: Text(x.name))],
                  onChanged: (x) => category = x!,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  key: const Key('listing-title'),
                  controller: title,
                  decoration: const InputDecoration(labelText: 'Title'),
                  validator: (v) => (v ?? '').trim().length < 3 ? 'Too short' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  key: const Key('listing-description'),
                  controller: description,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'What is included'),
                  validator: (v) => (v ?? '').trim().length < 10 ? 'At least 10 characters' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  key: const Key('listing-price'),
                  controller: price,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Starting price (₹)'),
                  validator: (v) => rupeesToPaise(v ?? '') == null ? 'Enter a price' : null,
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(
            key: const Key('save-listing'),
            onPressed: () {
              if (form.currentState!.validate()) Navigator.pop(c, true);
            },
            child: const Text('Save as draft'),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return false;
    final r = await context.guard(
      () => context.api.createListing(category.slug, title.text.trim(), description.text.trim(), rupeesToPaise(price.text)!).then((_) => true),
    );
    return r ?? false;
  }
}
