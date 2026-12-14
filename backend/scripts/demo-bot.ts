/**
 * Demo bot: a second user so you can try ChatWave with only one phone.
 *
 *   npm run bot
 *
 * It logs in as "Demo Bot" (bot@chatwave.dev), stays online, and when you message it:
 * marks your message read (✓✓), shows "typing…", then replies (quoting you sometimes).
 * In the app, tap "New chat" and search for "bot".
 */
import { randomUUID } from 'crypto';
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 4100}`;
const EMAIL = 'bot@chatwave.dev';
const PASSWORD = 'demo-bot-password';

const REPLIES = [
  'Hey! 👋 This reply came over a WebSocket.',
  'Nice! Try swiping one of my messages to the right to reply to it.',
  'Turn on airplane mode, send me something, then turn it off: it will deliver itself.',
  'Send me a photo 📷',
  'Did you see the typing dots? Those are Reanimated animations on the UI thread.',
  'Scroll up in a long chat: older messages load page by page (cursor pagination).',
];

async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const res = await fetch(`${API}/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.message ?? res.statusText), { status: res.status });
  return body as T;
}

async function login(): Promise<{ token: string; user: { id: string } }> {
  try {
    return await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
  } catch {
    return api('/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Demo Bot', email: EMAIL, password: PASSWORD }) });
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { token, user } = await login();
  const socket = io(API, { auth: { token }, transports: ['websocket'] });
  let n = 0;

  socket.on('connect', () => console.log(`[bot] online as Demo Bot (${EMAIL}) on ${API}`));
  socket.on('connect_error', (e) => console.error('[bot] connection failed:', e.message));

  socket.on('message:new', async (m: { id: string; conversationId: string; senderId: string; type: string; text: string }) => {
    if (m.senderId === user.id) return; // my own message echoed back
    console.log(`[bot] got ${m.type}: ${m.text || '(photo)'}`);

    await sleep(600);
    await api(`/conversations/${m.conversationId}/read`, { method: 'POST', token });

    socket.emit('typing', { conversationId: m.conversationId, typing: true });
    await sleep(1500);
    socket.emit('typing', { conversationId: m.conversationId, typing: false });

    const text = m.type === 'image' ? 'Great photo! 📸 It was uploaded, then sent as a message.' : REPLIES[n++ % REPLIES.length];
    await api(`/conversations/${m.conversationId}/messages`, {
      method: 'POST',
      token,
      body: JSON.stringify({ clientId: randomUUID(), type: 'text', text, replyToId: n % 3 === 0 ? m.id : undefined }),
    });
  });
}

main().catch((err) => {
  console.error('[bot] failed:', err.message);
  process.exit(1);
});
