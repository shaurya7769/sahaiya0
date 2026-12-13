import 'package:intl/intl.dart';

final _inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);
final _when = DateFormat('d MMM, h:mm a');

String money(int paise) => _inr.format(paise / 100);
String when(DateTime d) => _when.format(d);
String distance(int m) => m < 1000 ? '$m m' : '${(m / 1000).toStringAsFixed(1)} km';

const _statusLabels = {
  'SCHEDULED': 'Scheduled',
  'IN_PROGRESS': 'In progress',
  'COMPLETION_SUBMITTED': 'Awaiting your confirmation',
  'COMPLETED': 'Completed',
  'CANCELLED': 'Cancelled',
  'DISPUTED': 'In dispute',
  'RESOLVED': 'Resolved',
  'OPEN': 'Open',
  'QUOTED': 'Quotes received',
  'ACCEPTED': 'Accepted',
  'WITHDRAWN': 'Withdrawn',
  'PROPOSED': 'Proposed',
  'SUPERSEDED': 'Superseded',
  'REJECTED': 'Not chosen',
  'EXPIRED': 'Expired',
};
String statusLabel(String s) => _statusLabels[s] ?? s;

const _actionLabels = {
  'acceptQuote': 'Quote accepted',
  'start': 'Start work',
  'submitCompletion': 'Mark work done',
  'confirmCompletion': 'Confirm completion',
  'requestRework': 'Ask for rework',
  'cancel': 'Cancel job',
  'openDispute': 'Raise a dispute',
  'resolveDispute': 'Resolve dispute',
};
String actionLabel(String a) => _actionLabels[a] ?? a;

/// Parses "1,499" or "1499.50" rupees into paise.
int? rupeesToPaise(String s) {
  final v = double.tryParse(s.replaceAll(',', '').trim());
  return v == null || v < 0 ? null : (v * 100).round();
}
