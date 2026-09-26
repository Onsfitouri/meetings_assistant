'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Calendar, Search, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast, ToastContainer } from '@/components/ui/Toast';

function getPageNumbers(current: number, total: number): (number | string)[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3) {
    return [1, 2, 3, 4, '...', total];
  }
  if (current >= total - 2) {
    return [1, '...', total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
}

interface Meeting {
  id: string; title: string; status: string;
  createdAt: string;
  organizer?: { name: string };
  team?: { name: string };
}

interface PaginatedMeetings {
  data: Meeting[];
  total?: number;
}

const STATUS_MAP: Record<string, { label: string; bg: string; color: string }> = {
  processed:  { label: 'Traité',     bg: '#f0fdf4', color: '#16a34a' },
  pending:    { label: 'En attente', bg: '#fffbeb', color: '#d97706' },
  processing: { label: 'En cours',   bg: '#eff6ff', color: '#2563eb' },
};

const inputStyle: React.CSSProperties = {
  width:'100%', padding:'9px 12px', border:'1.5px solid #e2e8f0',
  borderRadius:10, fontSize:13.5, color:'#1e293b', background:'#f8fafc',
  outline:'none', boxSizing:'border-box', transition:'border-color 0.2s',
};

export default function AdminMeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [filtered, setFiltered] = useState<Meeting[]>([]);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, title: string } | null>(null);
  const toast = useToast();

  useEffect(() => { fetchMeetings(); }, []);
  useEffect(() => {
    setFiltered(meetings.filter(m =>
      m.title.toLowerCase().includes(search.toLowerCase()) ||
      (m.organizer?.name||'').toLowerCase().includes(search.toLowerCase()) ||
      (m.team?.name||'').toLowerCase().includes(search.toLowerCase())
    ));
    setCurrentPage(1);
  }, [search, meetings]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filtered.length);
  const paginatedMeetings = filtered.slice(startIndex, endIndex);

  const fetchMeetings = async () => {
    try {
      const r = await api.get<any>('/meetings?limit=1000');
      const raw = r.data;
      const list: Meeting[] = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.data)
        ? raw.data
        : [];
      setMeetings(list);
      setTotalCount(typeof raw?.total === 'number' ? raw.total : list.length);
    }
    catch(e){console.error(e);} finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/meetings/${confirmDelete.id}`);
      setMeetings(prev => prev.filter(m => m.id !== confirmDelete.id));
      setTotalCount(prev => Math.max(0, prev - 1));
      toast.success('Réunion supprimée', `La réunion "${confirmDelete.title}" a été supprimée avec succès.`);
    } catch (e) {
      console.error(e);
      toast.error('Erreur', 'Impossible de supprimer la réunion.');
    } finally {
      setConfirmDelete(null);
    }
  };

  return (
    <>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        .au{animation:fadeUp 0.4s ease both}
        .tr-row:hover td{background:#fafbff!important}
        .inp:focus{border-color:#ef4444!important;box-shadow:0 0 0 3px rgba(239,68,68,0.08);background:#fff!important}
        .btn-delete:hover{background:#fee2e2!important;color:#dc2626!important;transform:scale(1.1)}
      `}</style>

      <div style={{ padding:'36px 40px' }}>
        {/* Header */}
        <div className="au" style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:16, marginBottom:28 }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
              <div style={{ width:4, height:24, borderRadius:4, background:'linear-gradient(180deg,#ef4444,#dc2626)' }} />
              <h1 style={{ margin:0, fontSize:22, fontWeight:800, color:'#0f172a' }}>Toutes les Réunions</h1>
            </div>
            <p style={{ margin:'0 0 0 14px', fontSize:13, color:'#64748b' }}>
              {totalCount} réunion{totalCount!==1?'s':''} au total
              {search.trim() ? ` (${filtered.length} affichée${filtered.length!==1?'s':''})` : ''}
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="au" style={{ animationDelay:'0.06s', position:'relative', maxWidth:380, marginBottom:20 }}>
          <Search size={14} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'#94a3b8', pointerEvents:'none' }}/>
          <input className="inp" placeholder="Rechercher par titre, organisateur ou équipe…" value={search}
            onChange={e=>setSearch(e.target.value)} style={{ ...inputStyle, paddingLeft:32 }}/>
        </div>

        {/* Table */}
        <div className="au" style={{ animationDelay:'0.1s', background:'#fff', borderRadius:18, overflow:'hidden', boxShadow:'0 2px 20px rgba(0,0,0,0.07)', border:'1px solid rgba(0,0,0,0.05)' }}>
          {loading ? (
            <div style={{ padding:48, textAlign:'center', color:'#94a3b8' }}>Chargement…</div>
          ) : (
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ background:'#f8fafc' }}>
                  {['Titre','Organisateur','Équipe','Statut','Date','Actions'].map(h => (
                    <th key={h} style={{ padding:'13px 20px', fontSize:11, fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.06em', textAlign:'left', borderBottom:'1px solid #f1f5f9' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedMeetings.map(m => {
                  const st = STATUS_MAP[m.status] || { label: m.status, bg:'#f1f5f9', color:'#475569' };
                  return (
                    <tr key={m.id} className="tr-row">
                      <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                        <Link 
                          href={`/meeting/${m.id}`}
                          style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}
                          className="group"
                          title="Ouvrir la réunion"
                        >
                          <div style={{ width:34, height:34, borderRadius:10, background:'linear-gradient(135deg,#ef4444,#dc2626)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                            <Calendar size={15} color="#fff"/>
                          </div>
                          <span style={{ fontWeight:600, fontSize:13.5, color:'#1e293b' }} className="group-hover:text-red-600 transition-colors">{m.title}</span>
                        </Link>
                      </td>
                      <td style={{ padding:'14px 20px', fontSize:13, color:'#64748b', borderBottom:'1px solid #f8fafc' }}>{m.organizer?.name || '—'}</td>
                      <td style={{ padding:'14px 20px', fontSize:13, color:'#64748b', borderBottom:'1px solid #f8fafc' }}>{m.team?.name || '—'}</td>
                      <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                        <span style={{ padding:'4px 10px', borderRadius:99, fontSize:11.5, fontWeight:600, background:st.bg, color:st.color }}>{st.label}</span>
                      </td>
                      <td style={{ padding:'14px 20px', fontSize:13, color:'#64748b', borderBottom:'1px solid #f8fafc' }}>
                        {new Date(m.createdAt).toLocaleDateString('fr-FR', { day:'2-digit', month:'short', year:'numeric' })}
                      </td>
                      <td style={{ padding:'14px 20px', borderBottom:'1px solid #f8fafc' }}>
                        <button 
                          onClick={() => setConfirmDelete({ id: m.id, title: m.title })}
                          className="btn-delete"
                          style={{ border:'none', background:'transparent', color:'#94a3b8', padding:6, borderRadius:8, cursor:'pointer', transition:'all 0.2s' }}
                          title="Supprimer la réunion"
                        >
                          <Trash2 size={16}/>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={6} style={{ padding:48, textAlign:'center', color:'#94a3b8', fontSize:13 }}>Aucune réunion trouvée.</td></tr>
                )}
              </tbody>
            </table>
          )}

          {/* Footer avec Pagination */}
          {!loading && filtered.length > 0 && (
            <div style={{
              display:'flex', justifyContent:'space-between', alignItems:'center',
              padding:'14px 20px', borderTop:'1px solid #f1f5f9', background:'#fff',
              flexWrap:'wrap', gap:12
            }}>
              <p style={{ margin:0, fontSize:12.5, color:'#64748b' }}>
                Affichage de <strong style={{ color:'#1e293b' }}>{filtered.length === 0 ? 0 : startIndex + 1}</strong> à <strong style={{ color:'#1e293b' }}>{endIndex}</strong> sur <strong style={{ color:'#1e293b' }}>{filtered.length}</strong> réunion{filtered.length > 1 ? 's' : ''}
              </p>

              {totalPages > 1 && (
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    style={{
                      border:'1px solid #e2e8f0', background:'#fff', color: currentPage === 1 ? '#cbd5e1' : '#475569',
                      padding:'5px 10px', borderRadius:8, fontSize:12, fontWeight:600,
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      display:'inline-flex', alignItems:'center', gap:4
                    }}
                  >
                    <ChevronLeft size={14} /> Précédent
                  </button>

                  {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                    if (p === '...') {
                      return <span key={`ell-${idx}`} style={{ padding:'0 4px', color:'#94a3b8', fontSize:12 }}>…</span>;
                    }
                    const isCur = p === currentPage;
                    return (
                      <button
                        key={`p-${p}`}
                        onClick={() => setCurrentPage(p as number)}
                        style={{
                          width:30, height:30, borderRadius:8, fontSize:12, fontWeight:700,
                          border: isCur ? 'none' : '1px solid #e2e8f0',
                          background: isCur ? 'linear-gradient(135deg,#ef4444,#dc2626)' : '#fff',
                          color: isCur ? '#fff' : '#475569',
                          cursor:'pointer'
                        }}
                      >
                        {p}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    style={{
                      border:'1px solid #e2e8f0', background:'#fff', color: currentPage === totalPages ? '#cbd5e1' : '#475569',
                      padding:'5px 10px', borderRadius:8, fontSize:12, fontWeight:600,
                      cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      display:'inline-flex', alignItems:'center', gap:4
                    }}
                  >
                    Suivant <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
        title="Supprimer la réunion"
        message={`Êtes-vous sûr de vouloir supprimer la réunion "${confirmDelete?.title}" ? Cette action est irréversible et supprimera également les enregistrements associés.`}
        confirmLabel="Supprimer"
        danger
      />
    </>
  );
}