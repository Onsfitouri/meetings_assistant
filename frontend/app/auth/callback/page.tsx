// frontend/app/auth/callback/page.tsx
'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api'; // On importe api pour faire une requête

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const token = searchParams.get('token');

    if (token) {
      // 1. Stocker le token d'abord (nécessaire pour l'appel API qui suit)
      localStorage.setItem('token', token);

      // 2. Synchroniser le cookie pour le middleware Next.js
      try {
        const base64 = token.split('.')[1];
        const payload = JSON.parse(atob(base64.replace(/-/g, '+').replace(/_/g, '/')));
        if (payload?.exp) {
          const expires = new Date(payload.exp * 1000).toUTCString();
          document.cookie = `auth_token=${token}; expires=${expires}; path=/; SameSite=Strict`;
        }
      } catch {
        // Si le décodage échoue, on continue quand même
      }

      // 3. Récupérer les infos de l'utilisateur via l'API (/auth/me)
      api.get('/auth/me')
        .then(res => {
          const user = res.data;
          // 4. Stocker l'utilisateur dans le localStorage
          localStorage.setItem('user', JSON.stringify(user));
          
          // 5. Redirection forcée vers le Dashboard
          // On utilise window.location.href pour forcer le rechargement complet
          // et s'assurer que le AuthContext se réinitialise avec les nouvelles données
          window.location.href = '/dashboard';
        })
        .catch(err => {
          console.error("Erreur lors de la récupération du user", err);
          router.push('/login?error=auth_failed');
        });
    } else {
      router.push('/login?error=no_token');
    }
  }, [searchParams, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="text-center">
        <div className="loader mb-4 border-t-4 border-blue-600 border-solid rounded-full w-10 h-10 animate-spin mx-auto"></div>
        <p className="text-gray-600">Finalisation de la connexion...</p>
      </div>
    </div>
  );
}

export default function CallbackPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Chargement...</div>}>
      <CallbackContent />
    </Suspense>
  );
}