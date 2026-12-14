import reducer, { chatActions, sortConversations, type ChatState } from '../store/chatSlice';
import type { Conversation, Message } from '../types';

const ME = 'me';
const THEM = 'them';

const conv = (id: string, lastMessageAt: string): Conversation => ({
  id,
  otherUser: { id: `${THEM}-${id}`, name: 'Them', email: 't@x.dev', avatarColor: '#000', lastSeen: lastMessageAt, online: false },
  lastMessage: null,
  lastMessageAt,
  unreadCount: 0,
});

let n = 0;
const msg = (o: Partial<Message> = {}): Message => ({
  id: `srv-${++n}`,
  clientId: `c-${n}`,
  conversationId: 'c1',
  senderId: THEM,
  type: 'text',
  text: `hello ${n}`,
  image: null,
  replyTo: null,
  readAt: null,
  createdAt: `2026-12-14T10:00:${String(n).padStart(2, '0')}.000Z`,
  status: 'sent',
  ...o,
});

function setup(): ChatState {
  let s = reducer(undefined, chatActions.sessionStarted(ME));
  s = reducer(s, chatActions.conversationsLoaded([conv('c1', '2026-12-14T09:00:00.000Z'), conv('c2', '2026-12-14T09:30:00.000Z')]));
  return s;
}

const texts = (s: ChatState, id = 'c1') => s.threads[id].keys.map((k) => s.threads[id].byKey[k].text);

describe('chat reducer', () => {
  it('keeps messages newest first, whatever order they arrive in', () => {
    let s = setup();
    const a = msg({ text: 'first', createdAt: '2026-12-14T10:00:01.000Z' });
    const b = msg({ text: 'second', createdAt: '2026-12-14T10:00:02.000Z' });
    const c = msg({ text: 'third', createdAt: '2026-12-14T10:00:03.000Z' });
    for (const m of [b, c, a]) s = reducer(s, chatActions.messageReceived(m));
    expect(texts(s)).toEqual(['third', 'second', 'first']);
  });

  it('replaces the optimistic message with the server copy: no duplicate, re-sorted by server time', () => {
    let s = setup();
    s = reducer(s, chatActions.messageReceived(msg({ text: 'theirs', createdAt: '2026-12-14T10:00:05.000Z' })));
    const optimistic = msg({ id: null, clientId: 'mine-1', senderId: ME, text: 'mine', status: 'sending', createdAt: '2026-12-14T10:00:09.000Z' });
    s = reducer(s, chatActions.messageReceived(optimistic));
    expect(texts(s)).toEqual(['mine', 'theirs']);

    // The phone's clock was ahead; the server says it was actually sent earlier.
    s = reducer(s, chatActions.messageReceived({ ...optimistic, id: 'srv-x', status: 'sent', createdAt: '2026-12-14T10:00:01.000Z' }));
    expect(s.threads.c1.keys).toHaveLength(2);
    expect(texts(s)).toEqual(['theirs', 'mine']);
    expect(s.threads.c1.byKey['mine-1']).toMatchObject({ id: 'srv-x', status: 'sent' });
  });

  it('keeps the local photo while the server copy arrives', () => {
    let s = setup();
    const local = msg({ id: null, clientId: 'p', senderId: ME, type: 'image', status: 'sending', localUri: 'file:///photo.jpg' });
    s = reducer(s, chatActions.messageReceived(local));
    s = reducer(s, chatActions.messageReceived({ ...local, id: 'srv-p', status: 'sent', localUri: undefined, image: { url: '/uploads/p.jpg', width: 1, height: 1 } }));
    // localUri is still known, so the bubble doesn't flicker while the remote image downloads.
    expect(s.threads.c1.byKey.p.image?.url).toBe('/uploads/p.jpg');
  });

  it('counts unread only for messages from others in chats that are not open', () => {
    let s = setup();
    s = reducer(s, chatActions.messageReceived(msg()));
    s = reducer(s, chatActions.messageReceived(msg({ senderId: ME })));
    expect(s.conversations.c1.unreadCount).toBe(1);

    s = reducer(s, chatActions.activeConversationChanged('c1'));
    expect(s.conversations.c1.unreadCount).toBe(0);
    s = reducer(s, chatActions.messageReceived(msg()));
    expect(s.conversations.c1.unreadCount).toBe(0);

    // The same message delivered twice (socket + API) only counts once.
    s = reducer(s, chatActions.activeConversationChanged(null));
    const dup = msg();
    s = reducer(s, chatActions.messageReceived(dup));
    s = reducer(s, chatActions.messageReceived(dup));
    expect(s.conversations.c1.unreadCount).toBe(1);
  });

  it('moves a chat to the top of the list when a message arrives', () => {
    let s = setup();
    expect(sortConversations(s.conversations).map((c) => c.id)).toEqual(['c2', 'c1']);
    s = reducer(s, chatActions.messageReceived(msg({ createdAt: '2026-12-14T11:00:00.000Z', text: 'new!' })));
    expect(sortConversations(s.conversations).map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(s.conversations.c1.lastMessage).toMatchObject({ text: 'new!' });
  });

  it('read receipts tick only my sent messages up to the read time', () => {
    let s = setup();
    s = reducer(s, chatActions.messageReceived(msg({ clientId: 'old', senderId: ME, createdAt: '2026-12-14T10:00:00.000Z' })));
    s = reducer(s, chatActions.messageReceived(msg({ clientId: 'later', senderId: ME, createdAt: '2026-12-14T12:00:00.000Z' })));
    s = reducer(s, chatActions.messageReceived(msg({ clientId: 'pending', id: null, senderId: ME, status: 'sending', createdAt: '2026-12-14T10:30:00.000Z' })));
    s = reducer(s, chatActions.messageReceived(msg({ clientId: 'theirs', senderId: THEM, createdAt: '2026-12-14T10:10:00.000Z' })));

    s = reducer(s, chatActions.messagesRead({ conversationId: 'c1', readerId: THEM, readAt: '2026-12-14T11:00:00.000Z' }));
    const byKey = s.threads.c1.byKey;
    expect(byKey.old.readAt).toBe('2026-12-14T11:00:00.000Z');
    expect(byKey.later.readAt).toBeNull(); // sent after they read
    expect(byKey.pending.readAt).toBeNull(); // never reached the server
    expect(byKey.theirs.readAt).toBeNull(); // not mine
  });

  it('a late, stale copy never removes a read receipt', () => {
    let s = setup();
    const m = msg({ senderId: ME });
    s = reducer(s, chatActions.messageReceived(m));
    s = reducer(s, chatActions.messagesRead({ conversationId: 'c1', readerId: THEM, readAt: '2099-01-01T00:00:00.000Z' }));
    s = reducer(s, chatActions.messagesLoaded({ conversationId: 'c1', items: [{ ...m, readAt: null }], hasMore: false, older: false }));
    expect(s.threads.c1.byKey[m.clientId].readAt).not.toBeNull();
  });

  it('tracks pagination state for infinite scroll', () => {
    let s = setup();
    s = reducer(s, chatActions.messagesLoaded({ conversationId: 'c1', items: [msg(), msg()], hasMore: true, older: false }));
    s = reducer(s, chatActions.olderLoadingStarted('c1'));
    expect(s.threads.c1.loadingOlder).toBe(true);
    s = reducer(s, chatActions.messagesLoaded({ conversationId: 'c1', items: [msg()], hasMore: false, older: true }));
    expect(s.threads.c1).toMatchObject({ loadingOlder: false, hasMore: false });
    expect(s.threads.c1.keys).toHaveLength(3);

    // Refreshing the newest page later must not reset "hasMore" and re-trigger old pages.
    s = reducer(s, chatActions.messagesLoaded({ conversationId: 'c1', items: [msg()], hasMore: true, older: false }));
    expect(s.threads.c1.hasMore).toBe(false);
  });

  it('updates presence and clears typing when a message arrives', () => {
    let s = setup();
    s = reducer(s, chatActions.presenceChanged({ userId: `${THEM}-c1`, online: true, lastSeen: '2026-12-14T10:00:00.000Z' }));
    expect(s.conversations.c1.otherUser.online).toBe(true);
    expect(s.conversations.c2.otherUser.online).toBe(false);

    s = reducer(s, chatActions.typingChanged({ conversationId: 'c1', typing: true }));
    s = reducer(s, chatActions.messageReceived(msg()));
    expect(s.typing.c1).toBe(false);
  });
});
