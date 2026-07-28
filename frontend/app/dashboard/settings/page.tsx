'use client';

import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { useThemeAndLang } from '@/context/ThemeAndLangContext';
import {
  Globe, Shield, Bell, Cpu, CreditCard, Check,
  RefreshCw, Zap, CheckCircle2, HardDrive, Mic,
  Sun, Moon, Key, Lock
} from 'lucide-react';

type TabType = 'general' | 'notifications' | 'integrations' | 'billing';

interface UsageStats {
  transcriptionHours: number;
  transcriptionCount: number;
  totalMeetings: number;
  aiCallsCount: number;
  storageUsedGb: number;
  storageMaxGb: number;
  userRole: string;
  teamName: string | null;
}

/* ─── Shared style helpers ─────────────────────────────────────── */
const card: React.CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: 20,
  padding: 28,
  marginBottom: 20,
};

const cardDeep: React.CSSProperties = {
  background: 'var(--bg-card-deep)',
  border: '1px solid var(--border-color)',
  borderRadius: 16,
  padding: 20,
};

const label12: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: '#64748b',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  marginBottom: 6,
  display: 'block',
};

const sectionRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '14px 0',
  borderBottom: '1px solid rgba(30,58,95,0.6)',
};

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="toggle"
      style={{
        width: 48, height: 26, borderRadius: 13, border: 'none',
        background: on ? 'linear-gradient(135deg, #3b82f6, #6366f1)' : 'var(--border-color)',
        cursor: 'pointer', position: 'relative', transition: 'all 0.2s',
        padding: 3, flexShrink: 0,
        boxShadow: on ? '0 0 12px rgba(59,130,246,0.4)' : 'none',
      }}
    >
      <div style={{
        width: 20, height: 20, borderRadius: '50%', background: '#fff',
        transform: on ? 'translateX(22px)' : 'translateX(0)',
        transition: 'transform 0.2s ease',
        boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
      }} />
    </button>
  );
}

function SectionHeader({ icon, title, color = '#3b82f6' }: { icon: React.ReactNode; title: string; color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
      <div style={{
        width: 38, height: 38, borderRadius: 10,
        background: `${color}20`, color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: `0 0 12px ${color}20`,
      }}>
        {icon}
      </div>
      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-main)' }}>{title}</h2>
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div style={{ marginBottom: 16 }}>
      <span style={label12}>{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          width: '100%', padding: '10px 14px', borderRadius: 10,
          background: 'var(--bg-input)', border: '1px solid var(--border-color)',
          color: 'var(--text-main)', fontSize: 14, cursor: 'pointer',
          outline: 'none',
        }}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export default function SettingsPage() {
  const { darkMode, setDarkMode, language, setLanguage, t } = useThemeAndLang();

  const [activeTab, setActiveTab] = useState<TabType>('general');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const [timezone, setTimezone] = useState('Europe/Paris (UTC+1)');
  const [dateFormat, setDateFormat] = useState('JJ/MM/AAAA');
  const [autoTranscribe, setAutoTranscribe] = useState(true);
  const [twoFactor, setTwoFactor] = useState(false);
  const [shareAnalytics, setShareAnalytics] = useState(true);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [emailTranscription, setEmailTranscription] = useState(true);
  const [emailWeeklyReport, setEmailWeeklyReport] = useState(false);
  const [inAppAlerts, setInAppAlerts] = useState(true);

  const [apiKey] = useState('pfe_sk_live_99f82a17b4c029e');
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    async function load() {
      setLoadingUsage(true);
      try {
        const prefsRes = await api.get('/settings/my-prefs');
        const p = prefsRes.data;
        if (p.timezone) setTimezone(p.timezone);
        if (p.dateFormat) setDateFormat(p.dateFormat);
        if (p.autoTranscribe !== undefined) setAutoTranscribe(p.autoTranscribe === 'true');
        if (p.twoFactor !== undefined) setTwoFactor(p.twoFactor === 'true');
        if (p.shareAnalytics !== undefined) setShareAnalytics(p.shareAnalytics === 'true');
        if (p.emailTranscription !== undefined) setEmailTranscription(p.emailTranscription === 'true');
        if (p.emailWeeklyReport !== undefined) setEmailWeeklyReport(p.emailWeeklyReport === 'true');
        if (p.inAppAlerts !== undefined) setInAppAlerts(p.inAppAlerts === 'true');
        const usageRes = await api.get('/settings/usage');
        setUsage(usageRes.data);
      } catch { /* fallback */ }
      finally { setLoadingUsage(false); }
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post('/settings/my-prefs', {
        language, timezone, dateFormat, darkMode,
        autoTranscribe, twoFactor, shareAnalytics,
        emailTranscription, emailWeeklyReport, inAppAlerts,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 6) { setPasswordMsg({ type: 'error', text: 'Mot de passe trop court (min 6 car).' }); return; }
    if (newPassword !== confirmPassword) { setPasswordMsg({ type: 'error', text: 'Les mots de passe ne correspondent pas.' }); return; }
    try {
      const meRes = await api.get('/auth/me');
      await api.patch(`/users/${meRes.data.id}`, { password: newPassword });
      setPasswordMsg({ type: 'success', text: 'Mot de passe mis à jour !' });
      setTimeout(() => { setShowPasswordModal(false); setOldPassword(''); setNewPassword(''); setConfirmPassword(''); setPasswordMsg(null); }, 1500);
    } catch (err: any) {
      setPasswordMsg({ type: 'error', text: err.response?.data?.message || 'Erreur.' });
    }
  };

  const tabs: { id: TabType; label: string }[] = [
    { id: 'general', label: t('general') },
    { id: 'notifications', label: t('notifications') },
    { id: 'integrations', label: t('integrations') },
    { id: 'billing', label: t('billing') },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-page)', padding: '32px 40px', fontFamily: "'Inter','Segoe UI',sans-serif", color: 'var(--text-main)' }}>

      {/* ── Header ── */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
          {t('settings')}
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 14, color: '#64748b' }}>
          {t('manage_prefs')}
        </p>
      </div>

      {/* ── Toast ── */}
      {savedSuccess && (
        <div style={{
          marginBottom: 20, padding: '12px 20px', borderRadius: 12,
          background: 'rgba(16,185,129,0.12)', border: '1px solid #10b981',
          color: '#34d399', fontSize: 13, fontWeight: 600,
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <CheckCircle2 size={16} /> {t('saved_success')}
        </div>
      )}

      {/* ── Tab bar ── */}
      <div style={{
        display: 'inline-flex', gap: 4, padding: 5,
        background: 'var(--bg-card-deep)', borderRadius: 14,
        border: '1px solid var(--border-color)', marginBottom: 28,
      }}>
        {tabs.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '9px 22px', borderRadius: 10, border: 'none',
                background: active ? 'linear-gradient(135deg, #3b82f6, #6366f1)' : 'transparent',
                color: active ? '#fff' : '#64748b',
                fontSize: 13.5, fontWeight: active ? 700 : 500,
                cursor: 'pointer', transition: 'all 0.2s',
                boxShadow: active ? '0 4px 12px rgba(59,130,246,0.35)' : 'none',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ══ TAB: GÉNÉRAL ══ */}
      {activeTab === 'general' && (
        <div style={{ maxWidth: 780 }}>

          {/* Card: Préférences */}
          <div style={card}>
            <SectionHeader icon={<Globe size={20} />} title={t('general_prefs')} color="#3b82f6" />

            <SelectField
              label={t('language')}
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'Français', label: 'Français' },
                { value: 'English', label: 'English' },
                { value: 'العربية', label: 'العربية (Arabe)' },
              ]}
            />
            <SelectField
              label={t('timezone')}
              value={timezone}
              onChange={setTimezone}
              options={[
                { value: 'Europe/Paris (UTC+1)', label: 'Europe/Paris (UTC+1)' },
                { value: 'Africa/Tunis (UTC+1)', label: 'Africa/Tunis (UTC+1)' },
                { value: 'UTC', label: 'UTC' },
                { value: 'America/New_York (UTC-5)', label: 'America/New_York (UTC-5)' },
              ]}
            />
            <SelectField
              label={t('date_format')}
              value={dateFormat}
              onChange={setDateFormat}
              options={[
                { value: 'JJ/MM/AAAA', label: 'JJ/MM/AAAA — 24/07/2026' },
                { value: 'AAAA-MM-JJ', label: 'AAAA-MM-JJ — 2026-07-24' },
                { value: 'MM/JJ/AAAA', label: 'MM/JJ/AAAA — 07/24/2026' },
              ]}
            />

            {/* Dark Mode row */}
            <div style={sectionRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: '#6366f120', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {darkMode ? <Moon size={17} color="#818cf8" /> : <Sun size={17} color="#f59e0b" />}
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('dark_mode')}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('dark_mode_sub')}</p>
                </div>
              </div>
              <Toggle on={darkMode} onToggle={() => setDarkMode(!darkMode)} />
            </div>

            {/* Auto-transcribe row */}
            <div style={{ ...sectionRow, borderBottom: 'none' }}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('auto_transcribe')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('auto_transcribe_sub')}</p>
              </div>
              <Toggle on={autoTranscribe} onToggle={() => setAutoTranscribe(!autoTranscribe)} />
            </div>
          </div>

          {/* Card: Confidentialité */}
          <div style={card}>
            <SectionHeader icon={<Shield size={20} />} title={t('privacy_sec')} color="#8b5cf6" />

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('two_factor')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('two_factor_sub')}</p>
              </div>
              <Toggle on={twoFactor} onToggle={() => setTwoFactor(!twoFactor)} />
            </div>

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('share_analytics')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('share_analytics_sub')}</p>
              </div>
              <Toggle on={shareAnalytics} onToggle={() => setShareAnalytics(!shareAnalytics)} />
            </div>

            <div style={{ paddingTop: 16 }}>
              <button
                onClick={() => setShowPasswordModal(true)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '9px 18px', borderRadius: 10,
                  background: 'var(--bg-input)', border: '1px solid var(--border-color)',
                  color: 'var(--text-muted)', fontSize: 13, fontWeight: 600,
                  cursor: 'pointer', transition: 'all 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.color = '#60a5fa'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
              >
                <Lock size={14} /> {t('change_password')}
              </button>
            </div>
          </div>

          {/* Save button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '11px 28px', borderRadius: 12,
                background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
                border: 'none', color: '#fff', fontSize: 14, fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: '0 6px 20px rgba(59,130,246,0.35)',
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving ? <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={15} />}
              {saving ? 'Enregistrement…' : t('save_changes')}
            </button>
          </div>
        </div>
      )}

      {/* ══ TAB: NOTIFICATIONS ══ */}
      {activeTab === 'notifications' && (
        <div style={{ maxWidth: 780 }}>
          <div style={card}>
            <SectionHeader icon={<Bell size={20} />} title={t('notifications')} color="#f59e0b" />

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('email_transcription')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('email_transcription_sub')}</p>
              </div>
              <Toggle on={emailTranscription} onToggle={() => setEmailTranscription(!emailTranscription)} />
            </div>

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('weekly_report')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('weekly_report_sub')}</p>
              </div>
              <Toggle on={emailWeeklyReport} onToggle={() => setEmailWeeklyReport(!emailWeeklyReport)} />
            </div>

            <div style={{ ...sectionRow, borderBottom: 'none' }}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('in_app_alerts')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('in_app_alerts_sub')}</p>
              </div>
              <Toggle on={inAppAlerts} onToggle={() => setInAppAlerts(!inAppAlerts)} />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button onClick={handleSave} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 28px', borderRadius: 12, background: 'linear-gradient(135deg, #3b82f6, #6366f1)', border: 'none', color: '#fff', fontSize: 14, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', boxShadow: '0 6px 20px rgba(59,130,246,0.35)' }}>
              {saving ? <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={15} />}
              {t('save_notifications')}
            </button>
          </div>
        </div>
      )}

      {/* ══ TAB: INTÉGRATIONS ══ */}
      {activeTab === 'integrations' && (
        <div style={{ maxWidth: 780 }}>
          <div style={card}>
            <SectionHeader icon={<Cpu size={20} />} title={t('video_platforms')} color="#10b981" />

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('zoom_webhooks')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('zoom_sub')}</p>
              </div>
              <span style={{ padding: '4px 14px', borderRadius: 20, background: 'rgba(16,185,129,0.15)', color: '#10b981', fontSize: 12, fontWeight: 700, border: '1px solid rgba(16,185,129,0.3)' }}>{t('active')}</span>
            </div>

            <div style={sectionRow}>
              <div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{t('jitsi_meet')}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{t('jitsi_sub')}</p>
              </div>
              <span style={{ padding: '4px 14px', borderRadius: 20, background: 'rgba(16,185,129,0.15)', color: '#10b981', fontSize: 12, fontWeight: 700, border: '1px solid rgba(16,185,129,0.3)' }}>{t('connected')}</span>
            </div>

            <div style={{ paddingTop: 20, borderTop: '1px solid rgba(30,58,95,0.6)' }}>
              <span style={label12}>{t('api_key')}</span>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  readOnly value={apiKey}
                  style={{
                    flex: 1, padding: '10px 14px', borderRadius: 10,
                    background: '#0f172a', border: '1px solid #1e3a5f',
                    color: '#64748b', fontFamily: 'monospace', fontSize: 13,
                  }}
                />
                <button
                  onClick={() => { navigator.clipboard.writeText(apiKey); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}
                  style={{
                    padding: '10px 16px', borderRadius: 10,
                    background: copiedKey ? 'rgba(16,185,129,0.2)' : '#1e3a5f',
                    border: `1px solid ${copiedKey ? '#10b981' : '#334155'}`,
                    color: copiedKey ? '#10b981' : '#f1f5f9', fontSize: 12,
                    fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
                  }}
                >
                  {copiedKey ? '✓ ' + t('copied') : t('copy')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ TAB: FACTURATION ══ */}
      {activeTab === 'billing' && (
        <div style={{ maxWidth: 780 }}>
          <div style={card}>
            <SectionHeader icon={<CreditCard size={20} />} title={t('billing_title')} color="#8b5cf6" />
            <p style={{ margin: '-8px 0 20px', fontSize: 12.5, color: '#475569' }}>{t('billing_sub')}</p>

            {loadingUsage ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#475569' }}>
                <RefreshCw size={22} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
                <p>Calcul des quotas en cours…</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>

                {/* Heures transcrites */}
                <div style={cardDeep}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(59,130,246,0.15)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Mic size={16} />
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-sub)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('transcribed_hours')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: 'var(--text-main)' }}>
                    {usage?.transcriptionHours ?? 0}
                    <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 6 }}>h</span>
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{usage?.transcriptionCount ?? 0} enregistrements en DB</p>
                </div>

                {/* Appels IA */}
                <div style={cardDeep}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Zap size={16} />
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-sub) ', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('ai_evaluations')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: 'var(--text-main)' }}>
                    {usage?.aiCallsCount ?? 0}
                    <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 6 }}>appels</span>
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>Évaluations Mistral/Groq en DB</p>
                </div>

                {/* Stockage MinIO */}
                <div style={cardDeep}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(16,185,129,0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <HardDrive size={16} />
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-sub)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('minio_storage')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: 'var(--text-main)' }}>
                    {usage?.storageUsedGb ?? 0}
                    <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 6 }}>GB / {usage?.storageMaxGb ?? 50} GB</span>
                  </p>
                  <div style={{ width: '100%', height: 5, background: '#1e3a5f', borderRadius: 3, marginTop: 10 }}>
                    <div style={{
                      height: '100%', borderRadius: 3,
                      width: `${Math.min(((usage?.storageUsedGb ?? 0) / (usage?.storageMaxGb ?? 50)) * 100, 100)}%`,
                      background: 'linear-gradient(90deg, #10b981, #34d399)',
                    }} />
                  </div>
                </div>

                {/* Profil & Plan */}
                <div style={cardDeep}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(139,92,246,0.15)', color: '#8b5cf6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Shield size={16} />
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-sub)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('profile_plan')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-main)' }}>
                    {usage?.userRole?.toUpperCase() ?? 'EMPLOYEE'}
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                    Équipe : <strong>{usage?.teamName ?? 'Aucune'}</strong>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Modal mot de passe ── */}
      {showPasswordModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(7,15,30,0.85)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        }}>
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 20,
            width: '100%', maxWidth: 440, padding: 28,
            boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(99,102,241,0.15)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Key size={18} />
              </div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-main)' }}>{t('change_password')}</h3>
            </div>

            {passwordMsg && (
              <div style={{ padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13, background: passwordMsg.type === 'success' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: passwordMsg.type === 'success' ? '#34d399' : '#f87171', border: `1px solid ${passwordMsg.type === 'success' ? '#10b981' : '#ef4444'}` }}>
                {passwordMsg.text}
              </div>
            )}

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                { label: 'Mot de passe actuel', value: oldPassword, onChange: setOldPassword },
                { label: 'Nouveau mot de passe', value: newPassword, onChange: setNewPassword },
                { label: 'Confirmer le nouveau mot de passe', value: confirmPassword, onChange: setConfirmPassword },
              ].map(({ label, value, onChange }) => (
                <div key={label}>
                  <span style={label12}>{label}</span>
                  <input
                    type="password" required value={value}
                    onChange={e => onChange(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 10, background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: 14, boxSizing: 'border-box' }}
                  />
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" onClick={() => setShowPasswordModal(false)} style={{ padding: '8px 18px', borderRadius: 10, background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 13 }}>
                  Annuler
                </button>
                <button type="submit" style={{ padding: '8px 20px', borderRadius: 10, background: 'linear-gradient(135deg, #3b82f6, #6366f1)', border: 'none', color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>
                  Valider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
