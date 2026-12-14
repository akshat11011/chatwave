'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppDispatch } from '@/store';
import { login, register } from '@/store/actions';

/** Only allow redirects within this site (blocks ?next=https://evil.example). */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/chats';
}

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await dispatch(isLogin ? login(email, password) : register(name, email, password));
      // Read ?next= only when needed, from the URL directly (no re-render subscription).
      router.replace(safeNext(new URLSearchParams(window.location.search).get('next')));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(false);
    }
  }

  const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950';

  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-lg dark:bg-slate-900">
        <div className="text-center">
          <Link href="/" className="text-2xl font-bold">
            💬 ChatWave
          </Link>
          <p className="mt-1 text-sm text-slate-500">{isLogin ? 'Welcome back' : 'Create your account'}</p>
        </div>

        {!isLogin && (
          <label className="block space-y-1">
            <span className="text-sm font-medium">Name</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="name" />
          </label>
        )}
        <label className="block space-y-1">
          <span className="text-sm font-medium">Email</span>
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Password</span>
          <input
            className={input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
          />
        </label>

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {busy && <p className="text-xs text-slate-500">The free server may take up to a minute to wake up…</p>}

        <button type="submit" disabled={busy} className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
          {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Sign up'}
        </button>

        <p className="text-center text-sm text-slate-500">
          {isLogin ? "Don't have an account? " : 'Already have an account? '}
          <Link href={isLogin ? '/register' : '/login'} className="font-semibold text-brand-600 hover:underline dark:text-brand-500">
            {isLogin ? 'Sign up' : 'Log in'}
          </Link>
        </p>
      </form>
    </main>
  );
}
