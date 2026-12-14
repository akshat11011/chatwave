import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';

/** Landing page: a Server Component with no data, so Next.js prerenders it to static HTML. */
const FEATURES = [
  ['⚡', 'Real-time', 'Messages, typing indicators and online status over WebSockets (Socket.io).'],
  ['✓✓', 'Read receipts', 'See when your message was read, updated live.'],
  ['↩', 'Replies', 'Quote any message in your reply.'],
  ['🖼️', 'Photos', 'Send images; they show instantly while uploading.'],
  ['📜', 'Infinite scroll', 'Older messages load as you scroll up (cursor pagination).'],
  ['🔁', 'Safe retries', 'Every message has a client ID, so retries never create duplicates.'],
];

const APK_URL = 'https://expo.dev/accounts/akshat11011s-team/projects/chatwave/builds/cf1a631b-7bc4-4c13-a742-1ac92aef0f5f';
const REPO_URL = 'https://github.com/akshat11011/chatwave';

export default function Home() {
  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col px-4">
      <header className="flex items-center justify-between py-4">
        <span className="text-xl font-bold">💬 ChatWave</span>
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="rounded-lg px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
            Log in
          </Link>
          <Link href="/register" className="rounded-lg bg-brand-600 px-3 py-2 font-semibold text-white hover:bg-brand-700">
            Sign up
          </Link>
        </nav>
      </header>

      <main className="flex-1 py-12">
        <section className="text-center">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Chat in real time, on the web and on your phone.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
            A full-stack MERN chat app: Next.js and React Native clients sharing one Node.js + MongoDB + Socket.io backend.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/chats" className="rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700">
              Open the web app
            </Link>
            <a href={APK_URL} className="rounded-xl border border-slate-300 px-6 py-3 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
              Get the Android app
            </a>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Try it alone: sign up, start a new chat and search for <strong>bot</strong>. The Demo Bot reads, types and replies.
          </p>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([icon, title, text]) => (
            <div key={title} className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-900">
              <div className="text-2xl">{icon}</div>
              <h2 className="mt-2 font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{text}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="py-6 text-center text-sm text-slate-500">
        Next.js · React · Redux Toolkit · Tailwind · Node.js · Express · MongoDB · Socket.io ·{' '}
        <a href={REPO_URL} className="underline">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}
