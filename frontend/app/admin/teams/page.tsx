'use client';

import { Fragment, useEffect, useState } from 'react';
import api from '@/lib/api';
import { Plus, Trash2, UsersRound, Search, Building2, Briefcase, Crown, Shield, ChevronDown, ChevronUp, Sparkles, RefreshCw } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  jobTitle?: string;
  isActive: boolean;
}

interface Team {
  id: string;
  name: string;
  department?: { id: string; name: string };
  client?: { id: string; name: string };
  members?: Member[];
}

interface Department { id: string; name: string; }
interface Client { id: string; name: string; }

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0',
  borderRadius: 10, fontSize: 13.5, color: '#1e293b', background: '#f8fafc',
  outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s',
};

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [filtered, setFiltered] = useState<Team[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  
  const [search, setSearch] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterClientId, setFilterClientId] = useState('');

  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);

  const [newTeamName, setNewTeamName] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [confirm, setConfirm] = useState<{ open: boolean; id: string; name: string }>({
    open: false, id: '', name: '',
  });
  const toast = useToast();

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    let result = teams;
    if (search) {
      result = result.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));
    }
    if (filterDeptId) {
      result = result.filter(t => t.department?.id === filterDeptId);
    }
    if (filterClientId) {
      if (filterClientId === 'NONE') {
        result = result.filter(t => !t.client);
      } else {
        result = result.filter(t => t.client?.id === filterClientId);
      }
    }
    setFiltered(result);
  }, [search, filterDeptId, filterClientId, teams]);

  const fetchData = async () => {
    try {
      const [t, d, c] = await Promise.all([
        api.get('/teams'),
        api.get('/departments'),
        api.get('/clients')
      ]);
      setTeams(t.data);
      setDepartments(d.data);
      setClients(c.data);
      if (d.data.length > 0 && !selectedDeptId) setSelectedDeptId(d.data[0].id);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName || !selectedDeptId) return;
    setAdding(true);
    try {
      await api.post('/teams', { name: newTeamName, departmentId: selectedDeptId, clientId: selectedClientId || null });
      setNewTeamName(''); setSelectedClientId('');
      fetchData();
      toast.success('Équipe créée', `"${newTeamName}" a été ajoutée avec succès.`);
    } catch (e) {
      console.error(e);
      toast.error('Échec de la création', 'Impossible de créer cette équipe.');
    } finally { setAdding(false); }
  };

  const handleSeedHierarchy = async () => {
    setSeeding(true);
    try {
      const res = await api.post('/teams/seed');
      fetchData();
      toast.success('Hiérarchie SSII Initialisée', res.data.message || 'Données créées avec succès.');
    } catch (e) {
      console.error(e);
      toast.error('Erreur Seeding', 'Impossible d\'initialiser la hiérarchie.');
    } finally {
      setSeeding(false);
    }
  };

  const askDelete = (id: string, name: string) => setConfirm({ open: true, id, name });

  const handleDelete = async () => {
    const { id, name } = confirm;
    setConfirm(c => ({ ...c, open: false }));
    try {
      await api.delete(`/teams/${id}`);
      setTeams(t => t.filter(x => x.id !== id));
      toast.success('Équipe supprimée', `"${name}" a été supprimée définitivement.`);
    } catch {
      toast.error(
        'Suppression impossible',
        `L'équipe "${name}" est liée à des utilisateurs ou des réunions.`
      );
    }
  };

  const toggleExpand = (teamId: string) => {
    setExpandedTeamId(prev => prev === teamId ? null : teamId);
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin': return <span style={{ background: '#fef2f2', color: '#ef4444', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>Admin</span>;
      case 'hr': return <span style={{ background: '#faf5ff', color: '#a855f7', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>RH</span>;
      case 'team_lead': return <span style={{ background: '#fffbeb', color: '#d97706', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Crown size={12} /> Team Lead</span>;
      default: return <span style={{ background: '#eff6ff', color: '#3b82f6', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600 }}>Employé</span>;
    }
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        .au{animation:fadeUp 0.4s ease both}
        .tr-row:hover td{background:#f8fff8!important}
        .inp:focus{border-color:#10b981!important;box-shadow:0 0 0 3px rgba(16,185,129,0.1);background:#fff!important}
        .del-btn{background:none;border:none;cursor:pointer;padding:6px;border-radius:8px;display:flex;align-items:center;color:#94a3b8;transition:background 0.15s,color 0.15s}
        .del-btn:hover{background:#fef2f2;color:#ef4444}
      `}</style>

      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <ConfirmDialog
        open={confirm.open}
        title={`Supprimer l'équipe "${confirm.name}" ?`}
        message="Cette action est irréversible. Les utilisateurs devront être réassignés."
        confirmLabel="Oui, supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirm(c => ({ ...c, open: false }))}
      />

      <div style={{ padding: '36px 40px' }}>
        {/* Title & Seed Button */}
        <div className="au" style={{ marginBottom: 32, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div style={{ width: 4, height: 24, borderRadius: 4, background: 'linear-gradient(180deg,#10b981,#059669)' }} />
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a' }}>Gestion des Équipes & Hiérarchie SSII</h1>
            </div>
            <p style={{ margin: '0 0 0 14px', fontSize: 13, color: '#64748b' }}>
              {teams.length} équipe{teams.length !== 1 ? 's' : ''} au total • Filtrer par département ou inspecter les membres
            </p>
          </div>

          <button
            onClick={handleSeedHierarchy}
            disabled={seeding}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 18px', borderRadius: 12,
              background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
              color: '#fff', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: 700, boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
              opacity: seeding ? 0.7 : 1
            }}
          >
            <Sparkles size={16} />
            {seeding ? 'Initialisation...' : 'Générer Scénario SSII (Seed Test)'}
          </button>
        </div>

        {/* Add Team Form */}
        <div className="au" style={{ animationDelay: '0.05s', background: '#fff', borderRadius: 18, padding: '24px 28px', marginBottom: 28, boxShadow: '0 2px 16px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.05)' }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Créer une équipe</h2>
          <form onSubmit={handleCreate} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
            <div style={{ flex: '1 1 180px' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 5 }}>Nom de l'équipe</label>
              <input className="inp" placeholder="Ex: Équipe Client BNP" value={newTeamName}
                onChange={e => setNewTeamName(e.target.value)} style={inputStyle} required />
            </div>
            <div style={{ flex: '1 1 160px' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 5 }}>Département</label>
              <select className="inp" value={selectedDeptId} onChange={e => setSelectedDeptId(e.target.value)} style={{ ...inputStyle, appearance: 'none' }}>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div style={{ flex: '1 1 160px' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 5 }}>Client associé</label>
              <select className="inp" value={selectedClientId} onChange={e => setSelectedClientId(e.target.value)} style={{ ...inputStyle, appearance: 'none' }}>
                <option value="">-- Aucun client (Projet Interne) --</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={adding} style={{
              display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
              padding: '9px 20px', borderRadius: 10, alignSelf: 'flex-end',
              background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 'none', cursor: 'pointer',
              fontSize: 13.5, fontWeight: 600, boxShadow: '0 4px 12px rgba(16,185,129,0.35)', opacity: adding ? 0.7 : 1,
            }}>
              <Plus size={15} /> {adding ? 'Ajout…' : 'Créer'}
            </button>
          </form>
        </div>

        {/* Filter Toolbar */}
        <div className="au" style={{ animationDelay: '0.08s', display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 300 }}>
            <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
            <input className="inp" placeholder="Rechercher une équipe…" value={search} onChange={e => setSearch(e.target.value)} style={{ ...inputStyle, paddingLeft: 32 }} />
          </div>

          <div style={{ flex: '0 1 200px' }}>
            <select className="inp" value={filterDeptId} onChange={e => setFilterDeptId(e.target.value)} style={{ ...inputStyle, appearance: 'none' }}>
              <option value="">Tous les départements ({departments.length})</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          <div style={{ flex: '0 1 200px' }}>
            <select className="inp" value={filterClientId} onChange={e => setFilterClientId(e.target.value)} style={{ ...inputStyle, appearance: 'none' }}>
              <option value="">Tous les clients</option>
              <option value="NONE">Projets Internes (Sans client)</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="au" style={{ animationDelay: '0.12s', background: '#fff', borderRadius: 18, overflow: 'hidden', boxShadow: '0 2px 20px rgba(0,0,0,0.07)', border: '1px solid rgba(0,0,0,0.05)' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>Chargement…</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  {['Équipe', 'Département', 'Client', 'Membres', 'Actions'].map((h, i) => (
                    <th key={h} style={{ padding: '13px 20px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: i === 4 ? 'right' : 'left', borderBottom: '1px solid #f1f5f9' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(team => {
                  const isExpanded = expandedTeamId === team.id;
                  const membersCount = team.members?.length || 0;
                  const teamLead = team.members?.find(m => m.role === 'team_lead');

                  return (
                    <Fragment key={team.id}>
                      <tr className="tr-row" style={{ cursor: 'pointer' }} onClick={() => toggleExpand(team.id)}>
                        <td style={{ padding: '14px 20px', borderBottom: isExpanded ? 'none' : '1px solid #f8fafc' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#10b981,#059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <UsersRound size={16} color="#fff" />
                            </div>
                            <div>
                              <span style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>{team.name}</span>
                              {teamLead && (
                                <p style={{ margin: 0, fontSize: 11, color: '#d97706', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Crown size={11} /> Lead: {teamLead.name}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '14px 20px', borderBottom: isExpanded ? 'none' : '1px solid #f8fafc' }}>
                          {team.department?.name ? (
                            <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, background: '#f0fdf4', color: '#16a34a' }}>{team.department.name}</span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: 13 }}>Aucun</span>
                          )}
                        </td>
                        <td style={{ padding: '14px 20px', borderBottom: isExpanded ? 'none' : '1px solid #f8fafc' }}>
                          {team.client?.name ? (
                            <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, background: '#eff6ff', color: '#2563eb' }}>{team.client.name}</span>
                          ) : (
                            <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, background: '#fffbeb', color: '#d97706' }}>Projet Interne</span>
                          )}
                        </td>
                        <td style={{ padding: '14px 20px', borderBottom: isExpanded ? 'none' : '1px solid #f8fafc' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {membersCount} membre{membersCount !== 1 ? 's' : ''}
                            {isExpanded ? <ChevronUp size={14} color="#6366f1" /> : <ChevronDown size={14} color="#94a3b8" />}
                          </span>
                        </td>
                        <td style={{ padding: '14px 20px', borderBottom: isExpanded ? 'none' : '1px solid #f8fafc', textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                          <button className="del-btn" onClick={() => askDelete(team.id, team.name)}><Trash2 size={15} /></button>
                        </td>
                      </tr>

                      {/* Expanded Team Members Details */}
                      {isExpanded && (
                        <tr key={`${team.id}-members`}>
                          <td colSpan={5} style={{ padding: '0 20px 20px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                            <div style={{ background: '#fff', borderRadius: 14, padding: 16, border: '1px solid #e2e8f0', marginTop: 4 }}>
                              <h4 style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Membres de l'équipe "{team.name}" ({team.members?.length || 0})
                              </h4>

                              {team.members && team.members.length > 0 ? (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                                  {team.members.map(m => (
                                    <div key={m.id} style={{
                                      padding: '10px 14px', borderRadius: 10, background: '#f8fafc',
                                      border: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 10
                                    }}>
                                      <div style={{
                                        width: 34, height: 34, borderRadius: '50%',
                                        background: m.role === 'team_lead' ? '#d97706' : '#3b82f6',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontWeight: 700, fontSize: 13, color: '#fff'
                                      }}>
                                        {m.name.charAt(0)}
                                      </div>
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{m.name}</p>
                                        <p style={{ margin: '1px 0', fontSize: 11, color: '#64748b' }}>{m.jobTitle || m.email}</p>
                                        <div>{getRoleBadge(m.role)}</div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p style={{ margin: 0, fontSize: 12.5, color: '#94a3b8', fontStyle: 'italic' }}>
                                  Aucun utilisateur assigné à cette équipe.
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: 48, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>Aucune équipe trouvée.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}