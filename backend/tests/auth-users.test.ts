import { describe, expect, it } from 'vitest';
import { api, signUp } from './helpers';

describe('auth', () => {
  it('registers without leaking the password hash', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Meera', email: 'Meera@Test.dev', password: 'secret123' }).expect(201);
    expect(res.body.user).toMatchObject({ name: 'Meera', email: 'meera@test.dev', avatarColor: expect.stringMatching(/^#/) });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('logs in, and gives one message for wrong password and unknown email', async () => {
    const u = await signUp();
    await api().post('/api/auth/login').send({ email: u.email, password: 'secret123' }).expect(200);
    const wrong = await api().post('/api/auth/login').send({ email: u.email, password: 'x' }).expect(401);
    const unknown = await api().post('/api/auth/login').send({ email: 'nobody@test.dev', password: 'x' }).expect(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('requires a token', async () => {
    await api().get('/api/conversations').expect(401);
  });
});

describe('user search', () => {
  it('finds others by name or email, never yourself', async () => {
    const me = await signUp('Priya Sharma');
    await signUp('Priyanka Rao');
    await signUp('Rahul');
    const res = await me.get('/api/users/search?q=priy').expect(200);
    expect(res.body.items.map((u: { name: string }) => u.name)).toEqual(['Priyanka Rao']);
    expect(res.body.items[0]).toMatchObject({ online: false });
  });

  it('treats regex characters literally', async () => {
    const me = await signUp();
    const res = await me.get(`/api/users/search?q=${encodeURIComponent('.*')}`).expect(200);
    expect(res.body.items).toEqual([]);
  });
});
