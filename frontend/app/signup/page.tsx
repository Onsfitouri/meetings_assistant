'use client';

import { useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast, ToastContainer } from '@/components/ui/Toast';

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const toast = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/register', form);
      toast.success('Compte créé avec succès !', 'Vous allez être redirigé vers la page de connexion.');
      setTimeout(() => router.push('/login'), 1800);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409) {
        toast.error('Email déjà utilisé', 'Un compte existe déjà avec cette adresse email. Essayez de vous connecter.');
      } else {
        toast.error('Erreur lors de l\'inscription', 'Une erreur est survenue. Vérifiez vos informations et réessayez.');
      }
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold mb-6 text-center">Inscription</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Nom complet"
            className="w-full p-2 border rounded"
            onChange={e => setForm({...form, name: e.target.value})}
            required
          />
          <input
            type="email"
            placeholder="Email"
            className="w-full p-2 border rounded"
            onChange={e => setForm({...form, email: e.target.value})}
            required
          />
          <input
            type="password"
            placeholder="Mot de passe"
            className="w-full p-2 border rounded"
            onChange={e => setForm({...form, password: e.target.value})}
            required
          />
          <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700">
            S'inscrire
          </button>
        </form>
        <p className="text-center mt-4 text-sm">
          Déjà un compte ? <Link href="/login" className="text-blue-600 hover:underline">Se connecter</Link>
        </p>
      </div>
    </div>
  );
}