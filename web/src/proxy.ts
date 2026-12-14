import { NextResponse, type NextRequest } from 'next/server';

/**
 * Optimistic auth redirects, before any page renders (Next.js 16 "Proxy", formerly Middleware).
 * It only checks the `cw_session` hint cookie, which holds no token. Real authorization
 * happens in the API, which rejects missing or expired JWTs; the client then logs out.
 */
export function proxy(request: NextRequest) {
  return decide(request.nextUrl.pathname, request.nextUrl.search, request.cookies.has('cw_session'), request.url);
}

/** Pure routing decision (exported for tests). */
export function decide(pathname: string, search: string, hasSession: boolean, url: string) {
  const isApp = pathname === '/chats' || pathname.startsWith('/chats/');
  const isAuthPage = pathname === '/login' || pathname === '/register';

  if (isApp && !hasSession) {
    const to = new URL('/login', url);
    to.searchParams.set('next', pathname + search);
    return NextResponse.redirect(to);
  }
  if (isAuthPage && hasSession) return NextResponse.redirect(new URL('/chats', url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/chats/:path*', '/login', '/register'],
};
