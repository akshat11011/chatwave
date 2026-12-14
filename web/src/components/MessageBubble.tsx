'use client';

import { memo } from 'react';
import Image from 'next/image';
import { assetUrl } from '@/lib/config';
import { formatTime } from '@/lib/format';
import type { Message } from '@/types';

interface Props {
  message: Message;
  mine: boolean;
  firstInGroup: boolean;
  animate: boolean;
  replyAuthor?: string;
  onReply: (m: Message) => void;
  onRetry: (m: Message) => void;
  onRemove: (m: Message) => void;
}

function Ticks({ m }: { m: Message }) {
  if (m.status === 'sending') return <span title="Sending" aria-label="sending">🕓</span>;
  if (m.status === 'failed') return <span title="Not sent" aria-label="not sent" className="text-red-500">⚠</span>;
  if (m.readAt) return <span title="Read" aria-label="read" className="text-sky-300">✓✓</span>;
  return <span title="Sent" aria-label="sent">✓</span>;
}

export const MessageBubble = memo(function MessageBubble({ message: m, mine, firstInGroup, animate, replyAuthor, onReply, onRetry, onRemove }: Props) {
  const imageSrc = m.localUri ?? (m.image?.url ? assetUrl(m.image.url) : null);
  const ratio = m.image && m.image.width > 0 && m.image.height > 0 ? m.image.width / m.image.height : 4 / 3;

  return (
    <div className={`group flex items-end gap-1 ${mine ? 'flex-row-reverse' : ''} ${firstInGroup ? 'mt-2' : 'mt-0.5'} ${animate ? 'bubble-in' : ''}`}>
      <div
        className={`max-w-[75%] rounded-2xl px-3 py-2 shadow-sm ${
          mine ? `bg-brand-600 text-white ${firstInGroup ? 'rounded-br-sm' : ''}` : `bg-white dark:bg-slate-800 ${firstInGroup ? 'rounded-bl-sm' : ''}`
        } ${m.status === 'failed' ? 'opacity-80 ring-2 ring-red-400' : ''}`}
      >
        {m.replyTo && (
          <div className={`mb-1 rounded-lg border-l-4 px-2 py-1 text-xs ${mine ? 'border-white/70 bg-white/15' : 'border-brand-500 bg-slate-100 dark:bg-slate-700'}`}>
            <div className="font-semibold">{replyAuthor}</div>
            <div className="line-clamp-2 opacity-80">{m.replyTo.type === 'image' ? '📷 Photo' : m.replyTo.text}</div>
          </div>
        )}

        {m.type === 'image' && imageSrc && (
          <Image
            src={imageSrc}
            alt="Photo"
            width={m.image?.width || 400}
            height={m.image?.height || 300}
            unoptimized // user uploads come straight from the API server
            className="mb-1 h-auto max-h-80 w-64 max-w-full rounded-lg object-cover"
            style={{ aspectRatio: ratio }}
          />
        )}
        {m.text && <p className="text-[15px] break-words whitespace-pre-wrap">{m.text}</p>}

        <div className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${mine ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'}`}>
          <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
          {mine && <Ticks m={m} />}
        </div>

        {m.status === 'failed' && (
          <div className="mt-1 flex gap-2 text-xs font-semibold">
            {m.type === 'text' && (
              <button type="button" className="underline" onClick={() => onRetry(m)}>
                Retry
              </button>
            )}
            <button type="button" className="underline" onClick={() => onRemove(m)}>
              Remove
            </button>
          </div>
        )}
      </div>

      {m.id && (
        <button
          type="button"
          onClick={() => onReply(m)}
          className="rounded-full p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200 focus:opacity-100 dark:hover:bg-slate-800"
          aria-label="Reply"
          title="Reply"
        >
          ↩
        </button>
      )}
    </div>
  );
});
