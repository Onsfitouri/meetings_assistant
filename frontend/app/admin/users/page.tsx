'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';
import { UserRole } from '@/lib/types';

interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: { id: string; name: string };
  team?: { id: string; name: string };
}

interface Option {
  id: string;
  name: string;
}

interface TeamOption extends Option {
  clientId?: string;
  departmentId?: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Option[]>([]);
  
  // State pour le Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false); // Nouveau : distinguer Création vs Modification
  const [currentUserId, setCurrentUserId] = useState<string | null>(null); // ID de l'user en cours d'édition
  
  const [departments, setDepartments] = useState<Option[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  
  // State du formulaire
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', role: UserRole.EMPLOYEE,
    teamId: ''
  });

  
  useEffect(() => {
    fetchUsers();
    fetchOptions();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data);
    } catch (error) { console.error('Failed to fetch users', error); } 
    finally { setLoading(false); }
  };

  const fetchOptions = async () => {
    try {
      const [deptRes, teamRes, clientRes] = await Promise.all([
        api.get('/departments'),
        api.get('/teams'),
        api.get('/clients')
      ]);
      setDepartments(deptRes.data);
      setTeams(teamRes.data);
      setClients(clientRes.data);
    } catch(e) { console.error(e); }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // --- Logique Création ---
  const openCreateModal = () => {
    setIsEditMode(false);
    setCurrentUserId(null);
    setFormData({ name: '', email: '', password: '', role: UserRole.EMPLOYEE, teamId: '' });
    setIsModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', formData);
      setIsModalOpen(false);
      fetchUsers();
    } catch (error) {
      console.error(error);
      alert("Erreur lors de la création");
    }
  };

  // --- Logique Modification ---
  const openEditModal = (user: User) => {
    setIsEditMode(true);
    setCurrentUserId(user.id);
    setFormData({
      name: user.name,
      email: user.email,
      password: '', // On ne remplit pas le mot de passe pour l'édition (optionnel)
      role: user.role,
      teamId: user.team?.id || ''
    });
    setIsModalOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) return;

    // On prépare les données à envoyer
    // Si le mot de passe est vide, on ne l'envoie pas (le back ne le changera pas)
    const { password, ...payload } = formData;
    const dataToSubmit = password ? formData : payload;

    try {
      await api.patch(`/users/${currentUserId}`, dataToSubmit);
      setIsModalOpen(false);
      fetchUsers();
    } catch (error) {
      console.error(error);
      alert("Erreur lors de la modification");
    }
  };
  const handleTeamChange = (teamId: string) => {
    setFormData(prev => ({ ...prev, teamId }));
    
    // Trouver l'équipe sélectionnée
    const selectedTeam = teams.find(t => t.id === teamId);
    
    // Si on trouve l'équipe, on pourrait auto-remplir le département si nécessaire
    // Mais pour l'instant, on laisse simple : on assigne juste l'équipe.
    // Le backend se chargera de déduire le département si nécessaire.
  };

    const handleDelete = async (id: string, name: string) => {
    // Confirmation de sécurité
    if (!confirm(`Êtes-vous sûr de vouloir supprimer l'utilisateur "${name}" ?`)) {
      return;
    }

    try {
      await api.delete(`/users/${id}`);
      // Mise à jour immédiate de la liste
      setUsers(users.filter(u => u.id !== id));
    } catch (error) {
      console.error(error);
      alert("Erreur lors de la suppression");
    }
    };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditMode) {
      handleUpdate(e);
    } else {
      handleCreate(e);
    }
  };

  if (loading) return <div className="p-8">Chargement...</div>;

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <Link href="/admin" className="text-sm text-gray-500 hover:underline mb-2 block">← Retour</Link>
          <h1 className="text-2xl font-bold text-gray-800">Gestion des Utilisateurs</h1>
        </div>
        <button 
          onClick={openCreateModal}
          className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700"
        >
          + Nouvel Utilisateur
        </button>
      </div>

      {/* Liste */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nom</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Équipe</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Rôle</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map((user) => (
              <tr key={user.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.name}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{user.email}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {user.role === 'admin' ? (
                    <span className="text-gray-400 italic">Global (Admin)</span>
                  ) : (
                    <span>
                      {user.team?.name || <span className="text-red-400">Pas d'équipe</span>}
                      <span className="text-gray-400 text-xs ml-1">
                        ({user.department?.name || 'N/A'})
                      </span>
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    user.role === 'admin' ? 'bg-red-100 text-red-800' : 
                    user.role === 'team_lead' ? 'bg-blue-100 text-blue-800' : 
                    'bg-green-100 text-green-800'
                  }`}>
                    {user.role}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                  <button onClick={() => openEditModal(user)} className="text-blue-600 hover:text-blue-900 mr-4">Modifier</button>
                  <button onClick={() => handleDelete(user.id, user.name)} className="text-red-600 hover:text-red-900">Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* MODAL (CRÉATION & ÉDITION) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              {/* Titre dynamique */}
              <h2 className="text-xl font-bold">
                {isEditMode ? 'Modifier l\'utilisateur' : 'Créer un utilisateur'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Champs de base */}
              <div>
                <label className="block text-sm font-medium text-gray-700">Nom</label>
                <input type="text" name="name" value={formData.name} onChange={handleInputChange} required className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3..." />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700">Email</label>
                <input type="email" name="email" value={formData.email} onChange={handleInputChange} required className="mt-1 block w-full border..." />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Mot de passe</label>
                <input type="password" name="password" value={formData.password} onChange={handleInputChange} 
                  className="mt-1 block w-full border..."
                  required={!isEditMode} 
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Rôle</label>
                <select name="role" value={formData.role} onChange={(e) => setFormData({...formData, role: e.target.value as UserRole})}
                  className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white">
                  <option value={UserRole.EMPLOYEE}>Employé</option>
                  <option value={UserRole.TEAM_LEAD}>Team Lead</option>
                  <option value={UserRole.ADMIN}>Admin</option>
                </select>
              </div>

              {/* LOGIQUE CONDITIONNELLE */}

              {/* Si EMPLOYÉ ou TEAM LEAD -> Choix de l'équipe */}
              {(formData.role === UserRole.EMPLOYEE || formData.role === UserRole.TEAM_LEAD) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700">Équipe</label>
                  <select name="teamId" value={formData.teamId} onChange={handleInputChange}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white">
                    <option value="">-- Sélectionner une équipe --</option>
                    {teams.map(t => {
                      // On affiche "Nom Équipe (Client)" pour que ce soit clair
                      const client = clients.find(c => c.id === t.clientId);
                      const dept = departments.find(d => d.id === t.departmentId);
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name} ({client?.name || 'N/A'}) - [{dept?.name || 'N/A'}]
                        </option>
                      );
                    })}
                  </select>
                  <p className="mt-1 text-xs text-gray-500">
                    Le département sera automatiquement celui de l'équipe choisie.
                  </p>
                </div>
              )}

              {/* Si ADMIN -> Pas d'équipe requise */}
              {formData.role === UserRole.ADMIN && (
                <p className="text-sm text-gray-500 italic">
                  Les administrateurs ne sont pas rattachés à une équipe spécifique.
                </p>
              )}

              <div className="pt-2">
                <button type="submit"
                  className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700">
                  {isEditMode ? 'Mettre à jour' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}