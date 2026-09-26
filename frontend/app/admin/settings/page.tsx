'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import {
  Settings, Key, Shield, Puzzle, Globe, Save, Plus,
  Eye, EyeOff, RefreshCw, AlertTriangle,
  Brain, Mic, Zap, Hash, Loader2, Copy, Check, Server,
  ToggleRight, ChevronDown, ChevronUp, Trash2
} from 'lucide-react';

/* Types */
interface Setting { key: string; value: string; }
type TabType = 'app' | 'mistral-ai' | 'integrations' | 'security' | 'advanced';

/* Style helpers matching other backoffice pages (light mode) */
const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1.5px solid #e2e8f0',
  borderRadius: 16,
  padding: 24,
  marginBottom: 20,
  boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.06)',
};

const label11: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: '#64748b',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  marginBottom: 6,
  display: 'block',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 10,
  fontSize: 13.5,
  color: '#1e293b',
  background: '#f8fafc',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s',
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 0',
  borderBottom: '1px solid #f1f5f9',
};

function SectionHeader({ icon, title, subtitle, color = '#6366f1' }: {
  icon: React.ReactNode; title: string; subtitle?: string; color?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 20 }}>
      <div style={{
        width: 38, height: 38, borderRadius: 10, flexShrink: 0,
        background: `${color}10`, color, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </div>
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>{title}</h2>
        {subtitle && <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>{subtitle}</p>}
      </div>
    </div>
  );
}

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle}
      style={{
        width: 44, height: 24, borderRadius: 12, border: 'none',
        background: on ? '#6366f1' : '#cbd5e1',
        cursor: 'pointer', position: 'relative', transition: 'all 0.2s',
        padding: 3, flexShrink: 0,
      }}
    >
      <div style={{
        width: 18, height: 18, borderRadius: '50%', background: '#fff',
        transform: on ? 'translateX(20px)' : 'translateX(0)',
        transition: 'transform 0.2s ease',
        boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
      }} />
    </button>
  );
}

function ApiKeyField({ label, description, keyName, value, placeholder, icon, color = '#6366f1', onSave }: {
  label: string; description: string; keyName: string; value: string;
  placeholder: string; icon: React.ReactNode; color?: string;
  onSave: (key: string, value: string) => Promise<void>;
}) {
  const [val, setVal] = useState(value);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setVal(value); }, [value]);

  const handleSave = async () => {
    setSaving(true);
    await onSave(keyName, val);
    setSaving(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const maskedVal = val ? val.slice(0, 6) + String.fromCharCode(8226).repeat(Math.max(0, val.length - 10)) + val.slice(-4) : '';

  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 18px', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: `${color}10`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {icon}
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1e293b' }}>{label}</p>
          <p style={{ margin: 0, fontSize: 11.5, color: '#64748b' }}>{description}</p>
        </div>
        <span style={{
          fontSize: 9.5, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
          background: val ? '#d1fae5' : '#f1f5f9',
          color: val ? '#065f46' : '#64748b', letterSpacing: '0.04em',
        }}>
          {val ? 'CONFIGURÉE' : 'NON DÉFINIE'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <input
            type={show ? 'text' : 'password'}
            value={val}
            onChange={e => setVal(e.target.value)}
            placeholder={placeholder}
            style={{ ...inputStyle, paddingRight: 80, background: '#ffffff' }}
          />
          <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', display: 'flex', gap: 4 }}>
            <button onClick={() => setShow(!show)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: 4, borderRadius: 6, display: 'flex', alignItems: 'center' }}>
              {show ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button onClick={handleCopy} style={{ background: 'none', border: 'none', cursor: 'pointer', color: copied ? '#10b981' : '#64748b', padding: 4, borderRadius: 6, display: 'flex', alignItems: 'center' }}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
        </div>
        <button onClick={handleSave} disabled={saving} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 8, border: 'none',
          background: '#6366f1', color: '#fff', fontSize: 12.5, fontWeight: 700,
          cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1, flexShrink: 0,
          transition: 'background 0.2s',
        }}
        onMouseEnter={e => e.currentTarget.style.background = '#4f46e5'}
        onMouseLeave={e => e.currentTarget.style.background = '#6366f1'}
        >
          {saving ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={13} />}
          {saving ? 'Sauvegarde...' : 'Sauvegarder'}
        </button>
      </div>
      {val && !show && <p style={{ margin: '6px 0 0', fontSize: 11, color: '#94a3b8', fontFamily: 'monospace' }}>{maskedVal}</p>}
    </div>
  );
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('app');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [showAdvancedEditor, setShowAdvancedEditor] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const toast = useToast();

  useEffect(() => { fetchSettings(); }, []);

  const fetchSettings = async () => {
    try {
      const res = await api.get('/settings');
      setSettings(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getVal = (key: string) => settings.find(s => s.key === key)?.value ?? '';
  const getBool = (key: string) => getVal(key) === 'true';

  const saveSetting = async (key: string, value: string) => {
    setSavingKey(key);
    try {
      await api.post('/settings', { key, value });
      setSettings(prev => {
        const idx = prev.findIndex(s => s.key === key);
        if (idx >= 0) {
          const u = [...prev];
          u[idx] = { key, value };
          return u;
        }
        return [...prev, { key, value }];
      });
      toast.success('Paramètre enregistré', `"${key}" a été mis à jour.`);
    } catch {
      toast.error('Erreur', `Impossible d'enregistrer "${key}".`);
    } finally {
      setSavingKey(null);
    }
  };

  const toggleSetting = (key: string) => saveSetting(key, getBool(key) ? 'false' : 'true');

  const handleAddRaw = async () => {
    if (!newKey || !newValue) return;
    await saveSetting(newKey, newValue);
    setNewKey('');
    setNewValue('');
  };

  const handleChange = (index: number, value: string) => {
    const updated = [...settings];
    updated[index].value = value;
    setSettings(updated);
  };

  const handleDeleteSetting = async (key: string) => {
    if (!confirm(`Voulez-vous vraiment supprimer le paramètre "${key}" ?`)) return;
    try {
      // Pour supprimer, on envoie une valeur vide ou une requête de suppression si supportée
      await api.post('/settings', { key, value: '' });
      setSettings(prev => prev.filter(s => s.key !== key));
      toast.success('Paramètre supprimé', `"${key}" a été vidé.`);
    } catch {
      toast.error('Erreur', 'Impossible de supprimer ce paramètre.');
    }
  };

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'app', label: 'Général', icon: <Server size={14} /> },
    { id: 'mistral-ai', label: 'Mistral AI (IA)', icon: <Brain size={14} /> },
    { id: 'integrations', label: 'Intégrations', icon: <Puzzle size={14} /> },
    { id: 'security', label: 'Sécurité & Accès', icon: <Shield size={14} /> },
    { id: 'advanced', label: 'Paramètres Bruts', icon: <Settings size={14} /> },
  ];

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f8fafc' }}>
      <Loader2 size={32} color="#6366f1" style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 36px', fontFamily: "'Inter','Segoe UI',sans-serif", color: '#1e293b' }}>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />

      <div style={{ marginBottom: 24 }}>
        <Link href="/admin" style={{ color: '#64748b', fontSize: 13, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          ← Retour au Backoffice
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg, #6366f1, #4f46e5)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(99,102,241,0.2)' }}>
            <Settings size={20} color="#fff" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: '#1e293b' }}>Configuration Système</h1>
            <p style={{ margin: '2px 0 0', fontSize: 13.5, color: '#64748b' }}>Gérez les variables de l'application, les modèles IA et les API de tiers</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 12, padding: '14px 16px', marginBottom: 24 }}>
        <AlertTriangle size={18} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#b45309' }}>Attention — Paramètres Système</p>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b', lineHeight: 1.5 }}>
            Ces paramètres sont enregistrés de façon permanente en base de données PostgreSQL et impactent le fonctionnement global de l'application.
          </p>
        </div>
      </div>

      {/* Tabs list (Light Theme style) */}
      <div style={{
        display: 'inline-flex', gap: 4, padding: 4,
        background: '#e2e8f0', borderRadius: 12,
        marginBottom: 24, flexWrap: 'wrap' as const,
      }}>
        {tabs.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, border: 'none',
              background: active ? '#ffffff' : 'transparent',
              color: active ? '#4f46e5' : '#475569', fontSize: 13, fontWeight: active ? 700 : 500,
              cursor: 'pointer', transition: 'all 0.2s',
              boxShadow: active ? '0 1px 3px 0 rgba(0,0,0,0.1)' : 'none',
            }}>
              {tab.icon} {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB: GENERAL */}
      {activeTab === 'app' && (
        <div style={{ maxWidth: 800 }}>
          <div style={cardStyle}>
            <SectionHeader icon={<Globe size={18} />} title="Paramètres Généraux" subtitle="Nom et langue globale de l'application" color="#3b82f6" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <span style={label11}>Nom de l'application</span>
                <input type="text" defaultValue={getVal('APP_NAME') || 'MeetMind'} style={inputStyle} onBlur={e => saveSetting('APP_NAME', e.target.value)} placeholder="MeetMind" />
              </div>
              <div>
                <span style={label11}>Langue par défaut</span>
                <select defaultValue={getVal('DEFAULT_LANGUAGE') || 'fr'} onChange={e => saveSetting('DEFAULT_LANGUAGE', e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                  <option value="ar">العربية</option>
                  <option value="de">Deutsch</option>
                </select>
              </div>
            </div>
          </div>

          <div style={cardStyle}>
            <SectionHeader icon={<ToggleRight size={18} />} title="Fonctionnalités de l'Application" subtitle="Cochez les modules du système à activer globalement" color="#8b5cf6" />
            {[
              { key: 'ALLOW_SELF_REGISTRATION', label: 'Inscription ouverte', desc: 'Permettre aux visiteurs de créer un compte sans invitation' },
              { key: 'AUTO_TRANSCRIPTION_ENABLED', label: 'Transcription automatique', desc: 'Déclencher la transcription automatique après chaque upload d\'enregistrement' },
              { key: 'AI_ANALYSIS_ENABLED', label: 'Analyse IA des réunions', desc: 'Produire les résumés et les plans d\'actions en utilisant l\'IA de Mistral' },
              { key: 'SEMANTIC_ANALYSIS_ENABLED', label: 'Analyse sémantique', desc: 'Extraire automatiquement les mots-clés et le ton des réunions' },
              { key: 'DIARIZATION_ENABLED', label: 'Diarisation (Séparation des voix)', desc: 'Distinguer et attribuer les segments parlés aux bons locuteurs' },
              { key: 'SLACK_INTEGRATION_ENABLED', label: 'Module Slack', desc: 'Activer le partage des résumés sur les channels Slack connectés' },
              { key: 'MAINTENANCE_MODE', label: 'Mode Maintenance', desc: 'Bloquer l\'accès aux utilisateurs non administrateurs' },
            ].map(({ key, label, desc }) => (
              <div key={key} style={{ ...rowStyle, gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: '#1e293b' }}>{label}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>{desc}</p>
                </div>
                {savingKey === key
                  ? <Loader2 size={16} color="#6366f1" style={{ animation: 'spin 1s linear infinite' }} />
                  : <Toggle on={getBool(key)} onToggle={() => toggleSetting(key)} />
                }
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: MISTRAL AI */}
      {activeTab === 'mistral-ai' && (
        <div style={{ maxWidth: 800 }}>
          <div style={cardStyle}>
            <SectionHeader icon={<Key size={18} />} title="Paramétrage Mistral AI" subtitle="Entrez vos clés API et modèles utilisés pour faire fonctionner l'assistant intelligent" color="#d97706" />
            
            <ApiKeyField
              label="Mistral API Key"
              description="Clé secrète requise pour toutes les requêtes LLM, transcriptions et embeddings"
              keyName="MISTRAL_API_KEY"
              value={getVal('MISTRAL_API_KEY')}
              placeholder="Ex: UBEUL43v4iKS..."
              icon={<Zap size={14} />}
              color="#d97706"
              onSave={saveSetting}
            />

            <div style={{ borderTop: '1px solid #f1f5f9', margin: '20px 0' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 14 }}>
              <div>
                <span style={label11}>Modèle LLM de synthèse</span>
                <input
                  type="text"
                  defaultValue={getVal('MISTRAL_LLM_MODEL') || 'mistral-large-latest'}
                  placeholder="mistral-large-latest"
                  style={inputStyle}
                  onBlur={e => saveSetting('MISTRAL_LLM_MODEL', e.target.value)}
                />
                <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>Utilisé pour les résumés et décisions</p>
              </div>
              <div>
                <span style={label11}>Modèle de transcription audio</span>
                <input
                  type="text"
                  defaultValue={getVal('MISTRAL_TRANSCRIPTION_MODEL') || 'voxtral-mini-latest'}
                  placeholder="voxtral-mini-latest"
                  style={inputStyle}
                  onBlur={e => saveSetting('MISTRAL_TRANSCRIPTION_MODEL', e.target.value)}
                />
                <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>Utilisé pour convertir la voix en texte</p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <span style={label11}>Modèle d'embedding sémantique</span>
                <input
                  type="text"
                  defaultValue={getVal('MISTRAL_EMBEDDING_MODEL') || 'mistral-embed'}
                  placeholder="mistral-embed"
                  style={inputStyle}
                  onBlur={e => saveSetting('MISTRAL_EMBEDDING_MODEL', e.target.value)}
                />
                <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>Utilisé pour la recherche intelligente et vectorielle</p>
              </div>
              <div>
                <span style={label11}>Taille max fichiers audio (MB)</span>
                <input
                  type="number"
                  defaultValue={getVal('MAX_FILE_SIZE_MB') || '500'}
                  placeholder="500"
                  style={inputStyle}
                  onBlur={e => saveSetting('MAX_FILE_SIZE_MB', e.target.value)}
                />
                <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>Taille limite pour l'import d'audio</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: INTEGRATIONS */}
      {activeTab === 'integrations' && (
        <div style={{ maxWidth: 800 }}>
          <div style={cardStyle}>
            <SectionHeader icon={<Puzzle size={18} />} title="Intégrations Externes" subtitle="Liaisons d'API de tiers connectés" color="#8b5cf6" />
            
            <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>Slack Integration</p>
            <ApiKeyField label="Slack Bot OAuth Token" description="Autorise le robot MeetMind à poster sur Slack" keyName="SLACK_BOT_TOKEN" value={getVal('SLACK_BOT_TOKEN')} placeholder="xoxb-..." icon={<Hash size={14} />} color="#4a154b" onSave={saveSetting} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 14 }}>
              <div>
                <span style={label11}>Slack Client ID</span>
                <input type="text" defaultValue={getVal('SLACK_CLIENT_ID')} placeholder="1138614070..." style={inputStyle} onBlur={e => saveSetting('SLACK_CLIENT_ID', e.target.value)} />
              </div>
              <div>
                <span style={label11}>Slack Client Secret</span>
                <input type="password" defaultValue={getVal('SLACK_CLIENT_SECRET')} placeholder="••••••••••••••" style={inputStyle} onBlur={e => saveSetting('SLACK_CLIENT_SECRET', e.target.value)} />
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', margin: '20px 0' }} />
            <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>Microsoft Graph / Teams</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <span style={label11}>Azure Client ID</span>
                <input type="text" defaultValue={getVal('AZURE_CLIENT_ID')} placeholder="ClientID..." style={inputStyle} onBlur={e => saveSetting('AZURE_CLIENT_ID', e.target.value)} />
              </div>
              <div>
                <span style={label11}>Azure Client Secret</span>
                <input type="password" defaultValue={getVal('AZURE_CLIENT_SECRET')} placeholder="Secret..." style={inputStyle} onBlur={e => saveSetting('AZURE_CLIENT_SECRET', e.target.value)} />
              </div>
              <div>
                <span style={label11}>Azure Tenant ID</span>
                <input type="text" defaultValue={getVal('AZURE_TENANT_ID')} placeholder="TenantID..." style={inputStyle} onBlur={e => saveSetting('AZURE_TENANT_ID', e.target.value)} />
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', margin: '20px 0' }} />
            <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>Zoom OAuth (Server-to-Server)</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div>
                <span style={label11}>Zoom Account ID</span>
                <input type="text" defaultValue={getVal('ZOOM_ACCOUNT_ID')} placeholder="Pxfn6ERAR..." style={inputStyle} onBlur={e => saveSetting('ZOOM_ACCOUNT_ID', e.target.value)} />
              </div>
              <div>
                <span style={label11}>Zoom Client ID</span>
                <input type="text" defaultValue={getVal('ZOOM_CLIENT_ID')} placeholder="ZoomClientID..." style={inputStyle} onBlur={e => saveSetting('ZOOM_CLIENT_ID', e.target.value)} />
              </div>
              <div>
                <span style={label11}>Zoom Client Secret</span>
                <input type="password" defaultValue={getVal('ZOOM_CLIENT_SECRET')} placeholder="ZoomSecret..." style={inputStyle} onBlur={e => saveSetting('ZOOM_CLIENT_SECRET', e.target.value)} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SECURITY */}
      {activeTab === 'security' && (
        <div style={{ maxWidth: 800 }}>
          <div style={cardStyle}>
            <SectionHeader icon={<Shield size={18} />} title="Sécurité & Politiques d'Accès" subtitle="Authentification, cycles d'expiration et verrous" color="#ef4444" />
            
            {[
              { key: 'REQUIRE_EMAIL_VERIFICATION', label: 'Vérification email requise', desc: 'Les utilisateurs doivent confirmer leur e-mail pour accéder aux réunions' },
              { key: 'FORCE_2FA_ADMIN', label: 'Double facteur (2FA) pour admins', desc: 'Imposer le 2FA à tous les comptes disposant du rôle Administrateur' },
              { key: 'ALLOW_GUEST_ACCESS', label: 'Accès invités', desc: 'Permettre le visionnage de rapports partagés sans inscription' },
            ].map(({ key, label, desc }) => (
              <div key={key} style={{ ...rowStyle, gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: '#1e293b' }}>{label}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>{desc}</p>
                </div>
                {savingKey === key
                  ? <Loader2 size={16} color="#6366f1" style={{ animation: 'spin 1s linear infinite' }} />
                  : <Toggle on={getBool(key)} onToggle={() => toggleSetting(key)} />
                }
              </div>
            ))}

            <div style={{ borderTop: '1px solid #f1f5f9', marginTop: 16, paddingTop: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div>
                  <span style={label11}>Durée de validité JWT (s)</span>
                  <input type="number" defaultValue={getVal('JWT_EXPIRY_SECONDS') || '86400'} placeholder="86400" style={inputStyle} onBlur={e => saveSetting('JWT_EXPIRY_SECONDS', e.target.value)} />
                </div>
                <div>
                  <span style={label11}>Email du contact Admin</span>
                  <input type="email" defaultValue={getVal('ADMIN_EMAIL')} placeholder="admin@entreprise.com" style={inputStyle} onBlur={e => saveSetting('ADMIN_EMAIL', e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ADVANCED */}
      {activeTab === 'advanced' && (
        <div style={{ maxWidth: 800 }}>
          {/* Form to add custom setting */}
          <div style={cardStyle}>
            <SectionHeader icon={<Plus size={18} />} title="Ajouter un paramètre système" subtitle="Déclarez une nouvelle variable stockée dans la table de configuration" color="#10b981" />
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' as const }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <span style={label11}>Clé (Key)</span>
                <input
                  type="text"
                  value={newKey}
                  onChange={e => setNewKey(e.target.value.toUpperCase().replace(/\s/g, '_'))}
                  placeholder="EX_CLE_SYSTEME"
                  style={{ ...inputStyle, fontFamily: 'monospace', background: '#ffffff' }}
                />
              </div>
              <div style={{ flex: 1.5, minWidth: 250 }}>
                <span style={label11}>Valeur (Value)</span>
                <input
                  type="text"
                  value={newValue}
                  onChange={e => setNewValue(e.target.value)}
                  placeholder="La valeur correspondante..."
                  style={{ ...inputStyle, background: '#ffffff' }}
                  onKeyDown={e => e.key === 'Enter' && handleAddRaw()}
                />
              </div>
              <button onClick={handleAddRaw} disabled={!newKey || !newValue} style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 8, border: 'none',
                background: (!newKey || !newValue) ? '#cbd5e1' : '#10b981',
                color: (!newKey || !newValue) ? '#64748b' : '#fff', fontSize: 13, fontWeight: 700,
                cursor: (!newKey || !newValue) ? 'not-allowed' : 'pointer', height: 38,
              }}>
                <Plus size={14} /> Ajouter
              </button>
            </div>
          </div>

          {/* List all settings */}
          <div style={cardStyle}>
            <button
              onClick={() => setShowAdvancedEditor(!showAdvancedEditor)}
              style={{
                width: '100%', background: 'none', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                color: '#1e293b', padding: 0
              }}
            >
              <SectionHeader
                icon={<Settings size={18} />}
                title="Éditeur de variables brutes"
                subtitle={`Base de données : ${settings.length} variable(s) de configuration`}
                color="#64748b"
              />
              {showAdvancedEditor ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
            </button>

            {showAdvancedEditor && (
              <div style={{ marginTop: 16 }}>
                <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
                  <p style={{ margin: 0, fontSize: 11.5, color: '#b45309' }}>
                    ⚠️ Édition directe : Les modifications modifient instantanément le comportement de l'API backend et des scripts python de transcription.
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {settings.length === 0 && (
                    <p style={{ color: '#64748b', fontSize: 13, textAlign: 'center', padding: '12px 0' }}>Aucun paramètre en base de données.</p>
                  )}
                  {settings.map((setting, index) => (
                    <div key={setting.key} style={{
                      display: 'flex', gap: 8, alignItems: 'center',
                      background: '#f8fafc', borderRadius: 10, padding: '10px 12px',
                      border: '1px solid #e2e8f0', flexWrap: 'wrap' as const,
                    }}>
                      <code style={{
                        fontSize: 11.5, color: '#4f46e5', fontFamily: 'monospace',
                        background: '#e0e7ff', padding: '3px 6px',
                        borderRadius: 5, flexShrink: 0, minWidth: 210, wordBreak: 'break-all' as const,
                      }}>
                        {setting.key}
                      </code>
                      <input
                        type={setting.key.includes('KEY') || setting.key.includes('SECRET') || setting.key.includes('TOKEN') || setting.key.includes('PASSWORD') ? 'password' : 'text'}
                        value={setting.value}
                        onChange={e => handleChange(index, e.target.value)}
                        style={{ ...inputStyle, flex: 1, background: '#ffffff', minWidth: 150 }}
                      />
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button onClick={() => saveSetting(setting.key, setting.value)} disabled={savingKey === setting.key} style={{
                          display: 'flex', alignItems: 'center', gap: 4, padding: '7px 12px', borderRadius: 7, border: 'none',
                          background: '#6366f1', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                        }}>
                          {savingKey === setting.key ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={11} />}
                          Sauver
                        </button>
                        <button onClick={() => handleDeleteSetting(setting.key)} style={{
                          padding: '7px', borderRadius: 7, border: 'none', background: '#fee2e2', color: '#ef4444', cursor: 'pointer',
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}