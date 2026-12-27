import 'package:material_ui/material_ui.dart';

import '../../core/app_state.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/realtime.dart';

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
        baseUrl: context.api.baseUrl,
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
    final t = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    if (_forbidden) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
        child: Text('Chat opens once you send a quote.', style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
      );
    }
    final me = context.app.session?.userId;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_messages.isEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            child: Text('No messages yet. Ask a question or agree on details here.', style: t.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
          ),
        for (final m in _messages)
          Align(
            alignment: m.senderId == me ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
              constraints: const BoxConstraints(maxWidth: 300),
              decoration: BoxDecoration(
                color: m.senderId == me ? scheme.primary : scheme.surfaceContainer,
                borderRadius: BorderRadius.only(
                  topLeft: const Radius.circular(18),
                  topRight: const Radius.circular(18),
                  bottomLeft: Radius.circular(m.senderId == me ? 18 : 4),
                  bottomRight: Radius.circular(m.senderId == me ? 4 : 18),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(m.body, style: t.bodyMedium?.copyWith(color: m.senderId == me ? scheme.onPrimary : scheme.onSurface)),
                  const SizedBox(height: 2),
                  Text(
                    '${m.senderId == me ? 'You' : m.senderName} · ${when(m.createdAt)}',
                    style: t.labelSmall?.copyWith(color: (m.senderId == me ? scheme.onPrimary : scheme.onSurfaceVariant).withValues(alpha: 0.75)),
                  ),
                ],
              ),
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 8, 12),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  key: const Key('chat-input'),
                  controller: _text,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    hintText: 'Write a message',
                    isDense: true,
                    fillColor: scheme.surfaceContainerLow,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: BorderSide.none),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: BorderSide.none),
                  ),
                  onSubmitted: (_) => _send(),
                ),
              ),
              const SizedBox(width: 4),
              IconButton.filled(key: const Key('chat-send'), tooltip: 'Send', icon: const Icon(Icons.send_rounded), onPressed: _send),
            ],
          ),
        ),
      ],
    );
  }
}
