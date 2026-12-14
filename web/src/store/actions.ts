import { request, ApiError } from '@/lib/api';
import { clearSession, loadSession, saveSession } from '@/lib/session';
import { connectRealtime, disconnectRealtime } from '@/lib/realtime';
import { chatActions } from './chatSlice';
import { liveChanged, signedIn, signedOut, type AppDispatch, type RootState } from './index';
import type { AuthResponse, Conversation, Message, ReplyPreview, ServerMessage } from '@/types';

type Thunk<R = void> = (dispatch: AppDispatch, getState: () => RootState) => Promise<R>;

const fromServer = (m: ServerMessage): Message => ({ ...m, status: 'sent' });

// ---------------- session ----------------

const TYPING_TIMEOUT_MS = 6000;
const typingTimers: Record<string, ReturnType<typeof setTimeout>> = {};

/** Runs once when the app loads in the browser. */
export const bootstrap = (): Thunk => async (dispatch) => {
  const session = loadSession();
  if (!session) {
    clearSession(); // also clears a stale proxy cookie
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
      void dispatch(flushPending());
      const active = getState().chat.activeConversationId;
      if (active) void dispatch(loadMessages(active));
    },
    onMessage: (m) => {
      if (!getState().chat.conversations[m.conversationId]) void dispatch(loadConversations()); // brand-new chat
      dispatch(chatActions.messageReceived(fromServer(m)));
      // Looking at this chat (and the tab is visible) → it's read right away.
      if (getState().chat.activeConversationId === m.conversationId && m.senderId !== getState().auth.user?.id && document.visibilityState === 'visible') {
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
};

const authenticate = (path: string, body: object): Thunk => async (dispatch) => {
  const res = await request<AuthResponse>(path, { method: 'POST', body });
  pending.clear(); // never send one account's unsent messages as another account
  saveSession(res);
  dispatch(signedIn(res));
  await dispatch(startSession());
};

export const login = (email: string, password: string) => authenticate('/auth/login', { email, password });
export const register = (name: string, email: string, password: string) => authenticate('/auth/register', { name, email, password });

export const logout = (): Thunk => async (dispatch) => {
  disconnectRealtime();
  clearSession();
  pending.clear();
  dispatch(chatActions.chatReset());
  dispatch(liveChanged(false));
  dispatch(signedOut());
};

/** Any 401 means the token expired: log out instead of showing errors everywhere. */
async function handleAuthError(dispatch: AppDispatch, err: unknown) {
  if (err instanceof ApiError && err.status === 401) {
    await dispatch(logout());
    return true;
  }
  return false;
}

// ---------------- conversations ----------------

export const loadConversations = (): Thunk => async (dispatch, getState) => {
  const token = getState().auth.token;
  if (!token) return;
  try {
    const res = await request<{ items: Conversation[] }>('/conversations', { token });
    dispatch(chatActions.conversationsLoaded(res.items));
  } catch (err) {
    await handleAuthError(dispatch, err); // offline: keep what we have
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
    const res = await request<{ items: ServerMessage[]; hasMore: boolean }>(`/conversations/${conversationId}/messages?${params}`, {
      token: auth.token,
    });
    dispatch(chatActions.messagesLoaded({ conversationId, items: res.items.map(fromServer), hasMore: res.hasMore, older }));
  } catch (err) {
    if (older) dispatch(chatActions.olderLoadingFailed(conversationId));
    await handleAuthError(dispatch, err);
  }
};

export const markRead = (conversationId: string): Thunk => async (dispatch, getState) => {
  const { auth } = getState();
  dispatch(chatActions.messagesRead({ conversationId, readerId: auth.user?.id ?? '', readAt: new Date().toISOString() }));
  await request(`/conversations/${conversationId}/read`, { method: 'POST', token: auth.token }).catch(() => undefined);
};

// ---------------- sending ----------------

/**
 * Messages waiting to be sent, oldest first. Each one keeps its clientId, so the server
 * de-duplicates retries (unique index on sender + clientId): a retry never creates a copy.
 */
interface PendingSend {
  clientId: string;
  conversationId: string;
  type: 'text' | 'image';
  text: string;
  replyToId?: string;
  file?: File;
  size?: { width: number; height: number };
  uploadedUrl?: string; // set once the photo is uploaded, so a retry doesn't upload it twice
}
const pending = new Map<string, PendingSend>();

type Outcome = 'sent' | 'retry-later' | 'rejected';

async function deliver(token: string, p: PendingSend, dispatch: AppDispatch): Promise<Outcome> {
  try {
    if (p.type === 'image' && !p.uploadedUrl) {
      const form = new FormData();
      form.append('image', p.file!);
      p.uploadedUrl = (await request<{ url: string }>('/uploads', { method: 'POST', token, body: form })).url;
    }
    const message = await request<ServerMessage>(`/conversations/${p.conversationId}/messages`, {
      method: 'POST',
      token,
      body: {
        clientId: p.clientId,
        type: p.type,
        text: p.text,
        replyToId: p.replyToId,
        image: p.type === 'image' ? { url: p.uploadedUrl, ...p.size } : undefined,
      },
    });
    dispatch(chatActions.messageReceived(fromServer(message)));
    return 'sent';
  } catch (err) {
    if (await handleAuthError(dispatch, err)) return 'retry-later';
    // 4xx = the server said no (won't succeed by retrying); anything else = try again later.
    if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) return 'rejected';
    return 'retry-later';
  }
}

/** Send everything waiting, in order. Stops at the first "retry later" so order is kept. */
let flushing: Promise<void> | null = null;
export const flushPending = (): Thunk => async (dispatch, getState) => {
  if (flushing) return flushing;
  flushing = (async () => {
    for (const p of [...pending.values()]) {
      const token = getState().auth.token;
      if (!token) return;
      const outcome = await deliver(token, p, dispatch);
      if (outcome === 'retry-later') break;
      pending.delete(p.clientId);
      if (outcome === 'rejected') {
        dispatch(chatActions.messageStatusChanged({ conversationId: p.conversationId, clientId: p.clientId, status: 'failed' }));
      }
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
};

function optimistic(p: PendingSend, senderId: string, reply: ReplyPreview | null, localUri?: string): Message {
  return {
    id: null,
    clientId: p.clientId,
    conversationId: p.conversationId,
    senderId,
    type: p.type,
    text: p.text,
    image: p.size ? { url: '', ...p.size } : null,
    replyTo: reply,
    readAt: null,
    createdAt: new Date().toISOString(),
    status: 'sending',
    localUri,
  };
}

export const sendText = (conversationId: string, text: string, reply: ReplyPreview | null = null): Thunk => async (dispatch, getState) => {
  const p: PendingSend = { clientId: crypto.randomUUID(), conversationId, type: 'text', text: text.trim(), replyToId: reply?.messageId };
  if (!p.text) return;
  dispatch(chatActions.messageReceived(optimistic(p, getState().auth.user?.id ?? '', reply))); // shows instantly
  pending.set(p.clientId, p);
  await dispatch(flushPending());
};

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Validates on the client too, so the user gets instant feedback (the server checks again). */
export function imageProblem(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return 'Only JPEG, PNG, WebP or GIF images can be sent.';
  if (file.size > MAX_IMAGE_BYTES) return 'That image is larger than 5 MB.';
  return null;
}

async function imageSize(file: File): Promise<{ width: number; height: number }> {
  try {
    const bmp = await createImageBitmap(file);
    const size = { width: bmp.width, height: bmp.height };
    bmp.close();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}

export const sendImage = (conversationId: string, file: File, reply: ReplyPreview | null = null): Thunk => async (dispatch, getState) => {
  const p: PendingSend = {
    clientId: crypto.randomUUID(),
    conversationId,
    type: 'image',
    text: '',
    replyToId: reply?.messageId,
    file,
    size: await imageSize(file),
  };
  dispatch(chatActions.messageReceived(optimistic(p, getState().auth.user?.id ?? '', reply, URL.createObjectURL(file))));
  pending.set(p.clientId, p);
  await dispatch(flushPending());
};

/** Failed message → try again (same clientId, so still no duplicates). */
export const retryMessage = (m: Message): Thunk => async (dispatch) => {
  dispatch(chatActions.messageStatusChanged({ conversationId: m.conversationId, clientId: m.clientId, status: 'sending' }));
  if (!pending.has(m.clientId)) {
    pending.set(m.clientId, { clientId: m.clientId, conversationId: m.conversationId, type: 'text', text: m.text, replyToId: m.replyTo?.messageId });
  }
  await dispatch(flushPending());
};

export const discardMessage = (m: Message): Thunk => async (dispatch) => {
  pending.delete(m.clientId);
  if (m.localUri) URL.revokeObjectURL(m.localUri);
  dispatch(chatActions.messageRemoved({ conversationId: m.conversationId, clientId: m.clientId }));
};

/** For tests. */
export const __pending = pending;
