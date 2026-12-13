import 'package:socket_io_client/socket_io_client.dart' as io;

/// Subscribes to one room (`job:<id>` or `request:<id>`) and calls [onEvent] for its events.
class RealtimeRoom {
  RealtimeRoom({required String baseUrl, required String token, required String room, required void Function(String event, dynamic data) onEvent}) {
    _socket = io.io('$baseUrl/realtime', io.OptionBuilder().setTransports(['websocket']).setAuth({'token': token}).disableAutoConnect().build());
    _socket.onConnect((_) => _socket.emit('subscribe', {'room': room}));
    for (final e in ['job', 'message', 'quote']) {
      _socket.on(e, (data) => onEvent(e, data));
    }
    _socket.connect();
  }

  late final io.Socket _socket;

  void dispose() => _socket.dispose();
}
