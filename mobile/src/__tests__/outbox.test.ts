import * as outbox from '../sync/outbox';
import { request, ApiError } from '../lib/api';

// In-memory stand-in for on-device storage.
const disk: Record<string, string> = {};
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => disk[k] ?? null),
    setItem: jest.fn(async (k: string, v: string) => void (disk[k] = v)),
  },
}));
jest.mock('../lib/api', () => {
  const actual = jest.requireActual('../lib/api');
  return { ...actual, request: jest.fn() };
});
jest.mock('../lib/config', () => ({ API_URL: 'http://test' }));

const mockRequest = request as jest.MockedFunction<typeof request>;
const mockUpload = jest.fn();
jest.mock('expo-file-system', () => ({
  UploadType: { MULTIPART: 1 },
  File: jest.fn().mockImplementation(() => ({ upload: mockUpload })),
}));

const textItem = (clientId = 'c1'): outbox.OutboxItem => ({
  clientId, conversationId: 'conv', type: 'text', text: 'hi', createdAt: '2026-12-14T10:00:00.000Z',
});
const imageItem = (): outbox.OutboxItem => ({
  clientId: 'img', conversationId: 'conv', type: 'image', text: '', createdAt: '2026-12-14T10:00:00.000Z',
  localImage: { uri: 'file:///p.jpg', width: 800.4, height: 600, mimeType: 'image/jpeg' },
});

beforeEach(() => {
  for (const k of Object.keys(disk)) delete disk[k];
  outbox.__resetOutboxCache();
  jest.clearAllMocks();
});

it('survives an app restart (persisted to storage)', async () => {
  await outbox.enqueue(textItem('a'));
  await outbox.enqueue(textItem('b'));
  outbox.__resetOutboxCache(); // simulate a fresh app launch
  expect((await outbox.getOutbox()).map((i) => i.clientId)).toEqual(['a', 'b']);
});

it('sent: removes the item and returns the server message', async () => {
  await outbox.enqueue(textItem());
  mockRequest.mockResolvedValueOnce({ id: 'srv-1', clientId: 'c1' });
  const r = await outbox.deliver('tok', textItem());
  expect(r).toEqual({ kind: 'sent', message: { id: 'srv-1', clientId: 'c1' } });
  expect(mockRequest).toHaveBeenCalledWith('/conversations/conv/messages', expect.objectContaining({
    method: 'POST', body: expect.objectContaining({ clientId: 'c1', type: 'text', text: 'hi' }),
  }));
  expect(await outbox.getOutbox()).toEqual([]);
});

it('offline: keeps the item for later', async () => {
  await outbox.enqueue(textItem());
  mockRequest.mockRejectedValueOnce(new ApiError(0, 'no connection'));
  expect(await outbox.deliver('tok', textItem())).toEqual({ kind: 'retry-later' });
  expect(await outbox.getOutbox()).toHaveLength(1);
});

it('server error (5xx) is temporary: retry later', async () => {
  mockRequest.mockRejectedValueOnce(new ApiError(503, 'busy'));
  expect(await outbox.deliver('tok', textItem())).toEqual({ kind: 'retry-later' });
});

it('validation error (4xx) is permanent: rejected', async () => {
  mockRequest.mockRejectedValueOnce(new ApiError(400, 'too long'));
  expect(await outbox.deliver('tok', textItem())).toEqual({ kind: 'rejected', reason: 'too long' });
});

it('expired login (401) is passed up so the app can log out', async () => {
  mockRequest.mockRejectedValueOnce(new ApiError(401, 'expired'));
  await expect(outbox.deliver('tok', textItem())).rejects.toThrow('expired');
});

it('photos: uploads once, and a retry reuses the uploaded URL', async () => {
  await outbox.enqueue(imageItem());
  mockUpload.mockResolvedValueOnce({ status: 201, body: JSON.stringify({ url: '/uploads/x.jpg' }), headers: {} });
  mockRequest.mockRejectedValueOnce(new ApiError(0, 'dropped after upload'));

  expect(await outbox.deliver('tok', imageItem())).toEqual({ kind: 'retry-later' });
  expect(mockUpload).toHaveBeenCalledTimes(1);

  // Second attempt: read the saved item (which now has uploadedUrl), and don't upload again.
  const [saved] = await outbox.getOutbox();
  expect(saved.uploadedUrl).toBe('/uploads/x.jpg');
  mockRequest.mockResolvedValueOnce({ id: 'srv-img' });
  expect((await outbox.deliver('tok', saved)).kind).toBe('sent');
  expect(mockUpload.mock.calls[0][0]).toBe('http://test/api/uploads');
  expect(mockUpload.mock.calls[0][1]).toMatchObject({ fieldName: 'image', mimeType: 'image/jpeg', headers: { Authorization: 'Bearer tok' } });
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockRequest).toHaveBeenLastCalledWith('/conversations/conv/messages', expect.objectContaining({
    body: expect.objectContaining({ image: { url: '/uploads/x.jpg', width: 800, height: 600 } }),
  }));
});

it('a rejected upload (e.g. wrong file type) is not retried forever', async () => {
  mockUpload.mockResolvedValueOnce({ status: 400, body: JSON.stringify({ message: 'Only images allowed' }), headers: {} });
  expect(await outbox.deliver('tok', imageItem())).toEqual({ kind: 'rejected', reason: 'Only images allowed' });
});

it('upload with no connection: retry later', async () => {
  mockUpload.mockRejectedValueOnce(new Error('network'));
  expect(await outbox.deliver('tok', imageItem())).toEqual({ kind: 'retry-later' });
});
