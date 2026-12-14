import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { app, chatPair, send } from './helpers';
import { closeSocket, initSocket } from '../src/socket';

// A real HTTP + Socket.io server on a random port, with real socket clients.
let server: http.Server;
let url = '';
const clients: Socket[] = [];

beforeAll(async () => {
  server = http.createServer(app);
  initSocket(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  clients.forEach((c) => c.disconnect());
  closeSocket();
  await new Promise((resolve) => server.close(resolve));
});

async function client(token: string) {
  const s = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  clients.push(s);
  await new Promise<void>((resolve, reject) => {
    s.once('connect', () => resolve());
    s.once('connect_error', reject);
  });
  return s;
}

const next = <T>(s: Socket, event: string, ms = 2000) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (data: T) => {
      clearTimeout(t);
      resolve(data);
    });
  });

describe('realtime', () => {
  it('rejects sockets without a valid token', async () => {
    const s = connect(url, { auth: { token: 'nope' }, transports: ['websocket'], forceNew: true });
    clients.push(s);
    const err = await new Promise<Error>((resolve) => s.once('connect_error', resolve));
    expect(err.message).toBe('Invalid token');
  });

  it('delivers new messages to both people (and all their devices)', async () => {
    const { alice, bob, convId } = await chatPair();
    const bobPhone = await client(bob.token);
    const alicePhone = await client(alice.token);
    const aliceLaptop = await client(alice.token);

    const got = Promise.all([
      next<{ text: string }>(bobPhone, 'message:new'),
      next<{ text: string }>(alicePhone, 'message:new'),
      next<{ text: string }>(aliceLaptop, 'message:new'),
    ]);
    await send(alice, convId, 'hello in real time').expect(201);
    expect((await got).map((m) => m.text)).toEqual(Array(3).fill('hello in real time'));
  });

  it('forwards typing only to the other participant, and only for real members', async () => {
    const { alice, bob, convId } = await chatPair();
    const outsider = await chatPair();
    const a = await client(alice.token);
    const b = await client(bob.token);
    const eve = await client(outsider.alice.token);

    const typing = next<{ conversationId: string; userId: string; typing: boolean }>(b, 'typing');
    a.emit('typing', { conversationId: convId, typing: true });
    expect(await typing).toEqual({ conversationId: convId, userId: alice.id, typing: true });

    // An outsider can't spoof typing into someone else's chat.
    let leaked = false;
    b.once('typing', () => (leaked = true));
    eve.emit('typing', { conversationId: convId, typing: true });
    await new Promise((r) => setTimeout(r, 300));
    expect(leaked).toBe(false);
  });

  it('notifies the sender when their messages are read', async () => {
    const { alice, bob, convId } = await chatPair();
    const a = await client(alice.token);
    await send(alice, convId, 'did you see this?').expect(201);

    const read = next<{ conversationId: string; readerId: string }>(a, 'message:read');
    await bob.post(`/api/conversations/${convId}/read`).expect(200);
    expect(await read).toMatchObject({ conversationId: convId, readerId: bob.id });
  });

  it('broadcasts presence to contacts when someone comes online and goes offline', async () => {
    const { alice, bob } = await chatPair();
    const a = await client(alice.token);

    const cameOnline = next<{ userId: string; online: boolean }>(a, 'presence');
    const b = await client(bob.token);
    expect(await cameOnline).toMatchObject({ userId: bob.id, online: true });

    const list = await alice.get('/api/conversations');
    expect(list.body.items[0].otherUser.online).toBe(true);

    const wentOffline = next<{ userId: string; online: boolean }>(a, 'presence');
    b.disconnect();
    expect(await wentOffline).toMatchObject({ userId: bob.id, online: false });
  });
});
