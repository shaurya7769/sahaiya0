import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../requests/new_request_screen.dart';
import 'provider_screen.dart';

class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key});

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  Locality _where = localities.first;
  Category? _category;
  List<Category> _categories = const [];
  Future<List<DiscoveryResult>>? _results;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_categories.isEmpty) _loadCategories();
  }

  Future<void> _loadCategories() async {
    final c = await context.guard(context.api.categories);
    if (c == null || !mounted) return;
    setState(() {
      _categories = c;
      _category ??= c.isEmpty ? null : c.first;
    });
    _search();
  }

  void _search() {
    final c = _category;
    if (c == null) return;
    final f = context.api.discover(c.slug, _where.lat, _where.lng);
    setState(() {
      _results = f;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: DropdownButtonFormField<Locality>(
            isExpanded: true,
            initialValue: _where,
            decoration: const InputDecoration(labelText: 'Near', prefixIcon: Icon(Icons.place_outlined)),
            items: [for (final l in localities) DropdownMenuItem(value: l, child: Text(l.name))],
            onChanged: (l) {
              _where = l!;
              _search();
            },
          ),
        ),
        SizedBox(
          height: 56,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              for (final c in _categories)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: ChoiceChip(
                    label: Text(c.name),
                    selected: c.id == _category?.id,
                    onSelected: (_) {
                      _category = c;
                      _search();
                    },
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: _results == null
              ? const Center(child: CircularProgressIndicator())
              : FutureBuilder<List<DiscoveryResult>>(
                  future: _results,
                  builder: (context, snap) {
                    if (snap.hasError) return Center(child: Text('${snap.error}'));
                    if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                    final list = snap.data!;
                    return ListView(
                      children: [
                        if (list.isEmpty)
                          const Padding(
                            padding: EdgeInsets.all(24),
                            child: Text('No providers cover this area yet.', textAlign: TextAlign.center),
                          ),
                        for (final r in list)
                          Card(
                            child: ListTile(
                              title: Text(r.title),
                              subtitle: Text(
                                [
                                  r.providerName,
                                  '~${distance(r.distanceM)}',
                                  r.ratingAvg == null ? 'New' : '★ ${r.ratingAvg!.toStringAsFixed(1)} (${r.ratingCount})',
                                  '${r.completedJobs} jobs done',
                                ].join(' · '),
                              ),
                              trailing: Text('from ${money(r.basePriceMinor)}'),
                              onTap: () => Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => ProviderScreen(providerId: r.providerId, category: _category!, locality: _where),
                                ),
                              ),
                            ),
                          ),
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: OutlinedButton.icon(
                            icon: const Icon(Icons.campaign_outlined),
                            label: const Text('Ask all nearby providers for quotes'),
                            onPressed: _category == null
                                ? null
                                : () => Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) => NewRequestScreen(category: _category!, locality: _where),
                                    ),
                                  ),
                          ),
                        ),
                      ],
                    );
                  },
                ),
        ),
      ],
    );
  }
}
