'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Plus, Trash2, Building2, Search, UsersRound, Briefcase, Users } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface TeamMember {
  id: string;
  name: string;
  role: string;
}

interface Team {
  id: string;
  name: string;
  client?: { id: string; name: string };
  members?: TeamMember[];
}

interface Department {
  id: string;
  name: string;
  teams?: Team[];
  employees?: TeamMember[];
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '9px 12px', border: '1.5px solid #e2e8f0',
  borderRadius: 10, fontSize: 13.5, color: '#1e293b', background: '#f8fafc',
  outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s',
};

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [filtered, setFiltered] = useState<Department[]>([]);
  const [newName, setNewName] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const [confirm, setConfirm] = useState<{ open: boolean; id: string; name: string }>({
    open: false, id: '', name: '',
  });
  const toast = useToast();

  useEffect(() => { fetchDepartments(); }, []);
  useEffect(() => {
    setFiltered(departments.filter(d => d.name.toLowerCase().includes(search.toLowerCase())));
  }, [search, departments]);

  const fetchDepartments = async () => {
    try {
      const r = await api.get('/departments');
      setDepartments(r.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await api.post('/departments', { name: newName.trim() });
      setNewName('');
      fetchDepartments();
      toast.success('Département créé', `"${newName.trim()}" a été ajouté avec succès.`);
    } catch (e) {
      console.error(e);
      toast.error('Échec de la création', 'Impossible de créer ce département.');
    } finally { setAdding(false); }
  };

  const askDelete = (id: string, name: string) => setConfirm({ open: true, id, name });

  const handleDelete = async () => {
    const { id, name } = confirm;
    setConfirm(c => ({ ...c, open: false }));
    try {
      await api.delete(`/departments/${id}`);
      setDepartments(d => d.filter(x => x.id !== id));
      toast.success('Département supprimé', `"${name}" a été supprimé.`);
    } catch {
      toast.error(
        'Suppression impossible',
        `Le département "${name}" contient encore des équipes ou des utilisateurs.`
      );
    }
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        .au{animation:fadeUp 0.4s ease both}
        .dept-card{transition:transform 0.18s ease,box-shadow 0.18s ease}
        .dept-card:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(14,165,233,0.12)!important}
        .inp:focus{border-color:#0ea5e9!important;box-shadow:0 0 0 3px rgba(14,165,233,0.1);background:#fff!important}
        .del-btn{background:none;border:none;cursor:pointer;padding:6px;border-radius:8px;display:flex;align-items:center;color:#94a3b8;transition:background 0.15s,color 0.15s}
        .del-btn:hover{background:#fef2f2;color:#ef4444}
      `}</style>

      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <ConfirmDialog
        open={confirm.open}
        title={`Supprimer le département "${confirm.name}" ?`}
        message="Cette action est irréversible. Les équipes rattachées à ce département devront être réassignées au préalable."
        confirmLabel="Oui, supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirm(c => ({ ...c, open: false }))}
      />

      <div style={{ padding: '36px 40px' }}>
        <div className="au" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 32 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div style={{ width: 4, height: 24, borderRadius: 4, background: 'linear-gradient(180deg,#0ea5e9,#0284c7)' }} />
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a' }}>Vue par Département (Hiérarchie SSII)</h1>
            </div>
            <p style={{ margin: '0 0 0 14px', fontSize: 13, color: '#64748b' }}>
              {departments.length} département{departments.length !== 1 ? 's' : ''} au total • Visualisez les équipes et clients rattachés à chaque département
            </p>
          </div>
        </div>

        {/* Create Dept */}
        <div className="au" style={{ animationDelay: '0.05s', background: '#fff', borderRadius: 18, padding: '24px 28px', marginBottom: 28, boxShadow: '0 2px 16px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.05)' }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Ajouter un département</h2>
          <form onSubmit={handleCreate} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Building2 size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
              <input className="inp" placeholder="Nom du département (ex: Innovation Center)" value={newName}
                onChange={e => setNewName(e.target.value)} style={{ ...inputStyle, paddingLeft: 32 }} required />
            </div>
            <button type="submit" disabled={adding} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '9px 20px', borderRadius: 10, flexShrink: 0,
              background: 'linear-gradient(135deg,#0ea5e9,#0284c7)', color: '#fff', border: 'none', cursor: 'pointer',
              fontSize: 13.5, fontWeight: 600, boxShadow: '0 4px 12px rgba(14,165,233,0.35)', opacity: adding ? 0.7 : 1,
            }}>
              <Plus size={15} /> {adding ? 'Ajout…' : 'Ajouter'}
            </button>
          </form>
        </div>

        {/* Search */}
        <div className="au" style={{ animationDelay: '0.08s', position: 'relative', maxWidth: 340, marginBottom: 20 }}>
          <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input className="inp" placeholder="Rechercher un département…" value={search} onChange={e => setSearch(e.target.value)} style={{ ...inputStyle, paddingLeft: 32 }} />
        </div>

        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>Chargement…</div>
        ) : (
          <div className="au" style={{ animationDelay: '0.12s', display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(340px,1fr))', gap: 20 }}>
            {filtered.map((dept) => {
              const teamCount = dept.teams?.length || 0;
              const totalEmployees = dept.employees?.length || 0;

              return (
                <div key={dept.id} className="dept-card" style={{
                  background: '#fff', borderRadius: 18, padding: '24px',
                  boxShadow: '0 2px 14px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.06)',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16,
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{
                          width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                          background: 'linear-gradient(135deg,#0ea5e9,#0284c7)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 3px 10px rgba(14,165,233,0.3)',
                        }}>
                          <Building2 size={20} color="#fff" />
                        </div>
                        <div>
                          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{dept.name}</h3>
                          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                            {teamCount} équipe{teamCount !== 1 ? 's' : ''} • {totalEmployees} employé{totalEmployees !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                      <button className="del-btn" onClick={() => askDelete(dept.id, dept.name)} title="Supprimer">
                        <Trash2 size={15} />
                      </button>
                    </div>

                    {/* List of Teams in Department */}
                    <div style={{ background: '#f8fafc', borderRadius: 12, padding: 14, border: '1px solid #f1f5f9' }}>
                      <p style={{ margin: '0 0 10px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Équipes du département ({teamCount}) :
                      </p>

                      {dept.teams && dept.teams.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {dept.teams.map(t => {
                            const memberCount = t.members?.length || 0;

                            return (
                              <div key={t.id} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                background: '#fff', borderRadius: 8, padding: '8px 12px', border: '1px solid #e2e8f0'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <UsersRound size={14} color="#0ea5e9" />
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{t.name}</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  {t.client ? (
                                    <span style={{ padding: '2px 6px', borderRadius: 6, fontSize: 10.5, fontWeight: 600, background: '#eff6ff', color: '#2563eb' }}>
                                      Client: {t.client.name}
                                    </span>
                                  ) : (
                                    <span style={{ padding: '2px 6px', borderRadius: 6, fontSize: 10.5, fontWeight: 600, background: '#fffbeb', color: '#d97706' }}>
                                      Projet Interne
                                    </span>
                                  )}
                                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                                    {memberCount} m.
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
                          Aucune équipe rattachée à ce département.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <p style={{ color: '#94a3b8', fontSize: 13, gridColumn: '1/-1', textAlign: 'center', padding: 32 }}>Aucun département trouvé.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}