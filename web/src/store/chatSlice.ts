import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Conversation, Message, MessageStatus } from '../types';

/**
 * Messages are keyed by `clientId` (made on the device before sending).
 * The optimistic copy and the server's copy share that key, so when the server
 * confirms a message it simply replaces the optimistic one: no duplicates.
 */
export interface ChatThread {
  keys: string[]; // clientIds, NEWEST FIRST (rendered in a flex-col-reverse list)
  byKey: Record<string, Message>;
  hasMore: boolean;
  loadingOlder: boolean;
  loaded: boolean;
}

export interface ChatState {
  myId: string | null;
  conversations: Record<string, Conversation>;
  conversationsLoaded: boolean;
  threads: Record<string, ChatThread>;
  typing: Record<string, boolean>; // conversationId → other person is typing
  activeConversationId: string | null; // the chat currently on screen
}

const initialState: ChatState = {
  myId: null,
  conversations: {},
  conversationsLoaded: false,
  threads: {},
  typing: {},
  activeConversationId: null,
};

const emptyThread = (): ChatThread => ({ keys: [], byKey: {}, hasMore: true, loadingOlder: false, loaded: false });

const thread = (s: ChatState, id: string) => (s.threads[id] ??= emptyThread());

/** Insert/replace one message, keeping `keys` sorted newest first. */
function upsert(t: ChatThread, m: Message) {
  const existing = t.byKey[m.clientId];
  // Keep fields we already know (e.g. the local photo, or a read receipt that arrived first).
  t.byKey[m.clientId] = { ...existing, ...m, readAt: m.readAt ?? existing?.readAt ?? null };
  if (existing) {
    if (existing.createdAt === m.createdAt) return;
    // The server's timestamp replaced the phone's: move the message to its correct place.
    t.keys = t.keys.filter((k) => k !== m.clientId);
  }
  const time = t.byKey[m.clientId].createdAt;
  let i = 0;
  while (i < t.keys.length && t.byKey[t.keys[i]].createdAt > time) i++;
  t.keys.splice(i, 0, m.clientId);
}

function touchConversation(s: ChatState, m: Message) {
  const conv = s.conversations[m.conversationId];
  if (!conv) return;
  if (!conv.lastMessage || m.createdAt >= conv.lastMessage.createdAt) {
    conv.lastMessage = { text: m.type === 'image' ? '📷 Photo' : m.text, type: m.type, senderId: m.senderId, createdAt: m.createdAt };
    conv.lastMessageAt = m.createdAt;
  }
}

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    sessionStarted(s, a: PayloadAction<string>) {
      s.myId = a.payload;
    },
    chatReset: () => initialState,

    conversationsLoaded(s, a: PayloadAction<Conversation[]>) {
      s.conversations = Object.fromEntries(a.payload.map((c) => [c.id, c]));
      s.conversationsLoaded = true;
    },
    conversationUpserted(s, a: PayloadAction<Conversation>) {
      s.conversations[a.payload.id] = a.payload;
    },

    activeConversationChanged(s, a: PayloadAction<string | null>) {
      s.activeConversationId = a.payload;
      if (a.payload && s.conversations[a.payload]) s.conversations[a.payload].unreadCount = 0;
    },

    olderLoadingStarted(s, a: PayloadAction<string>) {
      thread(s, a.payload).loadingOlder = true;
    },
    /** A page from the server. `older` = scrolled up; otherwise it's the newest page. */
    messagesLoaded(s, a: PayloadAction<{ conversationId: string; items: Message[]; hasMore: boolean; older: boolean }>) {
      const t = thread(s, a.payload.conversationId);
      for (const m of a.payload.items) upsert(t, m);
      if (a.payload.older || !t.loaded) t.hasMore = a.payload.hasMore;
      t.loaded = true;
      t.loadingOlder = false;
    },
    olderLoadingFailed(s, a: PayloadAction<string>) {
      thread(s, a.payload).loadingOlder = false;
    },

    /** New message: optimistic (from me), confirmed by the server, or received live. */
    messageReceived(s, a: PayloadAction<Message>) {
      const m = a.payload;
      const t = thread(s, m.conversationId);
      const isNew = !t.byKey[m.clientId];
      upsert(t, m);
      touchConversation(s, m);
      const conv = s.conversations[m.conversationId];
      if (isNew && conv && m.senderId !== s.myId && s.activeConversationId !== m.conversationId) {
        conv.unreadCount += 1;
      }
      if (m.senderId !== s.myId) s.typing[m.conversationId] = false; // they sent it, so they stopped typing
    },

    messageStatusChanged(s, a: PayloadAction<{ conversationId: string; clientId: string; status: MessageStatus }>) {
      const m = s.threads[a.payload.conversationId]?.byKey[a.payload.clientId];
      if (m) m.status = a.payload.status;
    },

    messageRemoved(s, a: PayloadAction<{ conversationId: string; clientId: string }>) {
      const t = s.threads[a.payload.conversationId];
      if (!t) return;
      delete t.byKey[a.payload.clientId];
      t.keys = t.keys.filter((k) => k !== a.payload.clientId);
    },

    /** ✓✓ — the reader has seen everything the other person sent up to `readAt`. */
    messagesRead(s, a: PayloadAction<{ conversationId: string; readerId: string; readAt: string }>) {
      const t = s.threads[a.payload.conversationId];
      if (t) {
        for (const key of t.keys) {
          const m = t.byKey[key];
          if (m.senderId !== a.payload.readerId && m.id && !m.readAt && m.createdAt <= a.payload.readAt) m.readAt = a.payload.readAt;
        }
      }
      const conv = s.conversations[a.payload.conversationId];
      if (conv && a.payload.readerId === s.myId) conv.unreadCount = 0;
    },

    typingChanged(s, a: PayloadAction<{ conversationId: string; typing: boolean }>) {
      s.typing[a.payload.conversationId] = a.payload.typing;
    },

    presenceChanged(s, a: PayloadAction<{ userId: string; online: boolean; lastSeen: string }>) {
      for (const c of Object.values(s.conversations)) {
        if (c.otherUser.id === a.payload.userId) {
          c.otherUser.online = a.payload.online;
          c.otherUser.lastSeen = a.payload.lastSeen;
        }
      }
    },
  },
});

export const chatActions = chatSlice.actions;
export default chatSlice.reducer;

/** Conversations sorted by latest activity (for the chats list). */
export const sortConversations = (convs: Record<string, Conversation>) =>
  Object.values(convs).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
