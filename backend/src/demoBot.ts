/**
 * Demo bot: a second user so ChatWave can be tried with only one phone.
 *
 * It runs inside the API process (see index.ts), so it's online whenever the server is.
 * It talks to the API exactly like a real app would: REST for actions, Socket.io for events.
 * When you message it, it marks your message read (✓✓), shows "typing…", then replies.
 * In the app: New chat → search "bot".
 *
 * The bot account has a random password nobody knows, so no one can log in as it.
 * Its token is signed directly by the server.
 */
import { randomBytes, randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { io } from 'socket.io-client';
import { UserModel } from './models/User';
import { signToken } from './utils/jwt';

export const BOT_EMAIL = 'bot@chatwave.dev';

const REPLIES = [
  'Hey! 👋 This reply came over a WebSocket.',
  'Nice! Try swiping one of my messages to the right to reply to it.',
  'Turn on airplane mode, send me something, then turn it off: it will deliver itself.',
  'Send me a photo 📷',
  'Did you see the typing dots? Those are Reanimated animations on the UI thread.',
  'Scroll up in a long chat: older messages load page by page (cursor pagination).',
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ensureBotUser(): Promise<string> {
  // A new random password on every start: nobody can log in as the bot,
  // even someone who registered this email first.
  const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
  const bot = await UserModel.findOneAndUpdate(
    { email: BOT_EMAIL },
    { $set: { name: 'Demo Bot', passwordHash }, $setOnInsert: { avatarColor: '#7C3AED' } },
    { upsert: true, returnDocument: 'after' },
  );
  return bot._id.toString();
}

export async function startDemoBot(apiUrl: string) {
  const botId = await ensureBotUser();
  const token = () => signToken(botId); // fresh token each time, so it never expires mid-run

  async function api(path: string, body?: unknown) {
    const res = await fetch(`${apiUrl}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${path} → ${res.status}`);
  }

  const socket = io(apiUrl, { auth: (cb) => cb({ token: token() }), transports: ['websocket'] });
  let n = 0;

  socket.on('connect', () => console.log('[bot] Demo Bot is online'));
  socket.on('connect_error', (e) => console.error('[bot] connection failed:', e.message));

  socket.on('message:new', async (m: { id: string; conversationId: string; senderId: string; type: string }) => {
    if (m.senderId === botId) return; // my own message echoed back
    try {
      await sleep(600);
      await api(`/conversations/${m.conversationId}/read`);
      socket.emit('typing', { conversationId: m.conversationId, typing: true });
      await sleep(1500);
      socket.emit('typing', { conversationId: m.conversationId, typing: false });
      const text = m.type === 'image' ? 'Great photo! 📸 It was uploaded, then sent as a message.' : REPLIES[n++ % REPLIES.length];
      await api(`/conversations/${m.conversationId}/messages`, {
        clientId: randomUUID(),
        type: 'text',
        text,
        replyToId: n % 3 === 0 ? m.id : undefined,
      });
    } catch (err) {
      console.error('[bot] reply failed:', err instanceof Error ? err.message : err);
    }
  });
}
