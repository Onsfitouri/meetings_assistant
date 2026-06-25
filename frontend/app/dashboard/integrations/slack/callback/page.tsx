'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { Loader2 } from 'lucide-react';

function SlackCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState('Traitement de la connexion Slack...');
  const [error, setError] = useState<string | null>(null);
  const calledRef = useRef(false);

  useEffect(() => {
    const code = searchParams.get('code');
    const err = searchParams.get('error');

    if (err) {
      setError(`Erreur d'autorisation : ${err}`);
      setStatus('');
      return;
    }

    if (!code) {
      setError('Aucun code dautorisation trouvé dans l url');
      setStatus('');
      return;
    }

    if (calledRef.current) return;
    calledRef.current = true;

    const exchangeCode = async () => {
      try {
        await api.post('/integrations/slack/exchange', { code });
        setStatus('Connexion réussie ! Redirection...');
        setTimeout(() => {
          router.push('/dashboard/integrations');
        }, 1500);
      } catch (error: any) {
        console.error('Erreur lors de l\\échange du code Slack:', error);
        setError(error.response?.data?.message || 'Erreur lors de la configuration de l\\intégration Slack');
        setStatus('');
      }
    };

    exchangeCode();
  }, [searchParams, router]);

  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center p-8">
      <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-200 max-w-md w-full text-center">
        <h1 className="text-xl font-bold mb-4">Intégration Slack</h1>
        
        {status && (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-gray-600">{status}</p>
          </div>
        )}

        {error && (
          <div className="text-center">
            <div className="text-red-500 bg-red-50 p-4 rounded-lg mb-4">
              {error}
            </div>
            <button 
              onClick={() => router.push('/dashboard/integrations')}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium"
            >
              Retour aux intégrations
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SlackCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8">
        <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-200 max-w-md w-full text-center">
          <h1 className="text-xl font-bold mb-4">Intégration Slack</h1>
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-gray-600">Traitement de la connexion Slack...</p>
          </div>
        </div>
      </div>
    }>
      <SlackCallbackContent />
    </Suspense>
  );
}
