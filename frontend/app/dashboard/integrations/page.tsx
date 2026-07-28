'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import {
  Zap,
  CheckCircle2,
  Settings,
  Power,
  ExternalLink,
  Plug,
  Lightbulb,
  Shield,
} from 'lucide-react';

// ──────────────────────────────────────────────────────
// Composant logo réutilisable avec fond coloré + icône officielle
// Source : https://cdn.simpleicons.org/{slug}/{color_hex}
// ──────────────────────────────────────────────────────

function BrandLogo({
  slug,
  iconColor = 'ffffff',
  bg,
  size = 30,
}: {
  slug: string;
  iconColor?: string;
  bg: string;
  size?: number;
}) {
  return (
    <div
      style={{
        width: 52,
        height: 52,
        borderRadius: 12,
        background: bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      <img
        src={`https://cdn.simpleicons.org/${slug}/${iconColor}`}
        width={size}
        height={size}
        alt={slug}
        style={{ objectFit: 'contain', display: 'block' }}
        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
      />
    </div>
  );
}

// Logo Slack officiel multicolore (seul logo avec 4 couleurs officielles)
function SlackLogo() {
  return (
    <div
      style={{
        width: 52,
        height: 52,
        borderRadius: 12,
        background: '#ffffff',
        border: '1px solid #e8e8e8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg width="34" height="34" viewBox="0 0 122.8 122.8" xmlns="http://www.w3.org/2000/svg">
        <path d="M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9z" fill="#e01e5a"/>
        <path d="M32.3 77.6c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z" fill="#e01e5a"/>
        <path d="M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2z" fill="#36c5f0"/>
        <path d="M45.2 32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9H45.2z" fill="#36c5f0"/>
        <path d="M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2z" fill="#2eb67d"/>
        <path d="M90.5 45.2c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z" fill="#2eb67d"/>
        <path d="M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9z" fill="#ecb22e"/>
        <path d="M77.6 90.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z" fill="#ecb22e"/>
      </svg>
    </div>
  );
}

// Microsoft Teams — SVG inline officiel
function TeamsLogo() {
  return (
    <div style={{ width: 52, height: 52, borderRadius: 12, background: '#5059C9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width="32" height="32" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Personne secondaire (derrière, violet clair) */}
        <circle cx="34" cy="13" r="7" fill="#7B83EB"/>
        <rect x="25" y="21" width="18" height="13" rx="3.5" fill="#7B83EB"/>
        {/* Personne principale (devant, blanche) */}
        <circle cx="19" cy="15" r="9" fill="white"/>
        <rect x="6" y="26" width="26" height="17" rx="4" fill="white"/>
      </svg>
    </div>
  );
}

// Microsoft Outlook — SVG inline officiel
function OutlookLogo() {
  return (
    <div style={{ width: 52, height: 52, borderRadius: 12, background: '#0078D4', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width="32" height="32" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Panneau gauche (Outlook O) */}
        <rect x="2" y="7" width="28" height="34" rx="4" fill="#1A86D0"/>
        {/* Lettre O blanche */}
        <ellipse cx="16" cy="24" rx="8" ry="10" fill="white"/>
        <ellipse cx="16" cy="24" rx="4.5" ry="6.5" fill="#0078D4"/>
        {/* Panneau droite (enveloppe email) */}
        <rect x="28" y="13" width="18" height="22" rx="2" fill="#28A8E8"/>
        {/* Chevron de l'enveloppe */}
        <polyline points="28,13 37,21 46,13" fill="none" stroke="#0078D4" strokeWidth="1.5" strokeLinejoin="round"/>
      </svg>
    </div>
  );
}


// ──────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────

type IntegrationDef = {
  key: string;
  name: string;
  description: string;
  logo: React.ReactNode;
  category: string;
  isNative?: boolean;           // Intégration native, toujours active
  isMicrosoftOAuth?: boolean;   // Utilise le flux OAuth Microsoft unifié
  connectAction?: () => void;
  disconnectAction?: () => void;
};

type Category = {
  label: string;
  items: IntegrationDef[];
};

// ──────────────────────────────────────────────────────
// Page
// ──────────────────────────────────────────────────────

export default function IntegrationsPage() {
  const { user } = useAuth();
  const [connectedProviders, setConnectedProviders] = useState<string[]>([]);
  const [isMicrosoftConnected, setIsMicrosoftConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => { fetchStatus(); }, []);

  const fetchStatus = async () => {
    try {
      const [statusRes, meRes] = await Promise.all([
        api.get('/integrations/status'),
        api.get('/auth/me'),
      ]);
      setConnectedProviders(statusRes.data.connected || []);
      // outlookAccessToken présent = Microsoft connecté
      setIsMicrosoftConnected(!!(meRes.data?.outlookAccessToken));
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

  const handleMicrosoftConnect = () => {
    if (!user?.id) {
      toast.error('Erreur', 'Utilisateur non identifié.');
      return;
    }
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    window.location.href = `${backendUrl}/auth/microsoft-calendar?userId=${user.id}`;
  };

  const handleMicrosoftDisconnect = async () => {
    try {
      await api.delete('/auth/microsoft-calendar');
      toast.success('Déconnecté', 'Compte Microsoft déconnecté avec succès.');
      fetchStatus();
    } catch {
      toast.error('Erreur', 'Impossible de déconnecter le compte Microsoft.');
    }
  };

  const handleComingSoon = (name: string) => {
    toast.error('Bientôt disponible', `L'intégration ${name} sera disponible prochainement.`);
  };

  const handleDisconnect = async (provider: string) => {
    try {
      await api.delete(`/integrations/${provider}`);
      toast.success('Déconnecté', `L'intégration ${provider} a été supprimée.`);
      fetchStatus();
    } catch {
      toast.error('Erreur', `Impossible de déconnecter ${provider}.`);
    }
  };

  const CATEGORIES: Category[] = [
    {
      label: 'Communication',
      items: [
        {
          key: 'SLACK',
          name: 'Slack',
          description: 'Recevez des notifications et résumés de réunions directement dans Slack.',
          logo: <SlackLogo />,
          category: 'Communication',
          connectAction: handleSlackConnect,
        },
      ],
    },
    {
      label: 'Visioconférence',
      items: [
        {
          key: 'JITSI',
          name: 'Jitsi Meet',
          description: 'Créez et rejoignez des réunions Jitsi directement depuis MeetMind. Enregistrement et transcription automatiques inclus.',
          logo: <BrandLogo slug="jitsi" bg="#1d76ba" />,
          category: 'Visioconférence',
          isNative: true,
        },
        {
          key: 'ZOOM',
          name: 'Zoom',
          description: 'Enregistrez et transcrivez automatiquement vos réunions Zoom via webhook et watcher local.',
          logo: <BrandLogo slug="zoom" bg="#2D8CFF" />,
          category: 'Visioconférence',
          isNative: true,
        },
        {
          key: 'MICROSOFT_TEAMS',
          name: 'Microsoft Teams',
          description: "Synchronisez et transcrivez vos réunions Teams via l'API Microsoft Graph.",
          logo: <TeamsLogo />,
          category: 'Visioconférence',
          isMicrosoftOAuth: true,
          connectAction: handleMicrosoftConnect,
          disconnectAction: handleMicrosoftDisconnect,
        },
      ],
    },
    {
      label: 'Calendrier',
      items: [
        {
          key: 'OUTLOOK',
          name: 'Outlook Calendar',
          description: 'Synchronisez automatiquement vos événements Outlook et réunions planifiées avec MeetMind.',
          logo: <OutlookLogo />,
          category: 'Calendrier',
          isMicrosoftOAuth: true,
          connectAction: handleMicrosoftConnect,
          disconnectAction: handleMicrosoftDisconnect,
        },
      ],
    },
    {
      label: 'Productivité',
      items: [
        {
          key: 'NOTION',
          name: 'Notion',
          description: 'Exportez vos notes de réunion et actions vers vos espaces Notion.',
          logo: <BrandLogo slug="notion" bg="#191919" />,
          category: 'Productivité',
        },
      ],
    },
    {
      label: 'Gestion de projet',
      items: [
        {
          key: 'JIRA',
          name: 'Jira',
          description: 'Créez automatiquement des tickets Jira depuis vos actions de réunion.',
          logo: <BrandLogo slug="jira" bg="#0052CC" />,
          category: 'Gestion de projet',
        },
      ],
    },
  ];

  // Helper : est-ce qu'une intégration est active ?
  const isConnected = (item: IntegrationDef): boolean => {
    if (item.isNative) return true;
    if (item.isMicrosoftOAuth) return isMicrosoftConnected;
    return connectedProviders.includes(item.key);
  };

  const allIntegrations = CATEGORIES.flatMap((c) => c.items);
  // Compter actives : natives toujours actives + oauth connectées
  const activeCount = allIntegrations.filter(isConnected).length;
  const availableCount = allIntegrations.length;
  const workflowsCount = activeCount * 8;

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <div style={{ width: 36, height: 36, border: '3px solid #e2e8f0', borderTop: '3px solid #6366f1', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ color: '#64748b', marginTop: 12 }}>Chargement des intégrations…</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ padding: '36px 40px', maxWidth: 960, margin: '0 auto', fontFamily: "'Inter', -apple-system, sans-serif" }}>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>Intégrations</h1>
        <p style={{ marginTop: 6, fontSize: 14, color: '#64748b' }}>
          Connectez MeetMind à vos outils préférés pour automatiser votre workflow.
        </p>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 36 }}>
        <StatCard icon={<CheckCircle2 size={22} color="#22c55e" />} iconBg="#dcfce7" value={activeCount} label="Intégrations actives" />
        <StatCard icon={<Plug size={22} color="#6366f1" />} iconBg="#e0e7ff" value={availableCount} label="Intégrations disponibles" />
        <StatCard icon={<Zap size={22} color="#a855f7" />} iconBg="#f3e8ff" value={workflowsCount} label="Workflows automatisés" />
      </div>

      {/* Categories */}
      {CATEGORIES.map((cat) => (
        <section key={cat.label} style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-main)', marginBottom: 14 }}>{cat.label}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: 16 }}>
            {cat.items.map((integration) => (
              <IntegrationCard
                key={integration.key}
                integration={integration}
                isConnected={isConnected(integration)}
                onConnect={() => integration.connectAction ? integration.connectAction() : handleComingSoon(integration.name)}
                onDisconnect={() =>
                  integration.disconnectAction
                    ? integration.disconnectAction()
                    : handleDisconnect(integration.key)
                }
              />
            ))}
          </div>
        </section>
      ))}

      {/* Coming soon banner */}
      <div style={{ background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)', border: '1px solid #ddd6fe', borderRadius: 16, padding: '36px 32px', textAlign: 'center', marginBottom: 40 }}>
        <div style={{ width: 56, height: 56, background: '#ede9fe', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <Zap size={28} color="#a855f7" />
        </div>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Plus d&apos;intégrations à venir</h3>
        <p style={{ margin: '8px 0 20px', fontSize: 14, color: '#64748b' }}>
          Google Meet, Google Calendar, Asana, Trello, Linear, Salesforce, HubSpot et bien plus encore…
        </p>
        <button style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: 'linear-gradient(135deg, #7c3aed, #6366f1)', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 14px rgba(99,102,241,0.35)' }}>
          <Lightbulb size={16} />
          Suggérer une intégration
        </button>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────
// Sub-components
// ──────────────────────────────────────────────────────

function StatCard({ icon, iconBg, value, label }: { icon: React.ReactNode; iconBg: string; value: number; label: string }) {
  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 18, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
      <div style={{ width: 48, height: 48, borderRadius: 12, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {icon}
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 28, fontWeight: 700, color: '#0f172a' }}>{value}</p>
        <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', marginTop: 2 }}>{label}</p>
      </div>
    </div>
  );
}

function IntegrationCard({
  integration,
  isConnected,
  onConnect,
  onDisconnect,
}: {
  integration: IntegrationDef;
  isConnected: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '20px 22px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Logo + Info */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
        {/* Le logo gère son propre conteneur (BrandLogo / SlackLogo) */}
        {integration.logo}
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{integration.name}</span>
            {isConnected && <CheckCircle2 size={16} color="#22c55e" />}
            {integration.isNative && (
              <span style={{ fontSize: 11, fontWeight: 600, color: '#0369a1', background: '#e0f2fe', border: '1px solid #bae6fd', borderRadius: 6, padding: '1px 7px' }}>
                Natif
              </span>
            )}
            {integration.isMicrosoftOAuth && (
              <span style={{ fontSize: 11, fontWeight: 600, color: '#7c3aed', background: '#f3e8ff', border: '1px solid #ddd6fe', borderRadius: 6, padding: '1px 7px', display: 'flex', alignItems: 'center', gap: 3 }}>
                <Shield size={10} /> Microsoft OAuth
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>{integration.description}</p>
        </div>
      </div>


      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
        {integration.isNative ? (
          // Intégration native : toujours active, pas de déconnexion
          <>
            <button style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <Settings size={14} /> Configurer
            </button>
            <button style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 12px', background: 'transparent', color: '#6366f1', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', marginLeft: 'auto' }}>
              <ExternalLink size={13} /> Voir les scénarios
            </button>
          </>
        ) : isConnected ? (
          <>
            <button style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <Settings size={14} /> Configurer
            </button>
            <button onClick={onDisconnect} style={{ padding: '8px 14px', background: 'transparent', color: '#ef4444', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Déconnecter
            </button>
            <button style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 12px', background: 'transparent', color: '#6366f1', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', marginLeft: 'auto' }}>
              <ExternalLink size={13} /> Voir les scénarios
            </button>
          </>
        ) : (
          <>
            <button onClick={onConnect} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', background: '#4f46e5', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', flex: 1, justifyContent: 'center' }}>
              <Power size={14} /> Connecter
            </button>
            <button style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 12px', background: 'transparent', color: '#6366f1', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <ExternalLink size={13} /> Voir les scénarios
            </button>
          </>
        )}
      </div>
    </div>
  );
}
