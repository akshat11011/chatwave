import { buildChatItems, dayLabel, initials, lastSeenLabel } from '../lib/format';
import type { Message } from '../types';

const NOW = new Date(2026, 11, 14, 15, 0); // Mon 14 Dec 2026, 3 pm local time

const m = (clientId: string, senderId: string, d: Date): Message => ({
  id: clientId, clientId, conversationId: 'c', senderId, type: 'text', text: clientId, image: null,
  replyTo: null, readAt: null, createdAt: d.toISOString(), status: 'sent',
});

describe('buildChatItems (rows for the inverted chat list)', () => {
  it('adds a day separator above each day and groups runs from the same sender', () => {
    // newest first, as the store keeps them
    const msgs = [
      m('t3', 'me', new Date(2026, 11, 14, 10, 2)),
      m('t2', 'them', new Date(2026, 11, 14, 10, 1)),
      m('t1', 'them', new Date(2026, 11, 14, 10, 0)),
      m('y1', 'them', new Date(2026, 11, 13, 20, 0)),
    ];
    const rows = buildChatItems(msgs, NOW).map((r) => (r.kind === 'day' ? `[${r.label}]` : `${r.key}${r.firstInGroup ? '*' : ''}`));
    // Inverted list: this array is rendered bottom → top.
    expect(rows).toEqual(['t3*', 't2', 't1*', '[Today]', 'y1*', '[Yesterday]']);
  });

  it('handles an empty chat', () => {
    expect(buildChatItems([], NOW)).toEqual([]);
  });
});

describe('labels', () => {
  it('dayLabel', () => {
    expect(dayLabel(new Date(2026, 11, 14, 1).toISOString(), NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 13, 23).toISOString(), NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 11, 10).toISOString(), NOW)).toBe('Thursday');
  });

  it('lastSeenLabel', () => {
    expect(lastSeenLabel(true, '', NOW)).toBe('online');
    expect(lastSeenLabel(false, new Date(NOW.getTime() - 20_000).toISOString(), NOW)).toBe('last seen just now');
    expect(lastSeenLabel(false, new Date(NOW.getTime() - 5 * 60_000).toISOString(), NOW)).toBe('last seen 5 min ago');
    expect(lastSeenLabel(false, new Date(2026, 11, 13, 9).toISOString(), NOW)).toMatch(/^last seen yesterday at/);
  });

  it('initials', () => {
    expect(initials('Akshat Kumar Singh')).toBe('AK');
    expect(initials('  meera ')).toBe('M');
  });
});
