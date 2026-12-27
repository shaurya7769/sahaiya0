import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/localities.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../jobs/job_screen.dart';
import '../requests/new_request_screen.dart';
import 'provider_screen.dart';

/// Customer home: where you are, what's coming up, what you need, and who nearby can do it.
class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key});

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  Locality _where = localities.first;
  Category? _category;
  List<Category>? _categories;
  Job? _upcoming;
  Future<List<DiscoveryResult>>? _results;
  bool _failed = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_categories == null && !_failed) _load();
  }

  Future<void> _load() async {
    final api = context.api;
    List<Job> jobs = const [];
    try {
      jobs = await api.myJobs();
    } catch (_) {
      // The upcoming-job banner is optional.
    }
    final active = jobs.where((j) => j.isActive).toList()..sort((a, b) => (a.scheduledFor ?? DateTime(2100)).compareTo(b.scheduledFor ?? DateTime(2100)));
    try {
      final c = await api.categories();
      if (!mounted) return;
      // Start on the service this customer used last, so Home opens on something relevant.
      final lastSlug = jobs.firstOrNull?.categorySlug;
      setState(() {
        _failed = false;
        _upcoming = active.firstOrNull;
        _categories = c;
        _category ??= c.where((x) => x.slug == lastSlug).firstOrNull ?? c.firstOrNull;
      });
      _search();
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  void _search() {
    final c = _category;
    if (c == null) return;
    final f = context.api.discover(c.slug, _where.lat, _where.lng);
    setState(() {
      _results = f;
    });
  }

  Future<void> _pickLocality() async {
    final l = await showSheet<Locality>(
      context,
      title: 'Where do you need help?',
      builder: (ctx) => Column(
        children: [
          for (final l in localities)
            ListTile(
              leading: Icon(l == _where ? Icons.radio_button_checked : Icons.radio_button_off, color: Theme.of(ctx).colorScheme.primary),
              title: Text(l.name),
              onTap: () => Navigator.pop(ctx, l),
            ),
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              'Providers only see this rough area. Your exact address is shared only with the provider you book.',
              style: Theme.of(ctx).textTheme.bodySmall,
            ),
          ),
        ],
      ),
    );
    if (l == null) return;
    _where = l;
    _search();
  }

  void _openNewRequest({DiscoveryResult? r}) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NewRequestScreen(
          category: _category!,
          locality: _where,
          listingId: r?.listingId,
          listingTitle: r?.title,
          providerName: r?.providerName,
          priceMinor: r?.basePriceMinor,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final name = firstName(context.app.displayName);
    if (_failed) {
      return EmptyState(
        icon: Icons.cloud_off_outlined,
        title: 'Could not reach SAHAIYA',
        message: 'Check your connection and try again.',
        action: FilledButton.tonal(
          onPressed: () {
            setState(() => _failed = false);
            _load();
          },
          child: const Text('Try again'),
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: pagePadding.copyWith(top: 16),
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(greeting(), style: t.bodyLarge?.copyWith(color: scheme.onSurfaceVariant)),
                    Text(name.isEmpty ? 'Welcome' : name, style: t.headlineMedium),
                  ],
                ),
              ),
              ActionChip(
                key: const Key('locality'),
                avatar: Icon(Icons.place, size: 18, color: scheme.primary),
                label: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 130),
                      child: Text(_where.name, overflow: TextOverflow.ellipsis),
                    ),
                    const Icon(Icons.expand_more, size: 18),
                  ],
                ),
                onPressed: _pickLocality,
              ),
            ],
          ),
          if (_upcoming != null) ...[const SizedBox(height: 20), _UpcomingBanner(job: _upcoming!, onReturn: _load)],
          const SectionHeader('What do you need help with?'),
          if (_categories == null)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            )
          else
            LayoutBuilder(
              // Two columns on narrow phones (e.g. a 320dp emulator), three otherwise; fixed tile
              // height so two-line labels always fit.
              builder: (context, box) => GridView(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: box.maxWidth < 340 ? 2 : 3,
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  mainAxisExtent: 112,
                ),
                children: [
                  for (final c in _categories!)
                    _CategoryTile(
                      key: Key('category-${c.slug}'),
                      category: c,
                      selected: c.id == _category?.id,
                      onTap: () {
                        _category = c;
                        _search();
                      },
                    ),
                ],
              ),
            ),
          if (_category != null) ...[
            SectionHeader('${_category!.name} near ${_where.name.split(' (').first}'),
            FutureBuilder<List<DiscoveryResult>>(
              future: _results,
              builder: (context, snap) {
                if (snap.hasError) return Text('${snap.error}');
                if (!snap.hasData) {
                  return const Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(child: CircularProgressIndicator()),
                  );
                }
                final list = snap.data!;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (list.isEmpty)
                      Panel(
                        child: Row(
                          children: [
                            IconTile(Icons.travel_explore, color: scheme.onSurfaceVariant),
                            const SizedBox(width: 14),
                            const Expanded(child: Text('No providers cover this area yet. Post a request and we will tell nearby providers.')),
                          ],
                        ),
                      ),
                    for (final r in list) ...[
                      _ResultCard(
                        result: r,
                        onOpen: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => ProviderScreen(providerId: r.providerId, locality: _where),
                          ),
                        ),
                        onBook: () => _openNewRequest(r: r),
                      ),
                      const SizedBox(height: 12),
                    ],
                    const SizedBox(height: 4),
                    Panel(
                      color: scheme.tertiaryContainer,
                      onTap: _openNewRequest,
                      child: Row(
                        children: [
                          const IconTile(Icons.campaign_outlined, color: Color(0xFF8A5A12)),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Get quotes from everyone nearby', style: t.titleSmall?.copyWith(color: scheme.onTertiaryContainer)),
                                const SizedBox(height: 2),
                                Text('Describe the job once. Compare prices and times.', style: t.bodySmall?.copyWith(color: scheme.onTertiaryContainer)),
                              ],
                            ),
                          ),
                          Icon(Icons.arrow_forward, color: scheme.onTertiaryContainer),
                        ],
                      ),
                    ),
                  ],
                );
              },
            ),
          ],
        ],
      ),
    );
  }
}

class _CategoryTile extends StatelessWidget {
  const _CategoryTile({super.key, required this.category, required this.selected, required this.onTap});
  final Category category;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final (icon, color) = categoryStyle(category.slug);
    return Material(
      color: selected ? color.withValues(alpha: 0.10) : scheme.surfaceContainerLowest,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Brand.radius),
        side: BorderSide(color: selected ? color : scheme.outlineVariant, width: selected ? 2 : 1),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(Brand.radius),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              IconTile(icon, color: color, size: 42),
              const SizedBox(height: 8),
              Text(
                category.name,
                maxLines: 2,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(height: 1.2),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ResultCard extends StatelessWidget {
  const _ResultCard({required this.result, required this.onOpen, required this.onBook});
  final DiscoveryResult result;
  final VoidCallback onOpen, onBook;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final r = result;
    return Panel(
      onTap: onOpen,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Avatar(r.providerName),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(r.title, style: t.titleMedium),
                    const SizedBox(height: 2),
                    Text(r.providerName, style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 12,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              RatingText(avg: r.ratingAvg, count: r.ratingCount),
              _Fact(Icons.near_me_outlined, '~${distance(r.distanceM)}'),
              _Fact(Icons.task_alt, '${r.completedJobs} ${r.completedJobs == 1 ? 'job' : 'jobs'} done'),
            ],
          ),
          const Divider(height: 28),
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
                      TextSpan(text: money(r.basePriceMinor), style: t.titleLarge),
                    ],
                  ),
                ),
              ),
              FilledButton(
                key: Key('book-${r.listingId}'),
                style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12)),
                onPressed: onBook,
                child: const Text('Book'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: c),
        const SizedBox(width: 4),
        Text(text, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c)),
      ],
    );
  }
}

class _UpcomingBanner extends StatelessWidget {
  const _UpcomingBanner({required this.job, required this.onReturn});
  final Job job;
  final Future<void> Function() onReturn;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return GestureDetector(
      key: const Key('upcoming'),
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => JobScreen(jobId: job.id)));
        onReturn();
      },
      child: HeroPanel(
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(14)),
              child: Icon(categoryStyle(job.categorySlug ?? job.title).$1),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(statusLabel(job.status).toUpperCase(), style: t.labelSmall?.copyWith(color: Brand.marigold, letterSpacing: 1.2)),
                  const SizedBox(height: 2),
                  Text(job.title ?? 'Your job', style: t.titleMedium?.copyWith(color: Colors.white)),
                  Text(
                    [if (job.scheduledFor != null) friendlyWhen(job.scheduledFor!), if (job.providerName != null) job.providerName!].join(' · '),
                    style: t.bodySmall?.copyWith(color: Colors.white70),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}
