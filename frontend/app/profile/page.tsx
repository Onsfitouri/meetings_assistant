'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [pwdForm, setPwdForm] = useState({ oldPassword: '', newPassword: '' });
  const router = useRouter();

  useEffect(() => {
    api.get('/auth/me').then(res => setUser(res.data)).catch(() => router.push('/login'));
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', pwdForm);
      alert('Mot de passe modifié !');
      setPwdForm({ oldPassword: '', newPassword: '' });
    } catch (err) {
      alert('Erreur : vérifiez votre ancien mot de passe.');
    }
  };

  if (!user) return <div className="p-8">Chargement...</div>;

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        
        {/* Infos Profil */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-bold mb-4">Mon Profil</h2>
          <div className="space-y-2">
            <p><strong>Nom :</strong> {user.name}</p>
            <p><strong>Email :</strong> {user.email}</p>
            <p><strong>Rôle :</strong> {user.role}</p>
            <p><strong>Équipe :</strong> {user.team?.name || 'Aucune'}</p>
          </div>
        </div>

        {/* Changer Mot de Passe */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-bold mb-4">Changer le mot de passe</h2>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <input
              type="password"
              placeholder="Ancien mot de passe"
              className="w-full p-2 border rounded"
              value={pwdForm.oldPassword}
              onChange={e => setPwdForm({...pwdForm, oldPassword: e.target.value})}
              required
            />
            <input
              type="password"
              placeholder="Nouveau mot de passe"
              className="w-full p-2 border rounded"
              value={pwdForm.newPassword}
              onChange={e => setPwdForm({...pwdForm, newPassword: e.target.value})}
              required
            />
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
              Mettre à jour
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}