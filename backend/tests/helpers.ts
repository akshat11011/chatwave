import request from 'supertest';
import { randomUUID } from 'crypto';
import { createApp } from '../src/app';

export const app = createApp();
export const api = () => request(app);

let counter = 0;

export async function signUp(name = 'Test User') {
  counter += 1;
  const email = `user${counter}-${Date.now()}@test.dev`;
  const res = await api().post('/api/auth/register').send({ name, email, password: 'secret123' }).expect(201);
  const token: string = res.body.token;
  const auth = { Authorization: `Bearer ${token}` };
  return {
    token,
    email,
    id: res.body.user.id as string,
    get: (url: string) => api().get(url).set(auth),
    post: (url: string, body?: object) => api().post(url).set(auth).send(body),
    upload: (url: string) => api().post(url).set(auth),
  };
}

type User = Awaited<ReturnType<typeof signUp>>;

/** Two users with a conversation between them. */
export async function chatPair() {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const conv = await alice.post('/api/conversations', { userId: bob.id }).expect(200);
  return { alice, bob, convId: conv.body.id as string };
}

export const send = (u: User, convId: string, text: string, extra: object = {}) =>
  u.post(`/api/conversations/${convId}/messages`, { clientId: randomUUID(), type: 'text', text, ...extra });

export const uuid = () => randomUUID();
