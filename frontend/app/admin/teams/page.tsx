'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Plus, Trash2, UsersRound, Search } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface Team { id: string; name: string; department?: { id: string; name: string }; }
interface Department { id: string; name: string; }
interface Client { id: string; name: string; }

const inputStyle: React.CSSProperties = {
  width:'100%', padding:'9px 12px', border:'1.5px solid #e2e8f0',
  borderRadius:10, fontSize:13.5, color:'#1e293b', background:'#f8fafc',
  outline:'none', boxSizing:'border-box', transition:'border-color 0.2s',
};

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [filtered, setFiltered] = useState<Team[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const [confirm, setConfirm] = useState<{ open: boolean; id: string; name: string }>({
    open: false, id: '', name: '',
  });
  const toast = useToast();

  useEffect(() => { fetchData(); }, []);
  useEffect(() => {
    setFiltered(teams.filter(t => t.name.toLowerCase().includes(search.toLowerCase())));
  }, [search, teams]);

  const fetchData = async () => {
    try {
      const [t, d, c] = await Promise.all([api.get('/teams'), api.get('/departments'), api.get('/clients')]);
      setTeams(t.data); setDepartments(d.data); setClients(c.data);
      if (d.data.length > 0) setSelectedDeptId(d.data[0].id);
    } catch(e){ console.error(e); } finally { setLoading(false); }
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
    } catch(e) {
      console.error(e);
      toast.error('Échec de la création', 'Impossible de créer cette équipe. Vérifiez les informations saisies.');
    } finally { setAdding(false); }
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
        `L'équipe "${name}" est liée à des utilisateurs ou des réunions. Veuillez les réassigner avant de supprimer cette équipe.`
      );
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
        message="Cette action est irréversible. Les utilisateurs de cette équipe devront être réassignés à une autre équipe."
        confirmLabel="Oui, supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirm(c => ({ ...c, open: false }))}
      />

      <div style={{ padding:'36px 40px' }}>
        <div className="au" style={{ marginBottom:32 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
            <div style={{ width:4, height:24, borderRadius:4, background:'linear-gradient(180deg,#10b981,#059669)' }} />
            <h1 style={{ margin:0, fontSize:22, fontWeight:800, color:'#0f172a' }}>Gestion des Équipes</h1>
          </div>
          <p style={{ margin:'0 0 0 14px', fontSize:13, color:'#64748b' }}>{teams.length} équipe{teams.length!==1?'s':''} au total</p>
        </div>

        {/* Add form */}
        <div className="au" style={{ animationDelay:'0.05s', background:'#fff', borderRadius:18, padding:'24px 28px', marginBottom:28, boxShadow:'0 2px 16px rgba(0,0,0,0.06)', border:'1px solid rgba(0,0,0,0.05)' }}>
          <h2 style={{ margin:'0 0 16px', fontSize:14, fontWeight:700, color:'#0f172a' }}>Créer une équipe</h2>
          <form onSubmit={handleCreate} style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'flex-end' }}>
            <div style={{ flex:'1 1 180px' }}>
              <label style={{ fontSize:12, fontWeight:600, color:'#64748b', display:'block', marginBottom:5 }}>Nom de l'équipe</label>
              <input className="inp" placeholder="Ex: Team Alpha" value={newTeamName}
                onChange={e=>setNewTeamName(e.target.value)} style={inputStyle} required/>
            </div>
            <div style={{ flex:'1 1 160px' }}>
              <label style={{ fontSize:12, fontWeight:600, color:'#64748b', display:'block', marginBottom:5 }}>Département</label>
              <select className="inp" value={selectedDeptId} onChange={e=>setSelectedDeptId(e.target.value)} style={{ ...inputStyle, appearance:'none' }}>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div style={{ flex:'1 1 160px' }}>
              <label style={{ fontSize:12, fontWeight:600, color:'#64748b', display:'block', marginBottom:5 }}>Client</label>
              <select className="inp" value={selectedClientId} onChange={e=>setSelectedClientId(e.target.value)} style={{ ...inputStyle, appearance:'none' }}>
                <option value="">-- Aucun client --</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={adding} style={{
              display:'flex', alignItems:'center', gap:6, flexShrink:0,
              padding:'9px 20px', borderRadius:10, alignSelf:'flex-end',
              background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', cursor:'pointer',
              fontSize:13.5, fontWeight:600, boxShadow:'0 4px 12px rgba(16,185,129,0.35)', opacity:adding?0.7:1,
            }}>
              <Plus size={15}/> {adding?'Ajout…':'Créer'}
            </button>
          </form>
        </div>

        {/* Search */}
        <div className="au" style={{ animationDelay:'0.08s', position:'relative', maxWidth:340, marginBottom:20 }}>
          <Search size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
          <input className="inp" placeholder="Rechercher une équipe…" value={search} onChange={e=>setSearch(e.target.value)} style={{ ...inputStyle, paddingLeft:32 }}/>
        </div>

        {/* Table */}
        <div className="au" style={{ animationDelay:'0.12s', background:'#fff', borderRadius:18, overflow:'hidden', boxShadow:'0 2px 20px rgba(0,0,0,0.07)', border:'1px solid rgba(0,0,0,0.05)' }}>
          {loading ? (
            <div style={{ padding:48, textAlign:'center', color:'#94a3b8' }}>Chargement…</div>
          ) : (
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ background:'#f8fafc' }}>
                  {['Équipe','Département','Actions'].map((h,i)=>(
                    <th key={h} style={{ padding:'13px 20px', fontSize:11, fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.06em', textAlign:i===2?'right':'left', borderBottom:'1px solid #f1f5f9' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(team => (
                  <tr key={team.id} className="tr-row">
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <div style={{ width:34, height:34, borderRadius:'50%', background:'linear-gradient(135deg,#10b981,#059669)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                          <UsersRound size={16} color="#fff"/>
                        </div>
                        <span style={{ fontWeight:600, fontSize:13.5, color:'#1e293b' }}>{team.name}</span>
                      </div>
                    </td>
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                      {team.department?.name ? (
                        <span style={{ padding:'4px 10px', borderRadius:99, fontSize:11.5, fontWeight:600, background:'#f0fdf4', color:'#16a34a' }}>{team.department.name}</span>
                      ) : (
                        <span style={{ color:'#94a3b8', fontStyle:'italic', fontSize:13 }}>Aucun</span>
                      )}
                    </td>
                    <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc', textAlign:'right' }}>
                      <button className="del-btn" onClick={()=>askDelete(team.id, team.name)}><Trash2 size={15}/></button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={3} style={{ padding:48, textAlign:'center', color:'#94a3b8', fontSize:13 }}>Aucune équipe trouvée.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}