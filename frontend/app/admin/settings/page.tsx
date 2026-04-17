'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';

interface Setting {
  key: string;
  value: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleAddSetting = async () => {
    if (!newKey || !newValue) return;
    try {
      await api.post('/settings', { key: newKey, value: newValue });
      setNewKey('');
      setNewValue('');
      fetchSettings(); // Rafraîchir la liste
    } catch (e) { console.error(e); }
    };
  const fetchSettings = async () => {
    try {
      const res = await api.get('/settings');
      setSettings(res.data);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const handleChange = (index: number, newValue: string) => {
    const updated = [...settings];
    updated[index].value = newValue;
    setSettings(updated);
  };

  const handleSave = async (index: number) => {
    const setting = settings[index];
    try {
      await api.post('/settings', { key: setting.key, value: setting.value });
      alert('Paramètre mis à jour !');
    } catch (e) { console.error(e); }
  };

  if (loading) return <div className="p-8">Chargement...</div>;

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Retour</Link>
      <h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Configuration de l'Application</h1>
      {/* Formulaire d'ajout */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6 flex gap-2 items-end">
        <div className="flex-1">
          <label className="block text-xs font-medium text-gray-500">Clé (Key)</label>
          <input 
            type="text" 
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder="ex: MAINTENANCE_MODE"
            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 text-sm"
          />
        </div>
        <div className="flex-1">
          <label className="block text-xs font-medium text-gray-500">Valeur (Value)</label>
          <input 
            type="text" 
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder="ex: false"
            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 text-sm"
          />
        </div>
        <button 
          onClick={handleAddSetting}
          className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
        >
          Ajouter
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <p className="text-sm text-gray-600 mb-4">
            Attention : Ces paramètres sont stockés en base de données. Pour les secrets (Clés API), préférez les variables d'environnement du serveur.
        </p>

        <div className="space-y-4">
          {settings.map((setting, index) => (
            <div key={setting.key} className="flex items-center gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700">{setting.key}</label>
                <input 
                  type="text"
                  value={setting.value}
                  onChange={(e) => handleChange(index, e.target.value)}
                  className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 sm:text-sm"
                />
              </div>
              <button 
                onClick={() => handleSave(index)}
                className="mt-5 px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
              >
                Sauvegarder
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}