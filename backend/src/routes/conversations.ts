import { Router } from 'express';
import { Types } from 'mongoose';
import { ConversationModel, conversationKey, isParticipant } from '../models/Conversation';
import { MessageModel, toClientMessage, type Message } from '../models/Message';
import { UserModel, toPublicUser } from '../models/User';
import { requireAuth, getUserId } from '../middleware/auth';
import { parse } from '../middleware/validate';
import { messagesQuery, objectId, openConversationSchema, sendMessageSchema } from '../schemas';
import { emitToUser, isOnline } from '../socket';
import { HttpError } from '../utils/HttpError';

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

/** Loads a conversation and checks the user belongs to it (404, not 403, so ids can't be probed). */
async function loadConversation(id: string, userId: string) {
  const conv = await ConversationModel.findById(parse(objectId, id)).lean();
  if (!conv || !isParticipant(conv, userId)) throw new HttpError(404, 'Conversation not found');
  return conv;
}

type ConvLean = Awaited<ReturnType<typeof loadConversation>>;

/** Shape sent to the app: the other person, last message preview and my unread count. */
async function toClientConversations(convs: ConvLean[], userId: string) {
  const otherIds = convs.map((c) => c.participants.find((p) => p.toString() !== userId)!);
  const [users, unread] = await Promise.all([
    UserModel.find({ _id: { $in: otherIds } }).lean(),
    MessageModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      {
        $match: {
          conversation: { $in: convs.map((c) => c._id) },
          sender: { $ne: new Types.ObjectId(userId) },
          readAt: null,
        },
      },
      { $group: { _id: '$conversation', count: { $sum: 1 } } },
    ]),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const unreadById = new Map(unread.map((u) => [String(u._id), u.count]));

  return convs.map((c, i) => {
    const other = userById.get(String(otherIds[i]));
    return {
      id: String(c._id),
      otherUser: other
        ? { ...toPublicUser(other), online: isOnline(String(other._id)) }
        : { id: String(otherIds[i]), name: 'Deleted user', email: '', avatarColor: '#94a3b8', lastSeen: new Date(0).toISOString(), online: false },
      lastMessage: c.lastMessage?.createdAt
        ? {
            text: c.lastMessage.text ?? '',
            type: c.lastMessage.type ?? 'text',
            senderId: String(c.lastMessage.sender),
            createdAt: c.lastMessage.createdAt.toISOString(),
          }
        : null,
      lastMessageAt: c.lastMessageAt.toISOString(),
      unreadCount: unreadById.get(String(c._id)) ?? 0,
    };
  });
}

/** GET /api/conversations — my chats, most recent first. */
conversationsRouter.get('/', async (req, res) => {
  const userId = getUserId(req);
  const convs = await ConversationModel.find({ participants: userId }).sort({ lastMessageAt: -1 }).limit(100).lean();
  res.json({ items: await toClientConversations(convs, userId) });
});

/** POST /api/conversations { userId } — open (or create) the 1:1 chat with someone. */
conversationsRouter.post('/', async (req, res) => {
  const me = getUserId(req);
  const { userId: other } = parse(openConversationSchema, req.body);
  if (other === me) throw new HttpError(400, "You can't start a chat with yourself");
  if (!(await UserModel.exists({ _id: other }))) throw new HttpError(404, 'User not found');

  // Upsert on the unique key: safe even if both people open the chat at the same moment.
  const conv = await ConversationModel.findOneAndUpdate(
    { key: conversationKey(me, other) },
    { $setOnInsert: { participants: [me, other].sort(), lastMessageAt: new Date() } },
    { upsert: true, returnDocument: 'after', lean: true },
  );
  const [client] = await toClientConversations([conv!], me);
  res.json(client);
});

conversationsRouter.get('/:id', async (req, res) => {
  const userId = getUserId(req);
  const conv = await loadConversation(req.params.id, userId);
  const [client] = await toClientConversations([conv], userId);
  res.json(client);
});

/**
 * GET /api/conversations/:id/messages?before=<messageId>&limit=30
 * Cursor pagination (newest first). Mongo ObjectIds grow over time, so "_id < before"
 * means "older than that message". Unlike page numbers, new messages arriving
 * while you scroll can't shift the pages and cause duplicates.
 */
conversationsRouter.get('/:id/messages', async (req, res) => {
  const conv = await loadConversation(req.params.id, getUserId(req));
  const { before, limit } = parse(messagesQuery, req.query);
  const filter: Record<string, unknown> = { conversation: conv._id };
  if (before) filter._id = { $lt: new Types.ObjectId(before) };

  const docs = await MessageModel.find(filter).sort({ _id: -1 }).limit(limit + 1).lean<Message[]>();
  const hasMore = docs.length > limit;
  res.json({ items: docs.slice(0, limit).map(toClientMessage), hasMore });
});

/** POST /api/conversations/:id/messages — send. Idempotent on (sender, clientId), so retries are safe. */
conversationsRouter.post('/:id/messages', async (req, res) => {
  const userId = getUserId(req);
  const conv = await loadConversation(req.params.id, userId);
  const input = parse(sendMessageSchema, req.body);

  const existing = await MessageModel.findOne({ sender: userId, clientId: input.clientId }).lean<Message>();
  if (existing) {
    res.status(200).json(toClientMessage(existing)); // a retry of a message we already have
    return;
  }

  let replyTo;
  if (input.replyToId) {
    const original = await MessageModel.findOne({ _id: input.replyToId, conversation: conv._id }).lean<Message>();
    if (!original) throw new HttpError(400, 'The message you replied to is not in this chat');
    replyTo = { messageId: original._id, text: original.text?.slice(0, 200) ?? '', type: original.type, sender: original.sender };
  }

  let created;
  try {
    created = await MessageModel.create({
      conversation: conv._id,
      sender: userId,
      clientId: input.clientId,
      type: input.type,
      text: input.text.trim(), // for images this is an optional caption
      image: input.type === 'image' ? input.image : undefined,
      replyTo,
    });
  } catch (err) {
    // Two identical retries raced: the unique index rejected the second one.
    if ((err as { code?: number }).code === 11000) {
      const dup = await MessageModel.findOne({ sender: userId, clientId: input.clientId }).lean<Message>();
      if (dup) {
        res.status(200).json(toClientMessage(dup));
        return;
      }
    }
    throw err;
  }

  const message = toClientMessage(created.toObject() as Message);
  await ConversationModel.updateOne(
    { _id: conv._id },
    {
      lastMessage: { text: input.type === 'image' ? '📷 Photo' : message.text, type: input.type, sender: userId, createdAt: created.createdAt },
      lastMessageAt: created.createdAt,
    },
  );

  for (const p of conv.participants.map(String)) emitToUser(p, 'message:new', message);
  res.status(201).json(message);
});

/** POST /api/conversations/:id/read — mark everything the other person sent as read (✓✓). */
conversationsRouter.post('/:id/read', async (req, res) => {
  const userId = getUserId(req);
  const conv = await loadConversation(req.params.id, userId);
  const readAt = new Date();
  const result = await MessageModel.updateMany(
    { conversation: conv._id, sender: { $ne: userId }, readAt: null },
    { readAt },
  );
  if (result.modifiedCount > 0) {
    const payload = { conversationId: String(conv._id), readerId: userId, readAt: readAt.toISOString() };
    for (const p of conv.participants.map(String)) emitToUser(p, 'message:read', payload);
  }
  res.json({ updated: result.modifiedCount, readAt: readAt.toISOString() });
});
