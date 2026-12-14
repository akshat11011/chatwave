import { makeStore, onlineChanged, signedIn } from '../store';
import { chatActions } from '../store/chatSlice';
import { flushOutbox, sendText } from '../store/actions';
import * as outbox from '../sync/outbox';

// Real Redux store + real thunks; only storage, network and sockets are faked.
jest.mock('../sync/outbox', () => {
  let items: { clientId: string; conversationId: string; text: string }[] = [];
  return {
    getOutbox: jest.fn(async () => [...items]),
    enqueue: jest.fn(async (i: (typeof items)[number]) => void items.push(i)),
    remove: jest.fn(async (id: string) => void (items = items.filter((i) => i.clientId !== id))),
    clearOutbox: jest.fn(async () => void (items = [])),
    deliver: jest.fn(),
  };
});
jest.mock('../sync/realtime', () => ({ connectRealtime: jest.fn(), disconnectRealtime: jest.fn(), emitTyping: jest.fn() }));
jest.mock('../lib/secure', () => ({}));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn() } }));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockUuid}` }));

const deliver = outbox.deliver as jest.MockedFunction<typeof outbox.deliver>;

function setup(online = true) {
  const store = makeStore();
  store.dispatch(signedIn({ token: 'tok', user: { id: 'me', name: 'Me', email: 'me@x.dev', avatarColor: '#000', lastSeen: '' } }));
  store.dispatch(chatActions.sessionStarted('me'));
  store.dispatch(onlineChanged(online));
  return store;
}

const thread = (store: ReturnType<typeof setup>) => store.getState().chat.threads.conv;

beforeEach(async () => {
  await outbox.clearOutbox();
  deliver.mockReset();
});

it('shows the message instantly, then marks it sent with the server id', async () => {
  const store = setup();
  deliver.mockImplementation(async (_t, item) => ({
    kind: 'sent',
    message: { id: 'srv-1', clientId: item.clientId, conversationId: 'conv', senderId: 'me', type: 'text', text: item.text, image: null, replyTo: null, readAt: null, createdAt: item.createdAt },
  }));

  const pending = store.dispatch(sendText('conv', '  hello  '));
  // Before the network call finishes, the bubble is already on screen.
  expect(Object.values(thread(store).byKey)[0]).toMatchObject({ text: 'hello', status: 'sending', id: null });

  await pending;
  expect(thread(store).keys).toHaveLength(1);
  expect(Object.values(thread(store).byKey)[0]).toMatchObject({ id: 'srv-1', status: 'sent' });
});

it('offline: keeps messages queued and sends them in order on reconnect', async () => {
  const store = setup(false);
  await store.dispatch(sendText('conv', 'one'));
  await store.dispatch(sendText('conv', 'two'));
  expect(deliver).not.toHaveBeenCalled();
  expect((await outbox.getOutbox()).map((i) => i.text)).toEqual(['one', 'two']);

  deliver.mockImplementation(async (_t, item) => {
    await outbox.remove(item.clientId);
    return { kind: 'sent', message: { id: `srv-${item.text}`, clientId: item.clientId, conversationId: 'conv', senderId: 'me', type: 'text', text: item.text, image: null, replyTo: null, readAt: null, createdAt: item.createdAt } };
  });
  store.dispatch(onlineChanged(true));
  await store.dispatch(flushOutbox());

  expect(deliver.mock.calls.map((c) => c[1].text)).toEqual(['one', 'two']);
  expect(Object.values(thread(store).byKey).every((m) => m.status === 'sent')).toBe(true);
});

it('stops at the first message that cannot get through (keeps order)', async () => {
  const store = setup(false);
  await store.dispatch(sendText('conv', 'one'));
  await store.dispatch(sendText('conv', 'two'));
  store.dispatch(onlineChanged(true));

  deliver.mockResolvedValue({ kind: 'retry-later' });
  await store.dispatch(flushOutbox());
  expect(deliver).toHaveBeenCalledTimes(1); // didn't try "two" before "one"
});

it('marks a rejected message as failed so the user can retry or remove it', async () => {
  const store = setup();
  deliver.mockResolvedValueOnce({ kind: 'rejected', reason: 'too long' });
  await store.dispatch(sendText('conv', 'bad'));
  expect(Object.values(thread(store).byKey)[0].status).toBe('failed');
  expect(await outbox.getOutbox()).toEqual([]);
});
