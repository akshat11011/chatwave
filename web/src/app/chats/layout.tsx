import { Suspense } from 'react';
import { ChatsShell } from '@/components/ChatsShell';

/**
 * Layout for /chats and /chats/[id]: the sidebar stays mounted while you switch chats.
 * ChatsShell reads the URL's chat id, which is only known at request time, so it sits
 * inside <Suspense> (required with Cache Components); the fallback is prerendered.
 */
export default function ChatsLayout({ children }: LayoutProps<'/chats'>) {
  return (
    <Suspense fallback={<div className="flex h-full items-center justify-center text-slate-500">Loading…</div>}>
      <ChatsShell>{children}</ChatsShell>
    </Suspense>
  );
}
