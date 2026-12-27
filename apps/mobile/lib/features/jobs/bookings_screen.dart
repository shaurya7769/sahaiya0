import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/models.dart';
import '../../core/widgets.dart';
import '../requests/my_requests_screen.dart';
import 'jobs_screen.dart';

/// Customer's bookings: jobs (booked work) and requests (still collecting quotes) in one place.
class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  bool _requests = false;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
          child: SegmentedButton<bool>(
            showSelectedIcon: false,
            segments: const [
              ButtonSegment(value: false, label: Text('Jobs'), icon: Icon(Icons.event_available_outlined)),
              ButtonSegment(value: true, label: Text('Requests'), icon: Icon(Icons.receipt_long_outlined)),
            ],
            selected: {_requests},
            onSelectionChanged: (s) => setState(() => _requests = s.first),
          ),
        ),
        Expanded(
          child: _requests
              ? const MyRequestsScreen(key: ValueKey('requests'))
              : Loader<List<Job>>(
                  key: const ValueKey('jobs'),
                  load: context.api.myJobs,
                  builder: (context, jobs, reload) => JobList(jobs: jobs, reload: reload),
                ),
        ),
      ],
    );
  }
}
