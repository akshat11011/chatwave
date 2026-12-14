import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Composer } from '@/components/Composer';
import { MessageBubble } from '@/components/MessageBubble';
import { emitTyping } from '@/lib/realtime';
import type { Message } from '@/types';

vi.mock('@/lib/realtime', () => ({ emitTyping: vi.fn() }));

function setupComposer(overrides: Partial<React.ComponentProps<typeof Composer>> = {}) {
  const props = {
    conversationId: 'c1',
    replyTo: null,
    replyAuthor: '',
    onCancelReply: vi.fn(),
    onSendText: vi.fn(),
    onSendImage: vi.fn(),
    ...overrides,
  };
  render(<Composer {...props} />);
  return { props, user: userEvent.setup() };
}

describe('Composer', () => {
  beforeEach(() => vi.mocked(emitTyping).mockClear());

  it('Enter sends the trimmed text and clears the box', async () => {
    const { props, user } = setupComposer();
    const box = screen.getByRole('textbox', { name: 'Message' });
    await user.type(box, '  hello  {Enter}');
    expect(props.onSendText).toHaveBeenCalledWith('hello');
    expect(box).toHaveValue('');
  });

  it('Shift+Enter makes a new line instead of sending', async () => {
    const { props, user } = setupComposer();
    const box = screen.getByRole('textbox', { name: 'Message' });
    await user.type(box, 'line 1{Shift>}{Enter}{/Shift}line 2');
    expect(props.onSendText).not.toHaveBeenCalled();
    expect(box).toHaveValue('line 1\nline 2');
  });

  it("doesn't send empty messages", async () => {
    const { props, user } = setupComposer();
    await user.type(screen.getByRole('textbox', { name: 'Message' }), '   {Enter}');
    expect(props.onSendText).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('tells the other person once that I started typing, then that I stopped when I send', async () => {
    const { user } = setupComposer();
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hey{Enter}');
    expect(vi.mocked(emitTyping).mock.calls).toEqual([
      ['c1', true],
      ['c1', false],
    ]);
  });

  it('rejects files that are not images, with a clear message', async () => {
    const { props } = setupComposer();
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(screen.getByTestId('file-input'), new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Only JPEG, PNG, WebP or GIF');
    expect(props.onSendImage).not.toHaveBeenCalled();
  });

  it('sends a valid image', async () => {
    const { props, user } = setupComposer();
    const photo = new File(['img'], 'cat.png', { type: 'image/png' });
    await user.upload(screen.getByTestId('file-input'), photo);
    expect(props.onSendImage).toHaveBeenCalledWith(photo);
  });

  it('shows who I am replying to, and Escape cancels it', async () => {
    const reply = msg({ text: 'original message' });
    const { props, user } = setupComposer({ replyTo: reply, replyAuthor: 'Riya' });
    expect(screen.getByText('Replying to Riya')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(props.onCancelReply).toHaveBeenCalled();
  });
});

const msg = (o: Partial<Message> = {}): Message => ({
  id: 'srv-1',
  clientId: 'c-1',
  conversationId: 'c1',
  senderId: 'me',
  type: 'text',
  text: 'hi',
  image: null,
  replyTo: null,
  readAt: null,
  createdAt: '2026-12-14T10:00:00.000Z',
  status: 'sent',
  ...o,
});

function bubble(m: Message, mine = true) {
  const handlers = { onReply: vi.fn(), onRetry: vi.fn(), onRemove: vi.fn() };
  render(<MessageBubble message={m} mine={mine} firstInGroup animate={false} {...handlers} />);
  return handlers;
}

describe('MessageBubble ticks', () => {
  it.each([
    [{ status: 'sending' as const, id: null }, 'sending'],
    [{ status: 'sent' as const }, 'sent'],
    [{ status: 'sent' as const, readAt: '2026-12-14T10:01:00.000Z' }, 'read'],
    [{ status: 'failed' as const, id: null }, 'not sent'],
  ])('%o shows "%s"', (o, label) => {
    bubble(msg(o));
    expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  it("doesn't show ticks on the other person's messages", () => {
    bubble(msg(), false);
    expect(screen.queryByLabelText('sent')).toBeNull();
  });
});

describe('MessageBubble actions', () => {
  it('a failed text message can be retried or removed', async () => {
    const m = msg({ status: 'failed', id: null });
    const h = bubble(m);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(h.onRetry).toHaveBeenCalledWith(m);
    expect(h.onRemove).toHaveBeenCalledWith(m);
  });

  it('only saved messages can be replied to', async () => {
    bubble(msg({ id: null, status: 'sending' }));
    expect(screen.queryByRole('button', { name: 'Reply' })).toBeNull();
  });
});
