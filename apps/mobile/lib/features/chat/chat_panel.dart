import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/realtime.dart';
import '../../main.dart' show apiUrl;

/// Conversation attached to one request, so negotiation stays next to its quotes. Live via socket.io.
class ChatPanel extends StatefulWidget {
  const ChatPanel({super.key, required this.requestId, this.live = true});
  final String requestId;
  final bool live;

  @override
  State<ChatPanel> createState() => _ChatPanelState();
}

class _ChatPanelState extends State<ChatPanel> {
  final _text = TextEditingController();
  List<ChatMessage> _messages = const [];
  RealtimeRoom? _room;
  bool _forbidden = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_room == null && widget.live && context.app.session != null) {
      _room = RealtimeRoom(
        baseUrl: apiUrl,
        token: context.app.session!.token,
        room: 'request:${widget.requestId}',
        onEvent: (e, data) {
          if (e != 'message' || !mounted) return;
          final m = ChatMessage.fromJson(Map<String, dynamic>.from(data as Map));
          if (_messages.every((x) => x.id != m.id)) setState(() => _messages = [..._messages, m]);
        },
      );
    }
    _load();
  }

  Future<void> _load() async {
    try {
      final m = await context.api.messages(widget.requestId);
      if (mounted) setState(() => _messages = m);
    } catch (_) {
      if (mounted) setState(() => _forbidden = true);
    }
  }

  Future<void> _send() async {
    final body = _text.text.trim();
    if (body.isEmpty) return;
    _text.clear();
    await context.guard(() => context.api.sendMessage(widget.requestId, body));
    await _load();
  }

  @override
  void dispose() {
    _room?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_forbidden) return const Padding(padding: EdgeInsets.all(16), child: Text('Chat opens once you send a quote.'));
    final me = context.app.session?.userId;
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final m in _messages)
          Align(
            alignment: m.senderId == me ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              padding: const EdgeInsets.all(10),
              constraints: const BoxConstraints(maxWidth: 320),
              decoration: BoxDecoration(
                color: m.senderId == me ? scheme.primaryContainer : scheme.surfaceContainerHighest,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(m.body),
                  Text('${m.senderName} · ${when(m.createdAt)}', style: Theme.of(context).textTheme.labelSmall),
                ],
              ),
            ),
          ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  key: const Key('chat-input'),
                  controller: _text,
                  decoration: const InputDecoration(hintText: 'Message', isDense: true),
                  onSubmitted: (_) => _send(),
                ),
              ),
              IconButton(key: const Key('chat-send'), icon: const Icon(Icons.send), onPressed: _send),
            ],
          ),
        ),
      ],
    );
  }
}
