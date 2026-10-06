'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import {
  User,
  Mail,
  Shield,
  Users,
  Building2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import PasswordStrength from '@/components/ui/PasswordStrength';
import { evaluatePasswordStrength } from '@/lib/passwordValidation';

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    api.get('/auth/me')
      .then(res => setUser(res.data))
      .catch(() => router.push('/login'));
  }, []);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast('error', 'Les nouveaux mots de passe ne correspondent pas.');
      return;
    }
    const { isValid } = evaluatePasswordStrength(pwdForm.newPassword);
    if (!isValid) {
      showToast('error', 'Le mot de passe doit comporter au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/change-password', {
        oldPassword: pwdForm.oldPassword,
        newPassword: pwdForm.newPassword,
      });
      showToast('success', 'Mot de passe modifié avec succès !');
      setPwdForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setShowPasswordModal(false);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Erreur : vérifiez votre ancien mot de passe.';
      showToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const initials = user?.name
    ? user.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  const roleLabel: Record<string, string> = {
    ADMIN: 'Administrateur',
    MANAGER: 'Manager',
    EMPLOYEE: 'Employé',
  };

  const roleBadgeColor: Record<string, string> = {
    ADMIN: 'bg-purple-100 text-purple-700 border-purple-200',
    MANAGER: 'bg-blue-100 text-blue-700 border-blue-200',
    EMPLOYEE: 'bg-green-100 text-green-700 border-green-200',
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Chargement du profil…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translateY(-16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes scaleUp {
          from { opacity: 0; transform: scale(0.94) translateY(12px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        .anim-fade-slide { animation: fadeSlideDown 0.5s ease both; }
        .anim-fade-in    { animation: fadeIn 0.5s ease both; }
        .anim-scale-up   { animation: scaleUp 0.25s ease both; }
        .card-hover { transition: transform 0.2s ease, box-shadow 0.2s ease; }
        .card-hover:hover { transform: translateY(-2px); box-shadow: 0 12px 32px rgba(0,0,0,0.12); }
        .glass {
          background: var(--glass-bg);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid var(--border-glass);
        }
        .input-field {
          width: 100%;
          padding: 10px 40px 10px 14px;
          border: 1.5px solid var(--border-color);
          border-radius: 10px;
          font-size: 14px;
          background: var(--bg-input);
          color: var(--text-main);
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .input-field:focus {
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99,102,241,0.12);
          background: var(--bg-input);
        }
        .btn-primary {
          display: flex; align-items: center; gap: 8px;
          padding: 10px 22px;
          background: linear-gradient(135deg, #6366f1, #4f46e5);
          color: #fff;
          border: none;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.2s, transform 0.15s;
        }
        .btn-primary:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
        .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
        .btn-ghost {
          padding: 10px 22px;
          background: var(--bg-card);
          color: var(--text-muted);
          border: none;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s;
        }
        .btn-ghost:hover { background: var(--bg-card-deep); }
      `}</style>

      {/* Toast Notification */}
      {toast && (
        <div
          className="anim-fade-slide"
          style={{
            position: 'fixed', top: 24, right: 24, zIndex: 9999,
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '14px 20px',
            borderRadius: 12,
            boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
            background: toast.type === 'success' ? '#f0fdf4' : '#fef2f2',
            border: `1.5px solid ${toast.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
            color: toast.type === 'success' ? '#16a34a' : '#dc2626',
            fontSize: 14, fontWeight: 500,
            maxWidth: 360,
          }}
        >
          {toast.type === 'success'
            ? <CheckCircle2 size={18} />
            : <AlertCircle size={18} />
          }
          {toast.message}
        </div>
      )}

      {/* Password Change Modal */}
      {showPasswordModal && (
        <div
          className="anim-fade-in"
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowPasswordModal(false); }}
        >
          <div
            className="anim-scale-up"
            style={{
              background: 'var(--bg-card)',
              borderRadius: 20,
              padding: '32px',
              width: '100%',
              maxWidth: 440,
              boxShadow: '0 32px 80px rgba(0,0,0,0.22)',
            }}
          >
            {/* Modal header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--text-main)' }}>
                  Changer le mot de passe
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                  Choisissez un mot de passe fort et unique.
                </p>
              </div>
              <button
                onClick={() => setShowPasswordModal(false)}
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, padding: 6, cursor: 'pointer', color: 'var(--text-muted)', lineHeight: 1 }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Old password */}
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                  Ancien mot de passe
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showOld ? 'text' : 'password'}
                    className="input-field"
                    placeholder="••••••••"
                    value={pwdForm.oldPassword}
                    onChange={e => setPwdForm({ ...pwdForm, oldPassword: e.target.value })}
                    required
                  />
                  <button type="button" onClick={() => setShowOld(!showOld)}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                    {showOld ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* New password */}
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                  Nouveau mot de passe
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNew ? 'text' : 'password'}
                    className="input-field"
                    placeholder="••••••••"
                    value={pwdForm.newPassword}
                    onChange={e => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                    required
                  />
                  <button type="button" onClick={() => setShowNew(!showNew)}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <PasswordStrength password={pwdForm.newPassword} />
              </div>

              {/* Confirm password */}
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                  Confirmer le nouveau mot de passe
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    className="input-field"
                    placeholder="••••••••"
                    value={pwdForm.confirmPassword}
                    onChange={e => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                    required
                  />
                  <button type="button" onClick={() => setShowConfirm(!showConfirm)}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {pwdForm.confirmPassword && pwdForm.newPassword !== pwdForm.confirmPassword && (
                  <p style={{ fontSize: 12, color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <AlertCircle size={12} /> Les mots de passe ne correspondent pas.
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn-ghost" onClick={() => setShowPasswordModal(false)} style={{ flex: 1 }}>
                  Annuler
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={loading || !evaluatePasswordStrength(pwdForm.newPassword).isValid || pwdForm.newPassword !== pwdForm.confirmPassword}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  {loading ? (
                    <span style={{ display: 'inline-block', width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                  ) : (
                    <Lock size={15} />
                  )}
                  {loading ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Page */}
      <div style={{ minHeight: '100vh', background: 'var(--bg-page)', padding: '40px 24px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>

          {/* ── Hero Card ── */}
          <div
            className="anim-fade-slide card-hover"
            style={{
              borderRadius: 24,
              overflow: 'hidden',
              boxShadow: '0 8px 32px rgba(99,102,241,0.14)',
            }}
          >
            {/* Gradient banner */}
            <div style={{
              background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #2563eb 100%)',
              height: 130,
              position: 'relative',
            }}>
              {/* Decorative circles */}
              <div style={{ position: 'absolute', top: -40, right: -40, width: 180, height: 180, borderRadius: '50%', background: 'rgba(255,255,255,0.07)' }} />
              <div style={{ position: 'absolute', bottom: -30, left: 100, width: 120, height: 120, borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} />
            </div>

            {/* White content area */}
            <div className="glass" style={{ padding: '0 32px 28px', position: 'relative' }}>
              {/* Avatar */}
              <div style={{
                position: 'absolute',
                top: -48,
                left: 32,
                width: 96, height: 96,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                border: '4px solid var(--bg-card)',
                boxShadow: '0 4px 16px rgba(99,102,241,0.35)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 34, fontWeight: 800, color: '#fff',
                letterSpacing: '-1px',
              }}>
                {initials}
              </div>

              {/* Name + role */}
              <div style={{ paddingTop: 60, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    {user.name}
                  </h1>
                  <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>{user.email}</p>
                </div>
                <span style={{
                  padding: '6px 14px',
                  borderRadius: 99,
                  fontSize: 13, fontWeight: 600,
                  border: '1.5px solid',
                  display: 'inline-block',
                }}
                  className={roleBadgeColor[user.role] || 'bg-gray-100 text-gray-700 border-gray-200'}
                >
                  {roleLabel[user.role] || user.role}
                </span>
              </div>
            </div>
          </div>

          {/* ── Info Cards ── */}
          <div
            className="anim-fade-slide"
            style={{ animationDelay: '0.08s', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}
          >
            {/* Email */}
            <div className="glass card-hover" style={{ borderRadius: 16, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#6366f1,#818cf8)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Mail size={18} color="#fff" />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Email</p>
                <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--text-main)', wordBreak: 'break-all' }}>{user.email}</p>
              </div>
            </div>

            {/* Rôle */}
            <div className="glass card-hover" style={{ borderRadius: 16, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#8b5cf6,#a78bfa)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Shield size={18} color="#fff" />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary) ', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rôle</p>
                <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{roleLabel[user.role] || user.role}</p>
              </div>
            </div>

            {/* Équipe */}
            <div className="glass card-hover" style={{ borderRadius: 16, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#0ea5e9,#38bdf8)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={18} color="#fff" />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Équipe</p>
                <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>{user.team?.name || 'Aucune'}</p>
              </div>
            </div>

            {/* Département */}
            <div className="glass card-hover" style={{ borderRadius: 16, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#10b981,#34d399)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Building2 size={18} color="#fff" />
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Département</p>
                <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--text-main)  ' }}>
                  {user.team?.department?.name || user.department?.name || 'Non assigné'}
                </p>
              </div>
            </div>
          </div>

          {/* ── Confidentialité & Sécurité ── */}
          <div
            className="glass anim-fade-slide card-hover"
            style={{ animationDelay: '0.16s', borderRadius: 20, padding: '28px 32px', boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}
          >
            {/* Section header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 22 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 14,
                background: 'linear-gradient(135deg, #ef4444, #f97316)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(239,68,68,0.25)',
              }}>
                <Shield size={22} color="#fff" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text-main)' }}>
                  Confidentialité et Sécurité
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                  Gérez la sécurité de votre compte
                </p>
              </div>
            </div>

            <div style={{ height: 1, background: 'linear-gradient(90deg, var(--border-color), transparent)', marginBottom: 22 }} />

            {/* Password row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{
                  width: 46, height: 46, borderRadius: 13,
                  background: 'var(--bg-input)', border: '1.5px solid var(--border-color)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Lock size={20} color="#64748b" />
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--text-main)' }}>Mot de passe</p>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Dernière modification inconnue</p>
                </div>
              </div>
              <button
                onClick={() => setShowPasswordModal(true)}
                className="btn-primary"
              >
                <Lock size={15} />
                Changer le mot de passe
              </button>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
