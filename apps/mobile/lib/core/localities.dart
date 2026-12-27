/// Demo localities used instead of GPS so the app behaves the same on the emulator, the web and
/// in tests. A device-location picker can replace this later without touching the API.
class Locality {
  const Locality(this.name, this.lat, this.lng);
  final String name;
  final double lat, lng;
}

const localities = [
  Locality('Jayanagar', 12.925, 77.5938),
  Locality('Kumaraswamy Layout (DSCE)', 12.9081, 77.5666),
  Locality('Basavanagudi', 12.9422, 77.5738),
  Locality('Koramangala', 12.9352, 77.6245),
  Locality('Indiranagar', 12.9784, 77.6408),
  Locality('Whitefield', 12.9698, 77.7500),
];

/// The demo locality closest to a point, e.g. to show a provider's saved service area by name.
Locality nearestLocality(num lat, num lng) {
  double d(Locality l) => (l.lat - lat) * (l.lat - lat) + (l.lng - lng) * (l.lng - lng);
  return localities.reduce((a, b) => d(a) <= d(b) ? a : b);
}
