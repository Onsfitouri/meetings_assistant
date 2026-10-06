'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
import { Lock, CheckCircle2, ShieldCheck, Zap, Rocket } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import PasswordStrength from '@/components/ui/PasswordStrength';
import { evaluatePasswordStrength } from '@/lib/passwordValidation';

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '12px 16px', border: '1.5px solid #e2e8f0',
  borderRadius: 12, fontSize: 14, color: '#1e293b', background: '#f8fafc',
  outline: 'none', transition: 'all 0.2s',
};

function SetupAccountContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const token = searchParams.get('token');

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<'verify' | 'setup' | 'success'>('verify');

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    api.get(`/users/setup/${token}`)
      .then(res => {
        setUser(res.data);
        setStep('setup');
      })
      .catch(err => {
        console.error(err);
        toast.error('Lien invalide', 'Ce lien d\'invitation est invalide ou a expiré.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error('Erreur', 'Les mots de passe ne correspondent pas.');
      return;
    }
    const { isValid } = evaluatePasswordStrength(password);
    if (!isValid) {
      toast.error('Mot de passe trop simple', 'Le mot de passe doit comporter au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.');
      return;
    }

    setSaving(true);
    try {
      await api.post(`/users/setup/${token}`, { password });
      setStep('success');
      setTimeout(() => router.push('/login'), 3000);
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible de configurer le compte.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f8fafc' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 40, height: 40, border: '3px solid #f1f5f9', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
          <p style={{ color: '#64748b', fontSize: 14, fontWeight: 500 }}>Vérification de l'invitation...</p>
        </div>
      </div>
    );
  }

  if (!token || (step === 'verify' && !user)) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f8fafc', padding: 20 }}>
        <div style={{ background: '#fff', padding: 40, borderRadius: 24, boxShadow: '0 20px 50px rgba(0,0,0,0.05)', textAlign: 'center', maxWidth: 400 }}>
          <div style={{ width: 64, height: 64, background: '#e0e7ff', color: '#6366f1', borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Lock size={32} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Lien invalide</h1>
          <p style={{ color: '#64748b', fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
            Ce lien d'invitation est incorrect ou a expiré. Veuillez contacter votre administrateur pour recevoir une nouvelle invitation.
          </p>
          <button onClick={() => router.push('/login')} style={{ width: '100%', padding: '12px', borderRadius: 12, background: '#f1f5f9', color: '#475569', border: 'none', fontWeight: 600, cursor: 'pointer' }}>
            Retour à la connexion
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes slideIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .animate-in { animation: slideIn 0.5s ease-out forwards; }
        .inp:focus { border-color: #6366f1 !important; box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.1); background: #fff !important; }
      `}</style>

      <div className="animate-in" style={{ width: '100%', maxWidth: 900, display: 'grid', gridTemplateColumns: '1.2fr 1fr', background: '#fff', borderRadius: 32, overflow: 'hidden', boxShadow: '0 40px 100px rgba(15, 23, 42, 0.1)' }}>
        
        {/* Onboarding Side */}
        <div style={{ padding: 48, background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#fff', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -100, right: -100, width: 300, height: 300, background: 'radial-gradient(circle, rgba(99, 102, 241, 0.15) 0%, transparent 70%)' }} />
          
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 40 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg, #6366f1, #4f46e5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Rocket size={20} color="#fff" />
              </div>
              <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.5 }}>MeetMind</span>
            </div>

            <h2 style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, marginBottom: 24 }}>
              Bienvenue parmi nous, <span style={{ color: '#6366f1' }}>{user.name.split(' ')[0]}</span> !
            </h2>
            
            <p style={{ color: '#94a3b8', fontSize: 16, lineHeight: 1.6, marginBottom: 40 }}>
              Votre espace de travail intelligent est prêt. Découvrez une nouvelle façon de gérer vos réunions.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {[
                { icon: Zap, title: 'Synthèse Automatique', desc: 'Ne prenez plus de notes, l\'IA s\'en occupe pour vous.' },
                { icon: ShieldCheck, title: 'Sécurité Maximale', desc: 'Vos données sont chiffrées et protégées en permanence.' },
                { icon: CheckCircle2, title: 'Actions Clés', desc: 'Identifiez instantanément les décisions importantes.' }
              ].map((item, i) => (
                <div key={i} style={{ display: 'flex', gap: 16 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <item.icon size={20} color="#6366f1" />
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700 }}>{item.title}</h4>
                    <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Setup Side */}
        <div style={{ padding: 48, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {step === 'setup' ? (
            <div key="setup-form">
              <h3 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>Configurez votre accès</h3>
              <p style={{ color: '#64748b', fontSize: 14, marginBottom: 32 }}>Choisissez un mot de passe sécurisé pour votre compte.</p>

              <form onSubmit={handleSetup} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: 8 }}>Mot de passe</label>
                  <div style={{ position: 'relative' }}>
                    <Lock size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input className="inp" type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required style={{ ...inputStyle, paddingLeft: 44 }} />
                  </div>
                  <PasswordStrength password={password} />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: 8 }}>Confirmer le mot de passe</label>
                  <div style={{ position: 'relative' }}>
                    <Lock size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input className="inp" type="password" placeholder="••••••••" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required style={{ ...inputStyle, paddingLeft: 44 }} />
                  </div>
                </div>

                <button type="submit" disabled={saving || !evaluatePasswordStrength(password).isValid || password !== confirmPassword} style={{ 
                  marginTop: 12, padding: '14px', borderRadius: 14, 
                  background: 'linear-gradient(135deg, #6366f1, #4f46e5)', 
                  color: '#fff', border: 'none', fontWeight: 700, fontSize: 15,
                  cursor: (saving || !evaluatePasswordStrength(password).isValid || password !== confirmPassword) ? 'not-allowed' : 'pointer',
                  boxShadow: '0 10px 25px rgba(99, 102, 241, 0.25)',
                  transition: 'all 0.2s', opacity: (saving || !evaluatePasswordStrength(password).isValid || password !== confirmPassword) ? 0.6 : 1
                }}>
                  {saving ? 'Configuration...' : 'Finaliser mon compte'}
                </button>
              </form>
            </div>
          ) : (
            <div key="success-msg" style={{ textAlign: 'center' }}>
              <div style={{ width: 80, height: 80, background: '#f0fdf4', color: '#16a34a', borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                <CheckCircle2 size={40} />
              </div>
              <h3 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>C'est prêt !</h3>
              <p style={{ color: '#64748b', fontSize: 15, lineHeight: 1.6, marginBottom: 32 }}>
                Votre compte a été configuré avec succès. Vous allez être redirigé vers la page de connexion dans quelques instants.
              </p>
              <button onClick={() => router.push('/login')} style={{ width: '100%', padding: '14px', borderRadius: 14, background: '#0f172a', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}>
                Se connecter maintenant
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SetupAccountPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <SetupAccountContent />
    </Suspense>
  );
}
