'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store';
import { logout, openChatWith } from '@/store/actions';
import { sortConversations } from '@/store/chatSlice';
import { request } from '@/lib/api';
import { listTime } from '@/lib/format';
import { Avatar } from './Avatar';
import { ThemeToggle } from './ThemeToggle';
import type { Conversation, User } from '@/types';

/** Two-pane app shell: chat list on the left, the open chat on the right (one pane on phones). */
export function ChatsShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { id: activeId } = useParams<{ id?: string }>();
  const status = useAppSelector((s) => s.auth.status);
  const me = useAppSelector((s) => s.auth.user);
  const live = useAppSelector((s) => s.connection.live);
  const conversations = useAppSelector((s) => s.chat.conversations);
  const loaded = useAppSelector((s) => s.chat.conversationsLoaded);
  const typing = useAppSelector((s) => s.chat.typing);
  const list = useMemo(() => sortConversations(conversations), [conversations]);

  // The proxy already redirects when there's no session cookie; this catches an expired token.
  useEffect(() => {
    if (status === 'signedOut') router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [status, router]);

  if (status !== 'signedIn' || !me) {
    return <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>;
  }

  return (
    <div className="flex h-full">
      <aside className={`${activeId ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-slate-200 bg-white md:w-80 lg:w-96 dark:border-slate-800 dark:bg-slate-900`}>
        <header className="flex items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <Avatar name={me.name} color={me.avatarColor} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{me.name}</div>
            <div className={`text-xs ${live ? 'text-emerald-600' : 'text-amber-600'}`}>{live ? '● Connected' : '○ Connecting…'}</div>
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void dispatch(logout()).then(() => router.replace('/login'))}
            className="rounded-lg px-2 py-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Log out
          </button>
        </header>

        <NewChatSearch onOpen={(id) => router.push(`/chats/${id}`)} />

        <nav className="flex-1 overflow-y-auto" aria-label="Chats">
          {list.map((c) => (
            <ChatRow key={c.id} conv={c} active={c.id === activeId} typing={!!typing[c.id]} myId={me.id} />
          ))}
          {loaded && list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No chats yet. Search for someone above (try &quot;bot&quot;).</p>}
        </nav>
      </aside>

      <main className={`${activeId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>{children}</main>
    </div>
  );
}

const ChatRow = memo(function ChatRow({ conv, active, typing, myId }: { conv: Conversation; active: boolean; typing: boolean; myId: string }) {
  const last = conv.lastMessage;
  const preview = typing ? 'typing…' : last ? `${last.senderId === myId ? 'You: ' : ''}${last.text}` : 'Say hi 👋';
  return (
    <Link
      href={`/chats/${conv.id}`}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 px-3 py-3 hover:bg-slate-100 dark:hover:bg-slate-800 ${active ? 'bg-brand-50 dark:bg-slate-800' : ''}`}
    >
      <Avatar name={conv.otherUser.name} color={conv.otherUser.avatarColor} online={conv.otherUser.online} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{conv.otherUser.name}</span>
          {last && <span className={`shrink-0 text-xs ${conv.unreadCount ? 'font-semibold text-brand-600' : 'text-slate-500'}`}>{listTime(last.createdAt)}</span>}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className={`truncate text-sm ${typing ? 'text-brand-600 italic' : 'text-slate-500'}`}>{preview}</span>
          {conv.unreadCount > 0 && (
            <span className="min-w-5 shrink-0 rounded-full bg-brand-600 px-1.5 text-center text-xs font-bold text-white" aria-label={`${conv.unreadCount} unread`}>
              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
});

/** Debounced user search; picking someone opens (or creates) the chat. */
function NewChatSearch({ onOpen }: { onOpen: (conversationId: string) => void }) {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [error, setError] = useState('');
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    let cancelled = false; // ignore answers that arrive after a newer search
    const timer = setTimeout(async () => {
      try {
        const res = await request<{ items: User[] }>(`/users/search?q=${encodeURIComponent(q)}`, { token });
        if (!cancelled) {
          setResults(res.items);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Search failed');
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, token]);

  async function open(user: User) {
    try {
      const id = await dispatch(openChatWith(user.id));
      setQuery('');
      onOpen(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open chat');
    }
  }

  return (
    <div className="border-b border-slate-200 p-3 dark:border-slate-800">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="New chat: search name or email"
        aria-label="Search people"
        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950"
      />
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {q && (
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {results.map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => open(u)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                <Avatar name={u.name} color={u.avatarColor} online={u.online} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{u.name}</span>
                  <span className="block truncate text-xs text-slate-500">{u.email}</span>
                </span>
              </button>
            </li>
          ))}
          {results.length === 0 && !error && <li className="p-2 text-sm text-slate-500">No one found yet…</li>}
        </ul>
      )}
    </div>
  );
}
