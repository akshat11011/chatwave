import { describe, expect, it } from 'vitest';
import { decide } from '@/proxy';
import { safeNext } from '@/components/AuthForm';

const URL_BASE = 'https://chatwave.example';
const location = (res: Response) => res.headers.get('location');

describe('proxy: optimistic auth redirects', () => {
  it('sends logged-out visitors from the app to login, remembering where they were going', () => {
    const res = decide('/chats/abc', '?x=1', false, `${URL_BASE}/chats/abc?x=1`);
    expect(res.status).toBe(307);
    expect(location(res)).toBe(`${URL_BASE}/login?next=%2Fchats%2Fabc%3Fx%3D1`);
  });

  it('lets logged-in users into the app', () => {
    expect(location(decide('/chats', '', true, `${URL_BASE}/chats`))).toBeNull();
  });

  it('skips the login page when already logged in', () => {
    expect(location(decide('/login', '', true, `${URL_BASE}/login`))).toBe(`${URL_BASE}/chats`);
    expect(location(decide('/register', '', true, `${URL_BASE}/register`))).toBe(`${URL_BASE}/chats`);
  });

  it('does not touch public pages', () => {
    expect(location(decide('/', '', false, `${URL_BASE}/`))).toBeNull();
    expect(location(decide('/chatsfoo', '', false, `${URL_BASE}/chatsfoo`))).toBeNull();
  });
});

describe('safeNext: no open redirects after login', () => {
  it('allows paths on this site', () => {
    expect(safeNext('/chats/abc')).toBe('/chats/abc');
  });
  it('rejects other sites and junk', () => {
    expect(safeNext('https://evil.example')).toBe('/chats');
    expect(safeNext('//evil.example')).toBe('/chats');
    expect(safeNext(null)).toBe('/chats');
  });
});
