// frontend/app/login/page.tsx
'use client';
import { useState, useEffect, Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sparkles, ArrowRight, Loader2, PlayCircle, Mic, Bot, Lock, Clock } from 'lucide-react';

// Composant interne qui utilise useSearchParams (necessite Suspense en Next.js 16)
function LoginPageInner() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [blockedFor, setBlockedFor] = useState(0); // secondes restantes avant déblocage
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Message selon la raison de redirection
  const reason = searchParams?.get('reason');
  const sessionMessage =
    reason === 'expired' ? 'Votre session a expiré. Veuillez vous reconnecter.' :
      reason === 'unauthorized' ? 'Accès refusé. Veuillez vous connecter.' :
        null;

  // Compte à rebours pour le déblocage brute-force
  useEffect(() => {
    if (blockedFor <= 0) return;
    const t = setTimeout(() => setBlockedFor((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [blockedFor]);

  const formatCountdown = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}m ${sec.toString().padStart(2, '0')}s`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockedFor > 0) return; // Prévention click pendant le blocage
    setError('');
    setIsLoading(true);
    try {
      await login(email, password);
      // window.location.href préserve le domaine public (tunnel Cloudflare)
      // router.push() résout vers localhost en interne
      const returnTo = searchParams?.get('returnTo') || '/dashboard';
      window.location.href = returnTo;
    } catch (err: any) {
      // Cas brute-force (429 Too Many Requests)
      if (err?.response?.status === 429) {
        const retryAfter = err.response.data?.retryAfterSeconds ?? 900;
        setBlockedFor(retryAfter);
        setError('');
      } else {
        setError('Email ou mot de passe incorrect');
      }
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const frontendUrl = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';
    window.location.href = `${apiUrl}/auth/google?frontendUrl=${frontendUrl}`;
  };

  return (
    <main className="flex min-h-screen bg-slate-50 font-sans">
      {/* Colonne Gauche - Visuel & Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-slate-900 relative flex-col justify-between overflow-hidden">
        {/* Cercles de décoration (Effet Blob) */}
        <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-blue-600 rounded-full mix-blend-multiply filter blur-[128px] opacity-40 -translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-indigo-500 rounded-full mix-blend-multiply filter blur-[128px] opacity-40 translate-x-1/3 translate-y-1/3"></div>

        <div className="relative z-10 p-12 lg:px-16 lg:pt-16 flex flex-col h-full">
          <div>
            <div className="flex items-center gap-3 text-white mb-16">
              <div className="bg-gradient-to-tr from-blue-500 to-indigo-500 p-2.5 rounded-xl">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <span className="text-2xl font-bold tracking-tight">Meet<span className="text-blue-400">Mind</span></span>
            </div>

            <h1 className="text-4xl lg:text-5xl font-extrabold text-white leading-[1.15] tracking-tight mb-6">
              Transformez vos <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">réunions</span> en <br />
              actions concrètes.
            </h1>

            <p className="text-lg text-slate-300 max-w-md leading-relaxed">
              La première plateforme intelligente qui enregistre, transcrit et résume vos appels Jitsi, Teams et Zoom avec la puissance de l'IA.
            </p>
          </div>

          <div className="mt-auto pt-12">
            <div className="flex gap-4 items-center">
              <div className="flex -space-x-4">
                <div className="w-12 h-12 rounded-full bg-slate-800 border-2 border-slate-900 flex items-center justify-center shadow-lg"><Mic className="w-5 h-5 text-blue-400" /></div>
                <div className="w-12 h-12 rounded-full bg-slate-800 border-2 border-slate-900 flex items-center justify-center shadow-lg"><Sparkles className="w-5 h-5 text-indigo-400" /></div>
                <div className="w-12 h-12 rounded-full bg-slate-800 border-2 border-slate-900 flex items-center justify-center shadow-lg"><PlayCircle className="w-5 h-5 text-purple-400" /></div>
              </div>
              <div className="text-sm text-slate-400 font-medium ml-2">
                Rejoignez vos équipes<br />déjà sur MeetMind
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Colonne Droite - Formulaire */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 sm:p-12 lg:p-24 bg-white relative">
        <div className="w-full max-w-[420px] space-y-8 relative z-10">

          <div className="text-center lg:text-left mb-10">
            <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Bienvenue 👋</h2>
            <p className="text-slate-500 mt-2 text-sm">Connectez-vous pour accéder à votre espace de travail intelligent.</p>
          </div>

          {/* Message session expirée */}
          {sessionMessage && (
            <div className="bg-amber-50 text-amber-700 p-4 rounded-xl text-sm font-medium border border-amber-100 flex items-center gap-2">
              <Clock className="w-4 h-4 flex-shrink-0" />
              {sessionMessage}
            </div>
          )}

          {/* Message erreur credentials */}
          {error && (
            <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm font-medium border border-red-100 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-600" />
              {error}
            </div>
          )}

          {/* Message brute-force */}
          {blockedFor > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-red-700 font-semibold text-sm mb-1">
                <Lock className="w-4 h-4" />
                Compte temporairement bloqué
              </div>
              <p className="text-red-600 text-sm">
                Trop de tentatives échouées. Réessayez dans{' '}
                <span className="font-bold font-mono">{formatCountdown(blockedFor)}</span>.
              </p>
            </div>
          )}

          <button
            onClick={handleGoogleLogin}
            type="button"
            className="w-full px-4 py-3.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all flex items-center justify-center gap-3 shadow-sm focus:ring-4 focus:ring-slate-100"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
            Continuer avec Google
          </button>

          <div className="relative flex items-center py-4">
            <div className="flex-grow border-t border-slate-200"></div>
            <span className="flex-shrink mx-4 text-xs font-semibold text-slate-400 uppercase tracking-widest">Ou avec un email</span>
            <div className="flex-grow border-t border-slate-200"></div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Adresse Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jean.dupont@entreprise.com"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm text-slate-900 placeholder:text-slate-400 font-medium"
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-slate-700">Mot de passe</label>
                <a href="#" className="text-xs font-semibold text-blue-600 hover:text-blue-700">Mot de passe oublié ?</a>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm text-slate-900 placeholder:text-slate-400 font-medium"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || blockedFor > 0}
              className="w-full group px-4 py-3.5 font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 focus:ring-4 focus:ring-blue-500/20 transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-70 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  Se connecter
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500 font-medium">
            Vous n'avez pas de compte ?{' '}
            <a href="/signup" className="text-blue-600 hover:text-blue-700 font-bold underline-offset-4 hover:underline">
              Inscrivez-vous
            </a>
          </p>

        </div>
      </div>
    </main>
  );
}

// Export par defaut avec Suspense (requis par Next.js 16 pour useSearchParams)
export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
        <div className="flex items-center gap-3 text-white">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Chargement...</span>
        </div>
      </main>
    }>
      <LoginPageInner />
    </Suspense>
  );
}