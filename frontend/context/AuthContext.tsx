'use client';
import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import api from '@/lib/api';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  team?: { id: string; name?: string };
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: (reason?: 'manual' | 'expired' | 'unauthorized') => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Décode le payload d'un JWT sans dépendance externe */
function decodeJwtPayload(token: string): { exp?: number } | null {
  try {
    const base64 = token.split('.')[1];
    const json = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Retourne true si le token est expiré (ou invalide) */
function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return true;
  // Marge de 30 secondes pour éviter les edge-cases
  return payload.exp < Math.floor(Date.now() / 1000) + 30;
}

/** Lit une valeur de cookie par son nom */
function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`))
    ?.split('=')[1];
}

/** Positionne un cookie secure */
function setCookie(name: string, value: string, expDate: Date) {
  const expires = expDate.toUTCString();
  document.cookie = `${name}=${value}; expires=${expires}; path=/; SameSite=Lax`;
}

/** Supprime un cookie */
function deleteCookie(name: string) {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser]       = useState<User | null>(null);
  const [token, setToken]     = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const expiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Déconnecte l'utilisateur et redirige vers /login */
  const logout = (reason: 'manual' | 'expired' | 'unauthorized' = 'manual') => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    deleteCookie('auth_token');
    setUser(null);
    setToken(null);
    if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);

    // Construire l'URL de redirection avec la raison
    const params = reason !== 'manual' ? `?reason=${reason}` : '';
    window.location.replace(`/login${params}`);
  };

  /** Planifie un auto-logout dès l'expiration du token */
  const scheduleAutoLogout = (jwtToken: string) => {
    if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
    const payload = decodeJwtPayload(jwtToken);
    if (!payload?.exp) return;

    const msUntilExpiry = payload.exp * 1000 - Date.now();
    if (msUntilExpiry <= 0) {
      logout('expired');
      return;
    }
    expiryTimerRef.current = setTimeout(() => logout('expired'), msUntilExpiry);
  };

  // ── Chargement initial depuis localStorage ─────────────────────────────────
  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser  = localStorage.getItem('user');

    if (storedToken && storedUser) {
      // Vérifier si le token est déjà expiré
      if (isTokenExpired(storedToken)) {
        // Token expiré : nettoyer sans rediriger (on est peut-être sur /login)
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      } else {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        scheduleAutoLogout(storedToken);
      }
    }
    setIsLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Intercepteur Axios — 401 = auto-logout ─────────────────────────────────
  useEffect(() => {
    const interceptorId = api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error?.response?.status === 401 && localStorage.getItem('token')) {
          // Token rejeté par le serveur (expiré ou invalide)
          logout('unauthorized');
        }
        return Promise.reject(error);
      },
    );
    return () => api.interceptors.response.eject(interceptorId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Vérification périodique du token (toutes les 60 secondes) ─────────────
  useEffect(() => {
    const interval = setInterval(() => {
      const t = localStorage.getItem('token');
      if (t && isTokenExpired(t)) {
        logout('expired');
      }
    }, 60_000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Login ──────────────────────────────────────────────────────────────────
  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    const { access_token, user } = res.data;

    localStorage.setItem('token', access_token);
    localStorage.setItem('user', JSON.stringify(user));

    // Synchroniser le cookie pour le middleware Next.js
    const payload = decodeJwtPayload(access_token);
    if (payload?.exp) {
      setCookie('auth_token', access_token, new Date(payload.exp * 1000));
    }

    setToken(access_token);
    setUser(user);
    scheduleAutoLogout(access_token);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};