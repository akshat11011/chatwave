import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore, signedIn } from '@/store';
import { chatActions } from '@/store/chatSlice';
import { __pending, sendImage, sendText, flushPending } from '@/store/actions';
import { ApiError, request } from '@/lib/api';
import type { ServerMessage } from '@/types';

// Real Redux store + real thunks; only the network and the socket are faked.
vi.mock('@/lib/api', async (orig) => ({ ...(await orig<typeof import('@/lib/api')>()), request: vi.fn() }));
vi.mock('@/lib/realtime', () => ({ connectRealtime: vi.fn(), disconnectRealtime: vi.fn(), emitTyping: vi.fn() }));

const mockRequest = vi.mocked(request);

function setup() {
  const store = makeStore();
  store.dispatch(signedIn({ token: 'tok', user: { id: 'me', name: 'Me', email: 'me@x.dev', avatarColor: '#000', lastSeen: '' } }));
  store.dispatch(chatActions.sessionStarted('me'));
  return store;
}
const thread = (store: ReturnType<typeof setup>) => store.getState().chat.threads.conv;

/** Fake server: echoes the message back as saved. */
function serverSaves(path: string, body: Record<string, unknown>): ServerMessage {
  return {
    id: `srv-${body.clientId}`,
    clientId: body.clientId as string,
    conversationId: path.split('/')[2],
    senderId: 'me',
    type: body.type as 'text' | 'image',
    text: body.text as string,
    image: (body.image as ServerMessage['image']) ?? null,
    replyTo: null,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
}

beforeEach(() => {
  mockRequest.mockReset();
  __pending.clear();
});

describe('sending messages', () => {
  it('shows the message instantly, then confirms it with the server id (no duplicate)', async () => {
    const store = setup();
    let resolve!: (v: unknown) => void;
    mockRequest.mockImplementationOnce(() => new Promise((r) => (resolve = r)));

    const sending = store.dispatch(sendText('conv', '  hello  '));
    expect(Object.values(thread(store).byKey)[0]).toMatchObject({ text: 'hello', status: 'sending', id: null });

    const [path, opts] = mockRequest.mock.calls[0];
    resolve(serverSaves(path, opts!.body as Record<string, unknown>));
    await sending;
    expect(thread(store).keys).toHaveLength(1);
    expect(Object.values(thread(store).byKey)[0]).toMatchObject({ status: 'sent', id: expect.stringMatching(/^srv-/) });
  });

  it('offline: keeps messages waiting and sends them in order when the connection returns', async () => {
    const store = setup();
    mockRequest.mockRejectedValue(new ApiError(0, 'offline'));
    await store.dispatch(sendText('conv', 'one'));
    await store.dispatch(sendText('conv', 'two'));
    expect(__pending.size).toBe(2);

    mockRequest.mockReset();
    mockRequest.mockImplementation(async (path, opts) => serverSaves(path, opts!.body as Record<string, unknown>));
    await store.dispatch(flushPending());

    expect(mockRequest.mock.calls.map(([, o]) => (o!.body as { text: string }).text)).toEqual(['one', 'two']);
    expect(Object.values(thread(store).byKey).every((m) => m.status === 'sent')).toBe(true);
    expect(__pending.size).toBe(0);
  });

  it('retries reuse the same clientId, so the server can de-duplicate', async () => {
    const store = setup();
    mockRequest.mockRejectedValueOnce(new ApiError(503, 'busy'));
    await store.dispatch(sendText('conv', 'hi'));
    mockRequest.mockImplementation(async (path, opts) => serverSaves(path, opts!.body as Record<string, unknown>));
    await store.dispatch(flushPending());

    const ids = mockRequest.mock.calls.map(([, o]) => (o!.body as { clientId: string }).clientId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('a message the server rejects (4xx) is marked failed, not retried forever', async () => {
    const store = setup();
    mockRequest.mockRejectedValueOnce(new ApiError(400, 'too long'));
    await store.dispatch(sendText('conv', 'bad'));
    expect(Object.values(thread(store).byKey)[0].status).toBe('failed');
    expect(__pending.size).toBe(0);
  });

  it('photos are uploaded once; a retry after a dropped send reuses the uploaded URL', async () => {
    const store = setup();
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 800, height: 600, close() {} })) as unknown as typeof createImageBitmap;
    URL.createObjectURL = vi.fn(() => 'blob:preview');

    mockRequest
      .mockResolvedValueOnce({ url: '/uploads/x.png' }) // upload OK
      .mockRejectedValueOnce(new ApiError(0, 'dropped')); // then the send fails
    await store.dispatch(sendImage('conv', new File(['img'], 'x.png', { type: 'image/png' })));
    expect(Object.values(thread(store).byKey)[0]).toMatchObject({ status: 'sending', localUri: 'blob:preview' });

    mockRequest.mockImplementation(async (path, opts) => serverSaves(path, opts!.body as Record<string, unknown>));
    await store.dispatch(flushPending());

    const uploads = mockRequest.mock.calls.filter(([p]) => p === '/uploads');
    expect(uploads).toHaveLength(1);
    const lastBody = mockRequest.mock.lastCall![1]!.body as { image: unknown };
    expect(lastBody.image).toEqual({ url: '/uploads/x.png', width: 800, height: 600 });
  });
});
