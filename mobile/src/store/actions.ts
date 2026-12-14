import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { request, ApiError } from '../lib/api';
import { clearSession, loadSession, saveSession } from '../lib/secure';
import * as outbox from '../sync/outbox';
import { connectRealtime, disconnectRealtime } from '../sync/realtime';
import { chatActions } from './chatSlice';
import { liveChanged, signedIn, signedOut, themeChanged, type AppDispatch, type RootState, type ThemePref } from './index';
import type { AuthResponse, Conversation, Message, ReplyPreview, ServerMessage } from '../types';

type Thunk<R = void> = (dispatch: AppDispatch, getState: () => RootState) => Promise<R>;

const fromServer = (m: ServerMessage): Message => ({ ...m, status: 'sent' });

function fromOutbox(item: outbox.OutboxItem, senderId: string, status: Message['status'] = 'sending'): Message {
  return {
    id: null,
    clientId: item.clientId,
    conversationId: item.conversationId,
    senderId,
    type: item.type,
    text: item.text,
    image: item.localImage ? { url: '', width: item.localImage.width, height: item.localImage.height } : null,
    replyTo: null,
    readAt: null,
    createdAt: item.createdAt,
    status,
    localUri: item.localImage?.uri,
  };
}

// ---------------- session ----------------

const TYPING_TIMEOUT_MS = 6000;
const typingTimers: Record<string, ReturnType<typeof setTimeout>> = {};

export const bootstrap = (): Thunk => async (dispatch) => {
  const theme = (await Storage.getItem('chatwave.theme')) as ThemePref | null;
  if (theme) dispatch(themeChanged(theme));
  const session = await loadSession();
  if (!session) {
    dispatch(signedOut());
    return;
  }
  dispatch(signedIn(session));
  await dispatch(startSession());
};

const startSession = (): Thunk => async (dispatch, getState) => {
  const { token, user } = getState().auth;
  if (!token || !user) return;
  dispatch(chatActions.sessionStarted(user.id));

  connectRealtime(token, {
    onStatus: (live) => dispatch(liveChanged(live)),
    onReconnect: () => {
      void dispatch(loadConversations());
      void dispatch(flushOutbox());
      const active = getState().chat.activeConversationId;
      if (active) void dispatch(loadMessages(active));
    },
    onMessage: (m) => {
      if (!getState().chat.conversations[m.conversationId]) void dispatch(loadConversations()); // brand-new chat
      dispatch(chatActions.messageReceived(fromServer(m)));
      // If I'm looking at this chat, the message is read immediately.
      if (getState().chat.activeConversationId === m.conversationId && m.senderId !== getState().auth.user?.id) {
        void dispatch(markRead(m.conversationId));
      }
    },
    onRead: (e) => dispatch(chatActions.messagesRead(e)),
    onTyping: (e) => {
      dispatch(chatActions.typingChanged({ conversationId: e.conversationId, typing: e.typing }));
      // Safety net: if the "stopped typing" event is lost, hide the indicator after a few seconds.
      clearTimeout(typingTimers[e.conversationId]);
      if (e.typing) {
        typingTimers[e.conversationId] = setTimeout(
          () => dispatch(chatActions.typingChanged({ conversationId: e.conversationId, typing: false })),
          TYPING_TIMEOUT_MS,
        );
      }
    },
    onPresence: (e) => dispatch(chatActions.presenceChanged(e)),
  });

  await dispatch(loadConversations());
  void dispatch(flushOutbox());
};

const authenticate = (path: string, body: object): Thunk => async (dispatch) => {
  const res = await request<AuthResponse>(path, { method: 'POST', body });
  await outbox.clearOutbox(); // never send one account's unsent messages as another account
  await saveSession(res.token, res.user);
  dispatch(signedIn(res));
  await dispatch(startSession());
};

export const login = (email: string, password: string) => authenticate('/auth/login', { email, password });
export const register = (name: string, email: string, password: string) => authenticate('/auth/register', { name, email, password });

export const logout = (): Thunk => async (dispatch) => {
  disconnectRealtime();
  await clearSession();
  await outbox.clearOutbox();
  dispatch(chatActions.chatReset());
  dispatch(liveChanged(false));
  dispatch(signedOut());
};

/** Any 401 means the token expired: log out instead of showing errors everywhere. */
const guard = (dispatch: AppDispatch) => async (err: unknown) => {
  if (err instanceof ApiError && err.status === 401) await dispatch(logout());
  else throw err;
};

// ---------------- conversations ----------------

export const loadConversations = (): Thunk => async (dispatch, getState) => {
  const token = getState().auth.token;
  if (!token) return;
  try {
    const res = await request<{ items: Conversation[] }>('/conversations', { token });
    dispatch(chatActions.conversationsLoaded(res.items));
  } catch (err) {
    await guard(dispatch)(err).catch(() => undefined); // offline: keep what we have
  }
};

/** Open (or create) the chat with a user; returns its id. */
export const openChatWith = (userId: string): Thunk<string> => async (dispatch, getState) => {
  const conv = await request<Conversation>('/conversations', { method: 'POST', token: getState().auth.token, body: { userId } });
  dispatch(chatActions.conversationUpserted(conv));
  return conv.id;
};

// ---------------- messages ----------------

const PAGE = 30;

/** Newest page (older = false) or the next older page for infinite scroll (older = true). */
export const loadMessages = (conversationId: string, older = false): Thunk => async (dispatch, getState) => {
  const { auth, chat } = getState();
  const thread = chat.threads[conversationId];
  if (older && (!thread?.hasMore || thread.loadingOlder)) return;

  // Cursor = the oldest message we already have that the server knows about.
  const oldestSaved = older ? [...(thread?.keys ?? [])].reverse().map((k) => thread!.byKey[k]).find((m) => m.id) : undefined;
  if (older) dispatch(chatActions.olderLoadingStarted(conversationId));

  try {
    const params = new URLSearchParams({ limit: String(PAGE) });
    if (oldestSaved?.id) params.set('before', oldestSaved.id);
    const res = await request<{ items: ServerMessage[]; hasMore: boolean }>(
      `/conversations/${conversationId}/messages?${params}`,
      { token: auth.token },
    );
    dispatch(chatActions.messagesLoaded({ conversationId, items: res.items.map(fromServer), hasMore: res.hasMore, older }));
  } catch (err) {
    if (older) dispatch(chatActions.olderLoadingFailed(conversationId));
    await guard(dispatch)(err).catch(() => undefined);
  }

  // Unsent messages from the outbox belong in the chat too (e.g. after an app restart).
  if (!older) {
    const myId = getState().auth.user?.id ?? '';
    for (const item of await outbox.getOutbox()) {
      if (item.conversationId === conversationId) dispatch(chatActions.messageReceived(fromOutbox(item, myId)));
    }
  }
};

export const markRead = (conversationId: string): Thunk => async (dispatch, getState) => {
  const { auth } = getState();
  dispatch(chatActions.messagesRead({ conversationId, readerId: auth.user?.id ?? '', readAt: new Date().toISOString() }));
  await request(`/conversations/${conversationId}/read`, { method: 'POST', token: auth.token }).catch(() => undefined);
};

/** Shared by text and photo messages: show it instantly, save it to the outbox, then try to send. */
const queue = (item: outbox.OutboxItem, reply: ReplyPreview | null): Thunk => async (dispatch, getState) => {
  const myId = getState().auth.user?.id ?? '';
  dispatch(chatActions.messageReceived({ ...fromOutbox(item, myId), replyTo: reply }));
  await outbox.enqueue(item);
  await dispatch(flushOutbox());
};

export const sendText = (conversationId: string, text: string, reply: ReplyPreview | null = null): Thunk => (dispatch) =>
  dispatch(
    queue(
      { clientId: randomUUID(), conversationId, type: 'text', text: text.trim(), replyToId: reply?.messageId, createdAt: new Date().toISOString() },
      reply,
    ),
  );

export const sendImage = (
  conversationId: string,
  image: { uri: string; width: number; height: number; mimeType?: string | null },
  reply: ReplyPreview | null = null,
): Thunk => (dispatch) =>
  dispatch(
    queue(
      {
        clientId: randomUUID(),
        conversationId,
        type: 'image',
        text: '',
        replyToId: reply?.messageId,
        createdAt: new Date().toISOString(),
        localImage: { uri: image.uri, width: image.width, height: image.height, mimeType: image.mimeType ?? 'image/jpeg' },
      },
      reply,
    ),
  );

/**
 * Send everything in the outbox, oldest first (so messages arrive in order).
 * Stops at the first "retry later": if one message can't get through, the next won't either.
 */
let flushing: Promise<void> | null = null;
export const flushOutbox = (): Thunk => async (dispatch, getState) => {
  if (flushing) return flushing;
  flushing = (async () => {
    const token = getState().auth.token;
    if (!token || !getState().connection.online) return;
    for (const item of await outbox.getOutbox()) {
      try {
        const result = await outbox.deliver(token, item);
        if (result.kind === 'sent') {
          dispatch(chatActions.messageReceived(fromServer(result.message)));
        } else if (result.kind === 'rejected') {
          await outbox.remove(item.clientId);
          dispatch(chatActions.messageStatusChanged({ conversationId: item.conversationId, clientId: item.clientId, status: 'failed' }));
        } else {
          break;
        }
      } catch (err) {
        await guard(dispatch)(err).catch(() => undefined);
        break;
      }
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
};

/** Tap on a failed message: put it back in the outbox and try again. */
export const retryMessage = (message: Message): Thunk => async (dispatch) => {
  dispatch(chatActions.messageStatusChanged({ conversationId: message.conversationId, clientId: message.clientId, status: 'sending' }));
  await outbox.enqueue({
    clientId: message.clientId,
    conversationId: message.conversationId,
    type: message.type,
    text: message.text,
    replyToId: message.replyTo?.messageId,
    createdAt: message.createdAt,
    localImage: message.localUri && message.image ? { uri: message.localUri, width: message.image.width, height: message.image.height, mimeType: 'image/jpeg' } : undefined,
  });
  await dispatch(flushOutbox());
};

export const discardMessage = (message: Message): Thunk => async (dispatch) => {
  await outbox.remove(message.clientId);
  dispatch(chatActions.messageRemoved({ conversationId: message.conversationId, clientId: message.clientId }));
};

export const setTheme = (theme: ThemePref): Thunk => async (dispatch) => {
  dispatch(themeChanged(theme));
  await Storage.setItem('chatwave.theme', theme);
};
