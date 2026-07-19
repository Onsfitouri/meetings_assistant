import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Routes qui nécessitent une authentification
const PROTECTED_PREFIXES = ['/dashboard', '/admin', '/meeting', '/profile', '/setup-account'];

// Routes publiques (accessibles sans token)
const PUBLIC_PATHS = ['/login', '/signup', '/auth'];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((prefix) => pathname.startsWith(prefix));
}

/** Décode le payload JWT sans librairie (Edge Runtime compatible) */
function decodeJwt(token: string): { exp?: number } | null {
  try {
    const base64 = token.split('.')[1];
    if (!base64) return null;
    // Edge Runtime supporte atob nativement
    const json = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const payload = decodeJwt(token);
  if (!payload?.exp) return true;
  return payload.exp < Math.floor(Date.now() / 1000) + 30;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── 1. Construire la réponse de base avec headers no-cache ─────────────────
  const addNoCacheHeaders = (response: NextResponse) => {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  };

  // ── 2. Vérification token pour les routes protégées ────────────────────────
  if (isProtected(pathname)) {
    // Next.js middleware s'exécute côté Edge (pas d'accès au localStorage).
    // Le token peut être transmis via cookie "token" si on l'y stocke,
    // ou via l'en-tête Authorization. Par sécurité on vérifie le cookie.
    const tokenCookie = request.cookies.get('auth_token')?.value;

    if (!tokenCookie || isTokenExpired(tokenCookie)) {
      // Redirige vers /login avec la raison et l'URL d'origine
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('reason', 'unauthorized');
      loginUrl.searchParams.set('returnTo', pathname);
      const redirectResponse = NextResponse.redirect(loginUrl);
      return addNoCacheHeaders(redirectResponse);
    }
  }

  // ── 3. Si déjà connecté → empêche l'accès à /login et /signup ─────────────
  // Note: /auth/callback est toujours laissé passer (flux OAuth Google/Microsoft)
  if (pathname.startsWith('/auth/')) {
    const response = NextResponse.next();
    return addNoCacheHeaders(response);
  }

  if (isPublic(pathname)) {
    const tokenCookie = request.cookies.get('auth_token')?.value;
    if (tokenCookie && !isTokenExpired(tokenCookie) && pathname === '/login') {
      const dashboardUrl = new URL('/dashboard', request.url);
      const redirectResponse = NextResponse.redirect(dashboardUrl);
      return addNoCacheHeaders(redirectResponse);
    }
  }

  // ── 4. Ajouter les headers no-cache à toutes les réponses ─────────────────
  const response = NextResponse.next();
  return addNoCacheHeaders(response);
}

export const config = {
  matcher: [
    /*
     * Correspond à toutes les routes sauf :
     * - _next/static (fichiers statiques)
     * - _next/image (optimisation d'images)
     * - favicon.ico
     * - fichiers publics
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
