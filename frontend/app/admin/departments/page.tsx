'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';

interface Department {
  id: string;
  name: string;
}

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
    try {
      const res = await api.get('/departments');
      setDepartments(res.data);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName) return;
    try {
      await api.post('/departments', { name: newName });
      setNewName('');
      fetchDepartments(); // Refresh list
    } catch (e) { console.error(e); }
  };

  if (loading) return <div className="p-8">Chargement...</div>;

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Retour</Link>
      <h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Gestion des Départements</h1>

      {/* Formulaire d'ajout simple */}
      <form onSubmit={handleCreate} className="mb-6 flex gap-2 bg-white p-4 rounded-lg shadow-sm border">
        <input 
          type="text" 
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nouveau département (ex: Marketing)"
          className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button 
          type="submit"
          className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700"
        >
          Ajouter
        </button>
      </form>

      {/* Liste */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <ul className="divide-y divide-gray-200">
          {departments.map((dept) => (
            <li key={dept.id} className="px-6 py-4 flex justify-between items-center hover:bg-gray-50">
              <span className="text-sm font-medium text-gray-900">{dept.name}</span>
              <button className="text-red-600 text-sm hover:underline">Supprimer</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}