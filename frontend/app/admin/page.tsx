'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import { UserRole } from '@/lib/types';

export default function AdminDashboard() {
  const [stats, setStats] = useState({ users: 0, teams: 0, depts: 0 , meetings: 0, settings: 0, clients: 0});

  useEffect(() => {
    // Nos routes findAll sont accessibles aux ADMINs
    api.get('/users').then(res => setStats(s => ({ ...s, users: res.data.length }))).catch(e => console.error(e));
    api.get('/departments').then(res => setStats(s => ({ ...s, depts: res.data.length }))).catch(e => console.error(e));
    api.get('/teams').then(res => setStats(s => ({ ...s, teams: res.data.length }))).catch(e => console.error(e));
    api.get('/meetings').then(res => setStats(s => ({ ...s, meetings: res.data.length }))).catch(e => console.error(e));
    api.get('/settings').then(res => setStats(s => ({ ...s, settings: res.data.length }))).catch(e => console.error(e));
    api.get('/clients').then(res => setStats(s => ({ ...s, clients: res.data.length }))).catch(e => console.error(e));
  }, []);

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <h1 className="text-3xl font-bold text-gray-800 mb-8">Backoffice Administration</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-medium">Utilisateurs</h3>
          <p className="text-3xl font-bold text-gray-800">{stats.users}</p>
          <Link href="/admin/users" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Gérer les utilisateurs →
          </Link>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-medium">Départements</h3>
          <p className="text-3xl font-bold text-gray-800">{stats.depts}</p>
          <Link href="/admin/departments" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Gérer les départements →
          </Link>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-medium">Équipes</h3>
          <p className="text-3xl font-bold text-gray-800">{stats.teams}</p>
          <Link href="/admin/teams" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Gérer les équipes →
          </Link>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-gray-500 text-sm font-medium">Clients</h3>
          <p className="text-3xl font-bold text-gray-800">{stats.clients}</p>
          <Link href="/admin/clients" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Gérer les clients →
          </Link>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
        <h3 className="text-gray-500 text-sm font-medium">Réunions</h3>
        <p className="text-3xl font-bold text-gray-800">{stats.meetings}</p>
        <Link href="/admin/meetings" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Voir tout →
        </Link>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
        <h3 className="text-gray-500 text-sm font-medium">Paramètres</h3>
        <p className="text-3xl font-bold text-gray-800">{stats.settings}</p>
        <Link href="/admin/settings" className="text-blue-600 text-sm mt-2 inline-block hover:underline">
            Voir tout →
        </Link>
        </div>
      </div>
      

      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Actions rapides</h2>
        <div className="flex gap-4">
          <Link 
            href="/admin/users" 
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700"
          >
            Créer un utilisateur
          </Link>
          <Link 
            href="/admin/departments" 
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-300"
          >
            Créer un département
          </Link>
        </div>
      </div>
    </div>
  );
}