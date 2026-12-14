import type { Message } from '../types';

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** "Today", "Yesterday", weekday within a week, otherwise a date. */
export function dayLabel(iso: string, now = new Date()) {
  const diff = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return new Date(iso).toLocaleDateString('en-IN', { weekday: 'long' });
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Chats list timestamp: time today, "Yesterday", or a short date. */
export function listTime(iso: string, now = new Date()) {
  const label = dayLabel(iso, now);
  if (label === 'Today') return formatTime(iso);
  if (label === 'Yesterday') return label;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function lastSeenLabel(online: boolean, lastSeen: string, now = new Date()) {
  if (online) return 'online';
  const mins = Math.round((now.getTime() - new Date(lastSeen).getTime()) / 60_000);
  if (mins < 1) return 'last seen just now';
  if (mins < 60) return `last seen ${mins} min ago`;
  const label = dayLabel(lastSeen, now);
  if (label === 'Today' || label === 'Yesterday') return `last seen ${label.toLowerCase()} at ${formatTime(lastSeen)}`;
  return `last seen ${label}`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export type ChatItem =
  | { kind: 'message'; key: string; message: Message; firstInGroup: boolean }
  | { kind: 'day'; key: string; label: string };

/**
 * Turn messages (newest first) into rows for a bottom-anchored (flex-col-reverse) list:
 * adds a day separator above each day's first message, and marks the first message
 * of a run from the same sender (so only that bubble gets a "tail").
 */
export function buildChatItems(messages: Message[], now = new Date()): ChatItem[] {
  const items: ChatItem[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const older = messages[i + 1]; // the message shown ABOVE this one
    const sameDayAsOlder = older && startOfDay(new Date(older.createdAt)) === startOfDay(new Date(m.createdAt));
    const firstInGroup = !older || !sameDayAsOlder || older.senderId !== m.senderId;
    items.push({ kind: 'message', key: m.clientId, message: m, firstInGroup });
    if (!sameDayAsOlder) items.push({ kind: 'day', key: `day-${startOfDay(new Date(m.createdAt))}`, label: dayLabel(m.createdAt, now) });
  }
  return items;
}
