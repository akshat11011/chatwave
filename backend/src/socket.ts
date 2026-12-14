import { Server as HttpServer } from 'http';
import { Server, type Socket } from 'socket.io';
import { verifyToken } from './utils/jwt';
import { UserModel } from './models/User';
import { ConversationModel, isParticipant } from './models/Conversation';
import { objectId } from './schemas';

/**
 * Real-time layer:
 * - every user joins a private room "user:<id>" (one user can have several devices)
 * - message:new / message:read are emitted by the REST routes after saving
 * - typing and presence are pure socket events (nothing to save, so no REST call)
 */
let io: Server | null = null;

/** userId → set of connected socket ids. A user is online while the set is non-empty. */
const online = new Map<string, Set<string>>();

export const isOnline = (userId: string) => (online.get(userId)?.size ?? 0) > 0;
export const room = (userId: string) => `user:${userId}`;

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(room(userId)).emit(event, payload);
}

/** Everyone who has a conversation with this user (the only people who may see their presence). */
async function contactsOf(userId: string): Promise<string[]> {
  const convs = await ConversationModel.find({ participants: userId }, { participants: 1 }).lean();
  return convs.flatMap((c) => c.participants.map(String)).filter((id) => id !== userId);
}

async function broadcastPresence(userId: string, isOnlineNow: boolean, lastSeen: Date) {
  const payload = { userId, online: isOnlineNow, lastSeen: lastSeen.toISOString() };
  for (const id of await contactsOf(userId)) emitToUser(id, 'presence', payload);
}

export function initSocket(server: HttpServer): Server {
  io = new Server(server, { cors: { origin: true } });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('Missing token'));
    try {
      socket.data.userId = verifyToken(token).sub;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId: string = socket.data.userId;
    socket.join(room(userId));

    const sockets = online.get(userId) ?? new Set<string>();
    const wasOffline = sockets.size === 0;
    sockets.add(socket.id);
    online.set(userId, sockets);
    if (wasOffline) void broadcastPresence(userId, true, new Date()).catch(() => undefined);

    // Typing: forwarded to the other participant only if the sender is really in that chat.
    socket.on('typing', async (data: { conversationId?: unknown; typing?: unknown }) => {
      const parsed = objectId.safeParse(data?.conversationId);
      if (!parsed.success) return;
      const conv = await ConversationModel.findById(parsed.data, { participants: 1 }).lean();
      if (!conv || !isParticipant(conv, userId)) return;
      for (const p of conv.participants.map(String)) {
        if (p !== userId) emitToUser(p, 'typing', { conversationId: parsed.data, userId, typing: data.typing === true });
      }
    });

    socket.on('disconnect', async () => {
      const set = online.get(userId);
      set?.delete(socket.id);
      if (set && set.size === 0) {
        online.delete(userId);
        const lastSeen = new Date();
        await UserModel.updateOne({ _id: userId }, { lastSeen }).catch(() => undefined);
        await broadcastPresence(userId, false, lastSeen).catch(() => undefined);
      }
    });
  });

  return io;
}

export function closeSocket() {
  io?.close();
  io = null;
  online.clear();
}
