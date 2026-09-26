'use client';

import { useEffect, useState, useMemo } from 'react';
import api from '@/lib/api';
import { UserRole } from '@/lib/types';
import { Plus, Pencil, Trash2, X, User, Mail, Lock, Shield, Users, Search, ToggleLeft, ToggleRight, Filter } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface UserItem {
  id: string; name: string; email: string; role: UserRole;
  isActive?: boolean;
  department?: { id: string; name: string };
  team?: { id: string; name: string };
}
interface Option { id: string; name: string; }
interface TeamOption extends Option { clientId?: string; departmentId?: string; }

const ROLE_LABELS: Record<string, string> = { admin: 'Admin', hr: 'Chargé RH', team_lead: 'Team Lead', employee: 'Employé' };
const ROLE_COLORS: Record<string, { bg: string; color: string }> = {
  admin:     { bg: '#fef2f2', color: '#dc2626' },
  hr:        { bg: '#faf5ff', color: '#9333ea' },
  team_lead: { bg: '#eff6ff', color: '#2563eb' },
  employee:  { bg: '#f0fdf4', color: '#16a34a' },
};


const inputStyle: React.CSSProperties = {
  width: '100%', padding: '9px 12px',
  border: '1.5px solid #e2e8f0', borderRadius: 10,
  fontSize: 13.5, color: '#1e293b', background: '#f8fafc',
  outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s',
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name:'', email:'', role: UserRole.EMPLOYEE, teamId:'' });
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<{ open: boolean; id: string; name: string }>({ open: false, id: '', name: '' });
  const [filterRole, setFilterRole] = useState('');
  const [filterTeam, setFilterTeam] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const toast = useToast();

  useEffect(() => { fetchUsers(); fetchOptions(); }, []);
  const filtered = useMemo(() => users.filter(u => {
    const q = search.toLowerCase();
    const matchSearch = u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchRole = !filterRole || u.role === filterRole;
    const matchTeam = !filterTeam || u.team?.id === filterTeam;
    const matchStatus = filterStatus === '' ? true : filterStatus === 'active' ? u.isActive !== false : u.isActive === false;
    return matchSearch && matchRole && matchTeam && matchStatus;
  }), [users, search, filterRole, filterTeam, filterStatus]);

  const fetchUsers = async () => {
    try {
      const r = await api.get('/users?limit=1000');
      // GET /users retourne { data: [], total, page } depuis la pagination AXE 3
      setUsers(Array.isArray(r.data) ? r.data : (r.data?.data ?? []));
    } catch(e){ console.error(e); }
    finally { setLoading(false); }
  };
  const fetchOptions = async () => {
    try {
      const [d,t,c] = await Promise.all([api.get('/departments'),api.get('/teams'),api.get('/clients')]);
      setDepartments(d.data); setTeams(t.data); setClients(c.data);
    } catch(e){console.error(e);}
  };

  const openCreate = () => { setIsEditMode(false); setCurrentUserId(null); setFormData({name:'',email:'',role:UserRole.EMPLOYEE,teamId:''}); setIsModalOpen(true); };
  const openEdit = (u: UserItem) => { setIsEditMode(true); setCurrentUserId(u.id); setFormData({name:u.name,email:u.email,role:u.role,teamId:u.team?.id||''}); setIsModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (isEditMode && currentUserId) {
        await api.patch(`/users/${currentUserId}`, formData);
      } else {
        await api.post('/users', formData);
      }
      setIsModalOpen(false);
      fetchUsers();
      toast.success(
        isEditMode ? 'Utilisateur mis à jour' : 'Utilisateur créé',
        isEditMode
          ? `Les informations de "${formData.name}" ont été enregistrées.`
          : `"${formData.name}" a été ajouté avec succès.`
      );
    } catch {
      toast.error(
        'Échec de l\'enregistrement',
        'Une erreur est survenue. Vérifiez que l\'email n\'est pas déjà utilisé et que tous les champs sont valides.'
      );
    } finally { setSaving(false); }
  };

  const askDelete = (id: string, name: string) => setConfirm({ open: true, id, name });

  const handleDelete = async () => {
    const { id, name } = confirm;
    setConfirm(c => ({ ...c, open: false }));
    try {
      await api.delete(`/users/${id}`);
      setUsers(u => u.filter(x => x.id !== id));
      toast.success('Utilisateur supprimé', `"${name}" a été supprimé définitivement.`);
    } catch {
      toast.error(
        'Suppression impossible',
        `L'utilisateur "${name}" est probablement lié à des réunions ou d'autres entités. Vérifiez ses dépendances avant de le supprimer.`
      );
    }
  };

  const handleToggleActive = async (u: UserItem) => {
    try {
      const res = await api.patch(`/users/${u.id}/toggle-active`);
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, isActive: res.data.isActive } : x));
      toast.success(
        res.data.isActive ? 'Compte activé' : 'Compte désactivé',
        `"${u.name}" a été ${res.data.isActive ? 'activé' : 'désactivé'} avec succès.`
      );
    } catch {
      toast.error('Erreur', 'Impossible de modifier le statut de cet utilisateur.');
    }
  };

  return (
    <>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <ConfirmDialog
        open={confirm.open}
        title={`Supprimer l'utilisateur "${confirm.name}" ?`}
        message="Cette action est irréversible. L'accès de cet utilisateur sera immédiatement révoqué."
        confirmLabel="Oui, supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirm(c => ({ ...c, open: false }))}
      />
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes scaleUp{from{opacity:0;transform:scale(0.95) translateY(10px)}to{opacity:1;transform:scale(1) translateY(0)}}
        .au{animation:fadeUp 0.4s ease both}
        .tr-row:hover td{background:#f8faff!important}
        .action-btn{background:none;border:none;cursor:pointer;padding:6px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;transition:background 0.15s}
        .inp:focus{border-color:#6366f1!important;box-shadow:0 0 0 3px rgba(99,102,241,0.1);background:#fff!important}
      `}</style>

      {/* Page header */}
      <div style={{ padding:'36px 40px 0' }}>
        <div className="au" style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:16, marginBottom:28 }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
              <div style={{ width:4, height:24, borderRadius:4, background:'linear-gradient(180deg,#6366f1,#8b5cf6)' }} />
              <h1 style={{ margin:0, fontSize:22, fontWeight:800, color:'#0f172a' }}>Gestion des Utilisateurs</h1>
            </div>
            <p style={{ margin:'0 0 0 14px', fontSize:13, color:'#64748b' }}>{filtered.length} / {users.length} utilisateur{users.length!==1?'s':''}</p>
          </div>
          <button onClick={openCreate} style={{
            display:'flex', alignItems:'center', gap:7,
            padding:'10px 20px', borderRadius:11,
            background:'linear-gradient(135deg,#6366f1,#4f46e5)',
            color:'#fff', border:'none', cursor:'pointer',
            fontSize:13.5, fontWeight:600,
            boxShadow:'0 4px 14px rgba(99,102,241,0.35)',
            transition:'opacity 0.2s,transform 0.15s',
          }}
          onMouseEnter={e=>(e.currentTarget.style.opacity='0.9')}
          onMouseLeave={e=>(e.currentTarget.style.opacity='1')}
          >
            <Plus size={16}/> Nouvel Utilisateur
          </button>
        </div>

        {/* Search + Filters */}
        <div className="au" style={{ animationDelay:'0.06s', display:'flex', gap:10, flexWrap:'wrap', alignItems:'center', marginBottom:20 }}>
          <Filter size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
          <div style={{ position:'relative', minWidth: 240 }}>
            <Search size={15} style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }} />
            <input
              className="inp"
              placeholder="Rechercher un utilisateur…"
              value={search}
              onChange={e=>setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft:36 }}
            />
          </div>
          <select value={filterRole} onChange={e=>setFilterRole(e.target.value)} style={{ ...inputStyle, width:'auto', appearance:'none', paddingRight:28, cursor:'pointer' }}>
            <option value="">Tous les rôles</option>
            <option value={UserRole.ADMIN}>Admin</option>
            <option value={UserRole.HR}>Chargé RH</option>
            <option value={UserRole.TEAM_LEAD}>Team Lead</option>
            <option value={UserRole.EMPLOYEE}>Employé</option>
          </select>

          <select value={filterTeam} onChange={e=>setFilterTeam(e.target.value)} style={{ ...inputStyle, width:'auto', appearance:'none', paddingRight:28, cursor:'pointer' }}>
            <option value="">Toutes les équipes</option>
            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)} style={{ ...inputStyle, width:'auto', appearance:'none', paddingRight:28, cursor:'pointer' }}>
            <option value="">Tous statuts</option>
            <option value="active">✅ Actifs</option>
            <option value="inactive">🔴 Inactifs</option>
          </select>
          {(filterRole || filterTeam || filterStatus || search) && (
            <button onClick={() => { setFilterRole(''); setFilterTeam(''); setFilterStatus(''); setSearch(''); }}
              style={{ padding:'7px 12px', borderRadius:8, border:'1px solid #fecaca', background:'#fef2f2', color:'#dc2626', fontSize:12, fontWeight:600, cursor:'pointer' }}>
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="au" style={{ animationDelay:'0.1s', margin:'0 40px 40px', background:'#fff', borderRadius:18, overflow:'hidden', boxShadow:'0 2px 20px rgba(0,0,0,0.07)', border:'1px solid rgba(0,0,0,0.05)' }}>
        {loading ? (
          <div style={{ padding:48, textAlign:'center', color:'#94a3b8' }}>Chargement…</div>
        ) : (
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'#f8fafc' }}>
                {['Utilisateur','Email','Équipe / Département','Rôle','Statut','Actions'].map((h,i)=>(
                  <th key={h} style={{ padding:'13px 20px', fontSize:11, fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.06em', textAlign:i===5?'right':'left', borderBottom:'1px solid #f1f5f9' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => {
                const rc = ROLE_COLORS[u.role] || { bg:'#f1f5f9', color:'#475569' };
                return (
                  <tr key={u.id} className="tr-row">
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <div style={{ width:34, height:34, borderRadius:'50%', background:'linear-gradient(135deg,#6366f1,#8b5cf6)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:700, color:'#fff', flexShrink:0 }}>
                          {u.name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2)}
                        </div>
                        <span style={{ fontWeight:600, fontSize:13.5, color:'#1e293b' }}>{u.name}</span>
                      </div>
                    </td>
                    <td style={{ padding:'14px 20px', fontSize:13, color:'#64748b', borderBottom:'1px solid #f8fafc' }}>{u.email}</td>
                    <td style={{ padding:'14px 20px', fontSize:13, color:'#64748b', borderBottom:'1px solid #f8fafc' }}>
                      {u.role === 'admin' ? (
                        <span style={{ color:'#94a3b8', fontStyle:'italic' }}>Global (Admin)</span>
                      ) : (
                        <span>{u.team?.name || <span style={{color:'#f87171'}}>Pas d'équipe</span>}
                          {u.department?.name && <span style={{ color:'#94a3b8', fontSize:11, marginLeft:6 }}>({u.department.name})</span>}
                        </span>
                      )}
                    </td>
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                      <span style={{ padding:'4px 10px', borderRadius:99, fontSize:11.5, fontWeight:600, background:rc.bg, color:rc.color }}>
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                    </td>
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                      <button
                        onClick={() => handleToggleActive(u)}
                        title={u.isActive !== false ? 'Désactiver le compte' : 'Activer le compte'}
                        style={{
                          border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center',
                          gap: 6, padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                          transition: 'all 0.15s',
                          color: u.isActive !== false ? '#16a34a' : '#dc2626',
                          background: u.isActive !== false ? '#f0fdf4' : '#fef2f2',
                        }}
                      >
                        {u.isActive !== false
                          ? <><ToggleRight size={16} /> Actif</>
                          : <><ToggleLeft size={16} /> Inactif</>}
                      </button>
                    </td>
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc', textAlign:'right' }}>
                      <button className="action-btn" onClick={()=>openEdit(u)} title="Modifier"
                        onMouseEnter={e=>(e.currentTarget.style.background='#eff6ff')}
                        onMouseLeave={e=>(e.currentTarget.style.background='none')}
                        style={{ color:'#3b82f6', marginRight:4 }}>
                        <Pencil size={15}/>
                      </button>
                      <button className="action-btn" onClick={()=>askDelete(u.id,u.name)} title="Supprimer"
                        onMouseEnter={e=>(e.currentTarget.style.background='#fef2f2')}
                        onMouseLeave={e=>(e.currentTarget.style.background='none')}
                        style={{ color:'#ef4444' }}>
                        <Trash2 size={15}/>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={6} style={{ padding:48, textAlign:'center', color:'#94a3b8', fontSize:13 }}>Aucun utilisateur trouvé.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div style={{ position:'fixed', inset:0, background:'rgba(15,23,42,0.55)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:16, animation:'fadeIn 0.2s ease' }}
          onClick={e=>{ if(e.target===e.currentTarget) setIsModalOpen(false); }}>
          <div style={{ background:'#fff', borderRadius:20, padding:32, width:'100%', maxWidth:460, boxShadow:'0 32px 80px rgba(0,0,0,0.22)', animation:'scaleUp 0.22s ease' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:24 }}>
              <div>
                <h2 style={{ margin:0, fontSize:18, fontWeight:700, color:'#0f172a' }}>
                  {isEditMode ? 'Modifier l\'utilisateur' : 'Créer un utilisateur'}
                </h2>
                <p style={{ margin:'3px 0 0', fontSize:12.5, color:'#64748b' }}>Remplissez les informations ci-dessous</p>
              </div>
              <button onClick={()=>setIsModalOpen(false)} style={{ background:'#f1f5f9', border:'none', borderRadius:8, padding:7, cursor:'pointer', color:'#64748b', display:'flex' }}><X size={16}/></button>
            </div>

            <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:14 }}>
              {[{icon:User, label:'Nom complet', name:'name', type:'text', placeholder:'Jean Dupont'},
                {icon:Mail, label:'Email', name:'email', type:'email', placeholder:'jean@example.com'},
              ].map(({icon:Icon,label,name,type,placeholder})=>(
                <div key={name}>
                  <label style={{ fontSize:12.5, fontWeight:600, color:'#374151', display:'block', marginBottom:5 }}>{label}</label>
                  <div style={{ position:'relative' }}>
                    <Icon size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
                    <input className="inp" type={type} placeholder={placeholder}
                      value={(formData as any)[name]}
                      onChange={e=>setFormData({...formData,[name]:e.target.value})}
                      required
                      style={{ ...inputStyle, paddingLeft:32 }}
                    />
                  </div>
                </div>
              ))}

              <div>
                <label style={{ fontSize:12.5, fontWeight:600, color:'#374151', display:'block', marginBottom:5 }}>Rôle</label>
                <div style={{ position:'relative' }}>
                  <Shield size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
                  <select className="inp" value={formData.role} onChange={e=>setFormData({...formData,role:e.target.value as UserRole})}
                    style={{ ...inputStyle, paddingLeft:32, appearance:'none' }}>
                    <option value={UserRole.EMPLOYEE}>Employé</option>
                    <option value={UserRole.TEAM_LEAD}>Team Lead</option>
                    <option value={UserRole.HR}>Chargé RH</option>
                    <option value={UserRole.ADMIN}>Admin</option>
                  </select>
                </div>
              </div>

              {(formData.role === UserRole.EMPLOYEE || formData.role === UserRole.TEAM_LEAD || formData.role === UserRole.HR) && (
                <div>
                  <label style={{ fontSize:12.5, fontWeight:600, color:'#374151', display:'block', marginBottom:5 }}>Équipe</label>
                  <div style={{ position:'relative' }}>
                    <Users size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
                    <select className="inp" name="teamId" value={formData.teamId} onChange={e=>setFormData({...formData,teamId:e.target.value})}
                      style={{ ...inputStyle, paddingLeft:32, appearance:'none' }}>
                      <option value="">-- Sélectionner une équipe --</option>
                      {teams.map(t => {
                        const client = clients.find(c=>c.id===t.clientId);
                        const dept = departments.find(d=>d.id===t.departmentId);
                        return <option key={t.id} value={t.id}>{t.name} ({client?.name||'N/A'}) [{dept?.name||'N/A'}]</option>;
                      })}
                    </select>
                  </div>
                </div>
              )}


              {formData.role === UserRole.ADMIN && (
                <p style={{ fontSize:12.5, color:'#94a3b8', fontStyle:'italic', margin:0 }}>Les admins ne sont pas rattachés à une équipe.</p>
              )}

              <div style={{ display:'flex', gap:10, marginTop:8 }}>
                <button type="button" onClick={()=>setIsModalOpen(false)} style={{ flex:1, padding:'10px', borderRadius:10, background:'#f1f5f9', border:'none', cursor:'pointer', fontSize:13.5, fontWeight:600, color:'#475569' }}>
                  Annuler
                </button>
                <button type="submit" disabled={saving} style={{ flex:1, padding:'10px', borderRadius:10, background:'linear-gradient(135deg,#6366f1,#4f46e5)', border:'none', cursor:'pointer', fontSize:13.5, fontWeight:600, color:'#fff', boxShadow:'0 4px 12px rgba(99,102,241,0.3)', opacity:saving?0.7:1 }}>
                  {saving ? 'Enregistrement…' : isEditMode ? 'Mettre à jour' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}