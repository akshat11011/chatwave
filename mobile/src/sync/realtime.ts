import { io, type Socket } from 'socket.io-client';
import { API_URL } from '../lib/config';
import type { ServerMessage } from '../types';

export interface RealtimeHandlers {
  onStatus: (live: boolean) => void;
  onReconnect: () => void;
  onMessage: (m: ServerMessage) => void;
  onRead: (e: { conversationId: string; readerId: string; readAt: string }) => void;
  onTyping: (e: { conversationId: string; userId: string; typing: boolean }) => void;
  onPresence: (e: { userId: string; online: boolean; lastSeen: string }) => void;
}

let socket: Socket | null = null;

export function connectRealtime(token: string, h: RealtimeHandlers) {
  socket?.disconnect();
  socket = io(API_URL, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 10_000 });
  let connectedBefore = false;

  socket.on('connect', () => {
    h.onStatus(true);
    // After a reconnect we may have missed events: refresh and flush the outbox.
    if (connectedBefore) h.onReconnect();
    connectedBefore = true;
  });
  socket.on('disconnect', () => h.onStatus(false));
  socket.on('connect_error', () => h.onStatus(false));
  socket.on('message:new', h.onMessage);
  socket.on('message:read', h.onRead);
  socket.on('typing', h.onTyping);
  socket.on('presence', h.onPresence);
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
}

export function emitTyping(conversationId: string, typing: boolean) {
  socket?.emit('typing', { conversationId, typing });
}
