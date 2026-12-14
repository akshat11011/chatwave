'use client';

import { useEffect, useRef, useState } from 'react';
import { emitTyping } from '@/lib/realtime';
import { imageProblem } from '@/store/actions';
import type { Message } from '@/types';

const TYPING_IDLE_MS = 2500;

interface Props {
  conversationId: string;
  replyTo: Message | null;
  replyAuthor: string;
  onCancelReply: () => void;
  onSendText: (text: string) => void;
  onSendImage: (file: File) => void;
}

export function Composer({ conversationId, replyTo, replyAuthor, onCancelReply, onSendText, onSendImage }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typing = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Tell the other person we're typing: once at the start, then "stopped" after a pause.
  function stopTyping() {
    clearTimeout(idleTimer.current);
    if (typing.current) {
      typing.current = false;
      emitTyping(conversationId, false);
    }
  }
  function onChange(value: string) {
    setText(value);
    if (!value.trim()) return stopTyping();
    if (!typing.current) {
      typing.current = true;
      emitTyping(conversationId, true);
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  }

  // Leaving the chat: make sure the other side doesn't see "typing…" forever.
  useEffect(() => stopTyping, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  function send() {
    const value = text.trim();
    if (!value) return;
    onSendText(value);
    setText('');
    stopTyping();
    inputRef.current?.focus();
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again
    if (!file) return;
    const problem = imageProblem(file);
    setError(problem ?? '');
    if (!problem) onSendImage(file);
  }

  return (
    <div className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      {replyTo && (
        <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 border-brand-500 bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-brand-600 dark:text-brand-500">Replying to {replyAuthor}</div>
            <div className="truncate text-slate-600 dark:text-slate-300">{replyTo.type === 'image' ? '📷 Photo' : replyTo.text}</div>
          </div>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="px-1 text-slate-500 hover:text-slate-900 dark:hover:text-white">
            ✕
          </button>
        </div>
      )}
      {error && <p className="mb-2 text-sm text-red-600" role="alert">{error}</p>}

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-full p-2 text-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Send a photo"
          title="Send a photo"
        >
          🖼️
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={onPickFile} data-testid="file-input" />

        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          placeholder="Message"
          aria-label="Message"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter adds a new line, Escape cancels a reply.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            } else if (e.key === 'Escape' && replyTo) {
              onCancelReply();
            }
          }}
          className="field-sizing-content max-h-36 min-h-10 flex-1 resize-none rounded-2xl border border-slate-300 bg-white px-4 py-2 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950"
        />

        <button
          type="button"
          onClick={send}
          disabled={!text.trim()}
          className="rounded-full bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  );
}
