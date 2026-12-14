'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store';
import { chatActions } from '@/store/chatSlice';
import { discardMessage, loadMessages, markRead, retryMessage, sendImage, sendText } from '@/store/actions';
import { buildChatItems, lastSeenLabel } from '@/lib/format';
import { Avatar } from './Avatar';
import { Composer } from './Composer';
import { MessageBubble } from './MessageBubble';
import { TypingDots } from './TypingDots';
import type { Message } from '@/types';

export function ChatRoom() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const myId = useAppSelector((s) => s.auth.user?.id);
  const conv = useAppSelector((s) => s.chat.conversations[id]);
  const thread = useAppSelector((s) => s.chat.threads[id]);
  const typing = useAppSelector((s) => !!s.chat.typing[id]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [openedAt] = useState(() => new Date().toISOString()); // only messages newer than this animate in
  const scrollRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // This chat is "on screen": new messages count as read, not unread.
  useEffect(() => {
    dispatch(chatActions.activeConversationChanged(id));
    void dispatch(loadMessages(id)).then(() => dispatch(markRead(id)));
    const onVisible = () => document.visibilityState === 'visible' && void dispatch(markRead(id));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      dispatch(chatActions.activeConversationChanged(null));
    };
  }, [dispatch, id]);

  // Infinite scroll: when the top of the list comes into view, load the next older page.
  useEffect(() => {
    const el = topRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void dispatch(loadMessages(id, true)), {
      root: scrollRef.current,
      rootMargin: '200px 0px 0px 0px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [dispatch, id, thread?.loaded]);

  const messages = useMemo(() => (thread ? thread.keys.map((k) => thread.byKey[k]) : []), [thread]);
  const items = useMemo(() => buildChatItems(messages), [messages]);
  const other = conv?.otherUser;
  const authorName = useCallback((senderId: string) => (senderId === myId ? 'You' : (other?.name ?? '')), [myId, other?.name]);
  const onReply = useCallback((m: Message) => setReplyTo(m), []);
  const onRetry = useCallback((m: Message) => void dispatch(retryMessage(m)), [dispatch]);
  const onRemove = useCallback((m: Message) => void dispatch(discardMessage(m)), [dispatch]);

  const reply = replyTo?.id ? { messageId: replyTo.id, text: replyTo.text, type: replyTo.type, senderId: replyTo.senderId } : null;
  const scrollToBottom = () => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }); // flex-col-reverse: bottom = newest

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <Link href="/chats" className="rounded-lg px-2 py-1 text-xl md:hidden" aria-label="Back to chats">
          ←
        </Link>
        {other ? (
          <>
            <Avatar name={other.name} color={other.avatarColor} online={other.online} size="sm" />
            <div className="min-w-0">
              <div className="truncate font-semibold">{other.name}</div>
              <div className={`text-xs ${typing ? 'text-brand-600' : 'text-slate-500'}`}>{typing ? 'typing…' : lastSeenLabel(other.online, other.lastSeen)}</div>
            </div>
          </>
        ) : (
          <div className="h-9" />
        )}
      </header>

      {/* flex-col-reverse: the list is anchored to the bottom, like a messenger. The first child is the newest row. */}
      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-3 py-2 md:px-6" aria-live="polite">
        {typing && (
          <div className="mt-2 flex">
            <TypingDots />
          </div>
        )}
        {items.map((item) =>
          item.kind === 'day' ? (
            <div key={item.key} className="my-3 self-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500 shadow-sm dark:bg-slate-800">
              {item.label}
            </div>
          ) : (
            <MessageBubble
              key={item.key}
              message={item.message}
              mine={item.message.senderId === myId}
              firstInGroup={item.firstInGroup}
              animate={item.message.createdAt > openedAt}
              replyAuthor={item.message.replyTo ? authorName(item.message.replyTo.senderId) : undefined}
              onReply={onReply}
              onRetry={onRetry}
              onRemove={onRemove}
            />
          ),
        )}
        <div ref={topRef} className="py-3 text-center text-sm text-slate-500">
          {!thread?.loaded
            ? 'Loading messages…'
            : thread.loadingOlder
              ? 'Loading older messages…'
              : !thread.hasMore && messages.length > 0
                ? `This is the start of your chat with ${other?.name ?? ''}`
                : messages.length === 0
                  ? 'No messages yet. Say hi 👋'
                  : ''}
        </div>
      </div>

      <Composer
        conversationId={id}
        replyTo={replyTo}
        replyAuthor={replyTo ? authorName(replyTo.senderId) : ''}
        onCancelReply={() => setReplyTo(null)}
        onSendText={(text) => {
          void dispatch(sendText(id, text, reply));
          setReplyTo(null);
          scrollToBottom();
        }}
        onSendImage={(file) => {
          void dispatch(sendImage(id, file, reply));
          setReplyTo(null);
          scrollToBottom();
        }}
      />
    </div>
  );
}
