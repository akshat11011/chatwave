import type { User } from '@/types';

/**
 * The session lives in localStorage (token + user).
 *
 * We also set a small `cw_session=1` cookie. It holds NO token: it only tells the Next.js
 * proxy (src/proxy.ts) "this browser is probably logged in", so it can redirect before the
 * page loads. The real check is still the API rejecting a missing or expired token.
 */
const KEY = 'chatwave.session';
export const SESSION_COOKIE = 'cw_session';

export interface Session {
  token: string;
  user: User;
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  localStorage.setItem(KEY, JSON.stringify(s));
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${SESSION_COOKIE}=1; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax${secure}`;
}

export function clearSession() {
  localStorage.removeItem(KEY);
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
