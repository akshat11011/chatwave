import { describe, expect, it } from 'vitest';
import { chatPair, send, signUp, uuid } from './helpers';

describe('conversations', () => {
  it('opening a chat twice (from either side) returns the same conversation', async () => {
    const { alice, bob, convId } = await chatPair();
    const again = await alice.post('/api/conversations', { userId: bob.id }).expect(200);
    const fromBob = await bob.post('/api/conversations', { userId: alice.id }).expect(200);
    expect(again.body.id).toBe(convId);
    expect(fromBob.body.id).toBe(convId);
    expect(fromBob.body.otherUser.name).toBe('Alice');
  });

  it('survives two simultaneous "new chat" requests', async () => {
    const a = await signUp('Anu');
    const b = await signUp('Ben');
    const [r1, r2] = await Promise.all([
      a.post('/api/conversations', { userId: b.id }),
      b.post('/api/conversations', { userId: a.id }),
    ]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(r1.body.id).toBe(r2.body.id);
  });

  it("can't chat with yourself or a missing user", async () => {
    const a = await signUp();
    await a.post('/api/conversations', { userId: a.id }).expect(400);
    await a.post('/api/conversations', { userId: '0123456789abcdef01234567' }).expect(404);
  });

  it('lists chats newest first with last message and unread count', async () => {
    const { alice, bob, convId } = await chatPair();
    const carol = await signUp('Carol');
    const other = await alice.post('/api/conversations', { userId: carol.id }).expect(200);
    await send(carol, other.body.id, 'hi from carol').expect(201);
    await send(bob, convId, 'hey alice').expect(201);
    await send(bob, convId, 'you there?').expect(201);

    const list = await alice.get('/api/conversations').expect(200);
    expect(list.body.items.map((c: { otherUser: { name: string } }) => c.otherUser.name)).toEqual(['Bob', 'Carol']);
    expect(list.body.items[0]).toMatchObject({ unreadCount: 2, lastMessage: { text: 'you there?', senderId: bob.id } });

    // Bob sent them, so Bob has nothing unread.
    const bobList = await bob.get('/api/conversations').expect(200);
    expect(bobList.body.items[0].unreadCount).toBe(0);
  });

  it("hides other people's chats (404, not 403)", async () => {
    const { convId } = await chatPair();
    const eve = await signUp('Eve');
    await eve.get(`/api/conversations/${convId}`).expect(404);
    await eve.get(`/api/conversations/${convId}/messages`).expect(404);
    await send(eve, convId, 'sneaky').expect(404);
  });
});

describe('messages', () => {
  it('sends and validates messages', async () => {
    const { alice, convId } = await chatPair();
    const ok = await send(alice, convId, '  hello  ').expect(201);
    expect(ok.body).toMatchObject({ text: 'hello', type: 'text', senderId: alice.id, readAt: null, replyTo: null });

    await send(alice, convId, '   ').expect(400); // empty text
    await alice.post(`/api/conversations/${convId}/messages`, { clientId: uuid(), type: 'image' }).expect(400); // no image
    await alice
      .post(`/api/conversations/${convId}/messages`, { clientId: uuid(), type: 'image', image: { url: 'https://evil.com/x.png', width: 1, height: 1 } })
      .expect(400); // images must be uploaded to our server first
  });

  it('is idempotent: retrying with the same clientId does not duplicate', async () => {
    const { alice, convId } = await chatPair();
    const clientId = uuid();
    const body = { clientId, type: 'text', text: 'sent twice by a flaky network' };
    const first = await alice.post(`/api/conversations/${convId}/messages`, body).expect(201);
    const retry = await alice.post(`/api/conversations/${convId}/messages`, body).expect(200);
    expect(retry.body.id).toBe(first.body.id);

    // Even two identical retries at exactly the same moment create only one message.
    const racing = { clientId: uuid(), type: 'text', text: 'double tap' };
    const [a, b] = await Promise.all([
      alice.post(`/api/conversations/${convId}/messages`, racing),
      alice.post(`/api/conversations/${convId}/messages`, racing),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);

    const msgs = await alice.get(`/api/conversations/${convId}/messages`).expect(200);
    expect(msgs.body.items).toHaveLength(2);
  });

  it('stores a reply preview, but only for messages in the same chat', async () => {
    const { alice, bob, convId } = await chatPair();
    const original = await send(bob, convId, 'Lunch at 1?').expect(201);
    const reply = await send(alice, convId, 'Yes!', { replyToId: original.body.id }).expect(201);
    expect(reply.body.replyTo).toEqual({ messageId: original.body.id, text: 'Lunch at 1?', type: 'text', senderId: bob.id });

    const other = await chatPair();
    const foreign = await send(other.alice, other.convId, 'secret').expect(201);
    await send(alice, convId, 'leak?', { replyToId: foreign.body.id }).expect(400);
  });

  it('paginates with a cursor, newest first, without gaps or duplicates', async () => {
    const { alice, convId } = await chatPair();
    for (let i = 1; i <= 7; i++) await send(alice, convId, `m${i}`).expect(201);

    const texts = (r: { body: { items: { text: string }[] } }) => r.body.items.map((m) => m.text);
    const p1 = await alice.get(`/api/conversations/${convId}/messages?limit=3`).expect(200);
    expect(texts(p1)).toEqual(['m7', 'm6', 'm5']);
    expect(p1.body.hasMore).toBe(true);

    // A new message arriving between pages must not shift the next page.
    await send(alice, convId, 'm8').expect(201);

    const p2 = await alice.get(`/api/conversations/${convId}/messages?limit=3&before=${p1.body.items[2].id}`).expect(200);
    expect(texts(p2)).toEqual(['m4', 'm3', 'm2']);
    const p3 = await alice.get(`/api/conversations/${convId}/messages?limit=3&before=${p2.body.items[2].id}`).expect(200);
    expect(texts(p3)).toEqual(['m1']);
    expect(p3.body.hasMore).toBe(false);
  });

  it('read receipts: marks only the other person\'s messages as read', async () => {
    const { alice, bob, convId } = await chatPair();
    await send(alice, convId, 'from alice').expect(201);
    await send(bob, convId, 'from bob 1').expect(201);
    await send(bob, convId, 'from bob 2').expect(201);

    const r = await alice.post(`/api/conversations/${convId}/read`).expect(200);
    expect(r.body.updated).toBe(2);
    expect((await alice.post(`/api/conversations/${convId}/read`).expect(200)).body.updated).toBe(0);

    const msgs = await bob.get(`/api/conversations/${convId}/messages`).expect(200);
    const byText = Object.fromEntries(msgs.body.items.map((m: { text: string; readAt: string | null }) => [m.text, m.readAt]));
    expect(byText['from bob 1']).not.toBeNull();
    expect(byText['from alice']).toBeNull();
    expect((await alice.get('/api/conversations')).body.items[0].unreadCount).toBe(0);
  });
});

describe('image uploads', () => {
  const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

  it('uploads an image and sends it as a message', async () => {
    const { alice, convId } = await chatPair();
    const up = await alice.upload('/api/uploads').attach('image', PNG, { filename: '../../evil.png', contentType: 'image/png' }).expect(201);
    expect(up.body.url).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/); // random name, never the user's
    const msg = await alice
      .post(`/api/conversations/${convId}/messages`, { clientId: uuid(), type: 'image', image: { url: up.body.url, width: 1, height: 1 } })
      .expect(201);
    expect(msg.body.image.url).toBe(up.body.url);
    const list = await alice.get('/api/conversations');
    expect(list.body.items[0].lastMessage.text).toBe('📷 Photo');
  });

  it('rejects non-images and unauthenticated uploads', async () => {
    const { alice } = await chatPair();
    await alice.upload('/api/uploads').attach('image', Buffer.from('hello'), { filename: 'a.txt', contentType: 'text/plain' }).expect(400);
    await alice.upload('/api/uploads').expect(400);
  });
});
