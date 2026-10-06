'use client';

import { useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import PasswordStrength from '@/components/ui/PasswordStrength';
import { evaluatePasswordStrength } from '@/lib/passwordValidation';

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const { isValid, score } = evaluatePasswordStrength(form.password);
    if (!isValid) {
      toast.error(
        'Mot de passe trop simple',
        'Le mot de passe doit comporter au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.'
      );
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/register', form);
      toast.success('Compte créé avec succès !', 'Vous allez être redirigé vers la page de connexion.');
      setTimeout(() => router.push('/login'), 1800);
    } catch (err: any) {
      const status = err?.response?.status;
      const errorMsg = err?.response?.data?.message;

      if (status === 409) {
        toast.error('Email déjà utilisé', 'Un compte existe déjà avec cette adresse email. Essayez de vous connecter.');
      } else if (status === 400 && errorMsg) {
        toast.error('Données invalides', errorMsg);
      } else {
        toast.error('Erreur lors de l\'inscription', 'Une erreur est survenue. Vérifiez vos informations et réessayez.');
      }
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const passwordEvaluation = evaluatePasswordStrength(form.password);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-100 w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-slate-800">Créer un compte</h1>
          <p className="text-sm text-slate-500 mt-1">Rejoignez MeetMind pour vos réunions intelligentes</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nom complet</label>
            <input
              type="text"
              placeholder="Ex: Jean Dupont"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              value={form.name}
              onChange={e => setForm({...form, name: e.target.value})}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Adresse email</label>
            <input
              type="email"
              placeholder="jean@entreprise.com"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              value={form.email}
              onChange={e => setForm({...form, email: e.target.value})}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mot de passe</label>
            <input
              type="password"
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              value={form.password}
              onChange={e => setForm({...form, password: e.target.value})}
              required
            />
            <PasswordStrength password={form.password} />
          </div>

          <button
            type="submit"
            disabled={loading || (form.password.length > 0 && !passwordEvaluation.isValid)}
            className="w-full mt-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-medium py-2.5 rounded-xl shadow-md shadow-blue-500/10 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? 'Création en cours...' : 'S\'inscrire'}
          </button>
        </form>

        <p className="text-center mt-6 text-sm text-slate-500">
          Déjà un compte ?{' '}
          <Link href="/login" className="text-blue-600 font-medium hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}