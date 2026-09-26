'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Plus, Trash2, Briefcase, Search } from 'lucide-react';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface Client { id: string; name: string; }

const inputStyle: React.CSSProperties = {
  width:'100%', padding:'9px 12px', border:'1.5px solid #e2e8f0',
  borderRadius:10, fontSize:13.5, color:'#1e293b', background:'#f8fafc',
  outline:'none', boxSizing:'border-box', transition:'border-color 0.2s',
};

export default function AdminClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [filtered, setFiltered] = useState<Client[]>([]);
  const [newName, setNewName] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  // Confirm dialog state
  const [confirm, setConfirm] = useState<{ open: boolean; id: string; name: string }>({
    open: false, id: '', name: '',
  });

  const toast = useToast();

  useEffect(() => { fetchClients(); }, []);
  useEffect(() => {
    setFiltered(clients.filter(c => c.name.toLowerCase().includes(search.toLowerCase())));
  }, [search, clients]);

  const fetchClients = async () => {
    try { const r = await api.get('/clients'); setClients(r.data); }
    catch(e){console.error(e);} finally { setLoading(false); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await api.post('/clients', { name: newName.trim() });
      setNewName('');
      fetchClients();
      toast.success('Client ajouté', `"${newName.trim()}" a été créé avec succès.`);
    } catch(e) {
      console.error(e);
      toast.error('Échec de la création', 'Impossible d\'ajouter ce client. Vérifiez les données saisies.');
    } finally { setAdding(false); }
  };

  const askDelete = (id: string, name: string) => setConfirm({ open: true, id, name });

  const handleDelete = async () => {
    const { id, name } = confirm;
    setConfirm(c => ({ ...c, open: false }));
    try {
      await api.delete(`/clients/${id}`);
      setClients(c => c.filter(x => x.id !== id));
      toast.success('Client supprimé', `"${name}" a été supprimé définitivement.`);
    } catch {
      toast.error(
        'Suppression impossible',
        `Le client "${name}" est lié à des équipes ou des réunions existantes. Dissociez-le avant de le supprimer.`
      );
    }
  };

  const colors = ['#6366f1','#0ea5e9','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6'];

  return (
    <>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        .au{animation:fadeUp 0.4s ease both}
        .client-card{transition:transform 0.18s ease,box-shadow 0.18s ease}
        .client-card:hover{transform:translateY(-3px);box-shadow:0 8px 24px rgba(245,158,11,0.12)!important}
        .inp:focus{border-color:#f59e0b!important;box-shadow:0 0 0 3px rgba(245,158,11,0.1);background:#fff!important}
        .del-btn{background:none;border:none;cursor:pointer;padding:6px;border-radius:8px;display:flex;align-items:center;color:#94a3b8;transition:background 0.15s,color 0.15s}
        .del-btn:hover{background:#fef2f2;color:#ef4444}
      `}</style>

      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />

      <ConfirmDialog
        open={confirm.open}
        title={`Supprimer le client "${confirm.name}" ?`}
        message={`Cette action est irréversible. Si ce client est associé à des équipes, la suppression sera bloquée par le serveur.`}
        confirmLabel="Oui, supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirm(c => ({ ...c, open: false }))}
      />

      <div style={{ padding:'36px 40px' }}>
        <div className="au" style={{ marginBottom:32 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
            <div style={{ width:4, height:24, borderRadius:4, background:'linear-gradient(180deg,#f59e0b,#d97706)' }} />
            <h1 style={{ margin:0, fontSize:22, fontWeight:800, color:'#0f172a' }}>Gestion des Clients</h1>
          </div>
          <p style={{ margin:'0 0 0 14px', fontSize:13, color:'#64748b' }}>{clients.length} client{clients.length!==1?'s':''} au total</p>
        </div>

        {/* Add form */}
        <div className="au" style={{ animationDelay:'0.05s', background:'#fff', borderRadius:18, padding:'24px 28px', marginBottom:28, boxShadow:'0 2px 16px rgba(0,0,0,0.06)', border:'1px solid rgba(0,0,0,0.05)' }}>
          <h2 style={{ margin:'0 0 16px', fontSize:14, fontWeight:700, color:'#0f172a' }}>Ajouter un client</h2>
          <form onSubmit={handleCreate} style={{ display:'flex', gap:10 }}>
            <div style={{ position:'relative', flex:1 }}>
              <Briefcase size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
              <input className="inp" placeholder="Nom du client (ex: Acme Corp)" value={newName}
                onChange={e=>setNewName(e.target.value)} style={{ ...inputStyle, paddingLeft:32 }} required/>
            </div>
            <button type="submit" disabled={adding} style={{
              display:'flex', alignItems:'center', gap:6, flexShrink:0,
              padding:'9px 20px', borderRadius:10,
              background:'linear-gradient(135deg,#f59e0b,#d97706)',
              color:'#fff', border:'none', cursor:'pointer',
              fontSize:13.5, fontWeight:600,
              boxShadow:'0 4px 12px rgba(245,158,11,0.35)', opacity:adding?0.7:1,
            }}>
              <Plus size={15}/> {adding?'Ajout…':'Ajouter'}
            </button>
          </form>
        </div>

        {/* Search */}
        <div className="au" style={{ animationDelay:'0.08s', position:'relative', maxWidth:340, marginBottom:20 }}>
          <Search size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
          <input className="inp" placeholder="Rechercher…" value={search} onChange={e=>setSearch(e.target.value)} style={{ ...inputStyle, paddingLeft:32 }}/>
        </div>

        {/* Cards */}
        {loading ? (
          <div style={{ padding:48, textAlign:'center', color:'#94a3b8' }}>Chargement…</div>
        ) : (
          <div className="au" style={{ animationDelay:'0.12s', display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))', gap:16 }}>
            {filtered.map((client, i) => {
              const color = colors[i % colors.length];
              return (
                <div key={client.id} className="client-card" style={{
                  background:'#fff', borderRadius:16, padding:'20px 22px',
                  boxShadow:'0 2px 12px rgba(0,0,0,0.06)', border:'1px solid rgba(0,0,0,0.05)',
                  display:'flex', alignItems:'center', justifyContent:'space-between', gap:12,
                  borderLeft:`4px solid ${color}`,
                }}>
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <div style={{
                      width:40, height:40, borderRadius:11, flexShrink:0,
                      background:color+'20', color,
                      display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:15,
                    }}>
                      {client.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p style={{ margin:0, fontSize:14, fontWeight:600, color:'#1e293b' }}>{client.name}</p>
                      <p style={{ margin:'2px 0 0', fontSize:11, color:'#94a3b8' }}>Client #{i+1}</p>
                    </div>
                  </div>
                  <button className="del-btn" onClick={()=>askDelete(client.id, client.name)} title="Supprimer">
                    <Trash2 size={15}/>
                  </button>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <p style={{ color:'#94a3b8', fontSize:13, gridColumn:'1/-1', textAlign:'center', padding:32 }}>Aucun client trouvé.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}