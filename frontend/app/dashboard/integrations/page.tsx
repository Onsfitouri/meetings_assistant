'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useToast, ToastContainer } from '@/components/ui/Toast';

export default function IntegrationsPage() {
  const [connectedProviders, setConnectedProviders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await api.get('/integrations/status');
      setConnectedProviders(res.data.connected || []);
    } catch (e) {
      console.error('Failed to fetch integrations status', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSlackConnect = () => {
    const clientId = process.env.NEXT_PUBLIC_SLACK_CLIENT_ID;
    if (!clientId) {
      toast.error('Erreur', 'SLACK_CLIENT_ID manquant dans la configuration.');
      return;
    }
    const redirectUri = encodeURIComponent(`${window.location.origin}/dashboard/integrations/slack/callback`);
    const scope = encodeURIComponent('chat:write');
    window.location.href = `https://slack.com/oauth/v2/authorize?client_id=${clientId}&scope=${scope}&redirect_uri=${redirectUri}`;
  };

  const handleDisconnect = async (provider: string) => {
    try {
      await api.delete(`/integrations/${provider}`);
      toast.success('Déconnecté', `L'intégration ${provider} a été supprimée.`);
      fetchStatus();
    } catch (e) {
      toast.error('Erreur', `Impossible de déconnecter ${provider}.`);
    }
  };

  if (loading) return <div className="p-8">Chargement...</div>;

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <h1 className="text-2xl font-bold mb-6">Intégrations</h1>
      
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <span className="text-blue-500 font-bold text-xl">#</span>
              Slack
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Partagez vos comptes rendus directement sur vos canaux Slack.
            </p>
          </div>
          <div>
            {connectedProviders.includes('SLACK') ? (
              <button 
                onClick={() => handleDisconnect('SLACK')}
                className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-md hover:bg-red-100"
              >
                Déconnecter
              </button>
            ) : (
              <button 
                onClick={handleSlackConnect}
                className="px-4 py-2 text-sm font-medium text-white bg-[#4A154B] rounded-md hover:bg-[#3b113c]"
              >
                Connecter à Slack
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
