import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import '../requests/new_request_screen.dart';

class ProviderScreen extends StatelessWidget {
  const ProviderScreen({super.key, required this.providerId, required this.category, required this.locality});
  final String providerId;
  final Category category;
  final Locality locality;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Provider')),
      body: Loader<Json>(
        load: () => context.api.provider(providerId),
        builder: (context, p, _) {
          final listings = (p['listings'] as List).cast<Json>();
          final reviews = (p['reviews'] as List).cast<Json>();
          final t = Theme.of(context).textTheme;
          return ListView(
            padding: const EdgeInsets.symmetric(vertical: 16),
            children: [
              ListTile(
                leading: const CircleAvatar(child: Icon(Icons.person_outline)),
                title: Text((p['user'] as Json)['displayName'] as String, style: t.titleLarge),
                subtitle: Text(p['verifiedAt'] == null ? 'Identity not yet verified' : 'Identity verified'),
              ),
              Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(p['bio'] as String)),
              const SizedBox(height: 16),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Text('Services', style: t.titleMedium),
              ),
              for (final l in listings)
                Card(
                  child: ListTile(
                    title: Text(l['title'] as String),
                    subtitle: Text('${(l['category'] as Json)['name']} · ${l['description']}'),
                    trailing: Text(money(l['basePriceMinor'] as int)),
                    onTap: (l['category'] as Json)['id'] != category.id
                        ? null
                        : () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  NewRequestScreen(category: category, locality: locality, listingId: l['id'] as String, listingTitle: l['title'] as String),
                            ),
                          ),
                  ),
                ),
              const SizedBox(height: 16),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Text('Reviews from completed jobs', style: t.titleMedium),
              ),
              if (reviews.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('No reviews yet.')),
              for (final r in reviews)
                ListTile(
                  leading: Text('★ ${r['rating']}', style: t.titleMedium),
                  title: Text((r['comment'] as String?) ?? 'No comment'),
                  subtitle: Text(when(DateTime.parse(r['createdAt'] as String).toLocal())),
                ),
            ],
          );
        },
      ),
    );
  }
}
