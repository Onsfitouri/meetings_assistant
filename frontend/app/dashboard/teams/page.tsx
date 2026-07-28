'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  Users, Building2, Briefcase, Mail, Clock, Crown, Shield, HelpCircle
} from 'lucide-react';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: string;
  jobTitle?: string;
  isActive: boolean;
}

interface HRContact {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  jobTitle?: string;
  role: string;
}

interface TeamData {
  team: {
    id: string;
    name: string;
    department?: { id: string; name: string };
    client?: { id: string; name: string };
  } | null;
  department: { id: string; name: string } | null;
  client: { id: string; name: string } | null;
  teamLead: TeamMember | null;
  hrContacts: HRContact[];
  members: TeamMember[];
  message?: string;
}

interface TeamSelectOption {
  id: string;
  name: string;
  department?: { name: string };
}

export default function MyTeamPage() {
  const { user } = useAuth();
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [allTeams, setAllTeams] = useState<TeamSelectOption[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');

  const isStaffOrAdmin = user?.role === 'admin' || user?.role === 'hr';

  useEffect(() => {
    fetchMyTeam();
    if (isStaffOrAdmin) {
      fetchAllTeams();
    }
  }, []);

  const fetchMyTeam = async () => {
    setLoading(true);
    try {
      const res = await api.get('/teams/my-team');
      setData(res.data);
    } catch (err) {
      console.error('Erreur chargement équipe:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllTeams = async () => {
    try {
      const res = await api.get('/teams');
      setAllTeams(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSelectTeam = async (teamId: string) => {
    setSelectedTeamId(teamId);
    if (!teamId) {
      fetchMyTeam();
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/teams/${teamId}`);
      const t = res.data;
      const teamLead = t.members?.find((m: any) => m.role === 'team_lead') || null;
      
      const hrRes = await api.get('/users');
      const hrContacts = hrRes.data.filter((u: any) => u.role === 'hr' || u.department?.name === 'Ressources Humaines');

      setData({
        team: { id: t.id, name: t.name, department: t.department, client: t.client },
        department: t.department || null,
        client: t.client || null,
        teamLead,
        hrContacts,
        members: t.members || [],
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const roleLabel = (role: string) => {
    switch (role) {
      case 'admin': return { label: 'Admin Principal', bg: '#fef2f2', color: '#dc2626', border: '#fca5a5' };
      case 'hr': return { label: 'Chargé RH', bg: '#faf5ff', color: '#9333ea', border: '#d8b4fe' };
      case 'team_lead': return { label: 'Team Lead', bg: '#fffbeb', color: '#d97706', border: '#fde68a' };
      default: return { label: 'Employé', bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' };
    }
  };

  return (
    <div style={{ padding: '32px 40px', color: '#0f172a', maxWidth: 1280, margin: '0 auto' }}>
      {/* ── Header Banner (Light Mode) ── */}
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 20, padding: '24px 32px', marginBottom: 28,
        boxShadow: '0 4px 20px rgba(0,0,0,0.04)',
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 20
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 16,
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 16px rgba(59,130,246,0.3)'
          }}>
            <Users size={26} color="#fff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                Mon Équipe & Hiérarchie
              </h1>
              {user && (
                <span style={{
                  padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                  background: roleLabel(user.role).bg, color: roleLabel(user.role).color,
                  border: `1px solid ${roleLabel(user.role).border}`,
                  textTransform: 'uppercase', letterSpacing: '0.05em'
                }}>
                  {roleLabel(user.role).label}
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
              Consultez vos collègues, votre Team Lead, vos responsables RH et le client associé.
            </p>
          </div>
        </div>

        {/* Staff Team Switcher */}
        {isStaffOrAdmin && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', padding: '8px 14px', borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Inspecter une équipe :</span>
            <select
              value={selectedTeamId}
              onChange={e => handleSelectTeam(e.target.value)}
              style={{
                background: '#ffffff', color: '#1e293b', border: '1px solid #cbd5e1',
                borderRadius: 8, padding: '6px 12px', fontSize: 13, outline: 'none', cursor: 'pointer'
              }}
            >
              <option value="">Mon Équipe (par défaut)</option>
              {allTeams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.department?.name || 'Sans dept'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: 'center', color: '#64748b', fontSize: 14 }}>
          <Clock size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
          <p>Chargement de la hiérarchie de l'équipe...</p>
        </div>
      ) : !data?.team ? (
        /* Empty state if user has no team */
        <div style={{
          background: '#ffffff', border: '1px dashed #cbd5e1',
          borderRadius: 20, padding: 48, textAlign: 'center', color: '#64748b'
        }}>
          <HelpCircle size={40} color="#94a3b8" style={{ marginBottom: 16 }} />
          <h3 style={{ margin: '0 0 8px', fontSize: 18, color: '#0f172a' }}>Aucune équipe assignée</h3>
          <p style={{ margin: '0 0 24px', fontSize: 14, maxWidth: 460, marginInline: 'auto' }}>
            Vous appartenez au département <strong style={{ color: '#2563eb' }}>{data?.department?.name || 'Non spécifié'}</strong>, mais vous n'avez pas encore été affecté à une équipe spécifique.
          </p>

          {data?.hrContacts && data.hrContacts.length > 0 && (
            <div style={{ marginTop: 32, textAlign: 'left', maxWidth: 600, marginInline: 'auto' }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: '#9333ea', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
                Contactez votre équipe RH pour être assigné :
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
                {data.hrContacts.map(hr => (
                  <div key={hr.id} style={{
                    background: '#faf5ff', border: '1px solid #f3e8ff',
                    borderRadius: 12, padding: 14, display: 'flex', alignItems: 'center', gap: 12
                  }}>
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#9333ea', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#fff' }}>
                      {hr.name.charAt(0)}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{hr.name}</p>
                      <p style={{ margin: 0, fontSize: 11, color: '#7e22ce' }}>{hr.jobTitle || 'Chargé RH'}</p>
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>{hr.email}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Team Content (Light Mode Cards) */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Top Banner Cards: Team & Client & Team Lead */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16
          }}>
            {/* Team & Dept Card */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0', borderRadius: 16, padding: 20,
              boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#2563eb', marginBottom: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Building2 size={18} color="#2563eb" />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b' }}>
                  Département & Équipe
                </span>
              </div>
              <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800, color: '#0f172a' }}>{data.team.name}</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                Département : <strong style={{ color: '#2563eb' }}>{data.department?.name || 'Interne'}</strong>
              </p>
            </div>

            {/* Client / Project Card */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0', borderRadius: 16, padding: 20,
              boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#059669', marginBottom: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Briefcase size={18} color="#059669" />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b' }}>
                  Client / Affectation
                </span>
              </div>
              {data.client ? (
                <>
                  <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800, color: '#059669' }}>{data.client.name}</h2>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>Équipe dédiée au client</p>
                </>
              ) : (
                <>
                  <h2 style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 700, color: '#d97706' }}>Projet Interne / Transversal</h2>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>Équipe non liée à un client externe</p>
                </>
              )}
            </div>

            {/* Team Lead Card */}
            <div style={{
              background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)',
              border: '1px solid #fde68a', borderRadius: 16, padding: 20,
              boxShadow: '0 4px 16px rgba(245,158,11,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#d97706', marginBottom: 12 }}>
                <Crown size={18} />
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Chef d'Équipe (Team Lead)
                </span>
              </div>

              {data.teamLead ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, fontSize: 16, color: '#fff', boxShadow: '0 4px 12px rgba(245,158,11,0.3)'
                  }}>
                    {data.teamLead.name.charAt(0)}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{data.teamLead.name}</h3>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#b45309', fontWeight: 600 }}>{data.teamLead.jobTitle || 'Team Lead'}</p>
                    <a href={`mailto:${data.teamLead.email}`} style={{ fontSize: 12, color: '#64748b', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                      <Mail size={12} /> {data.teamLead.email}
                    </a>
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: '#64748b', fontStyle: 'italic' }}>
                  Aucun Team Lead désigné pour le moment.
                </p>
              )}
            </div>
          </div>

          {/* HR Contacts & Members Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
            {/* HR Contacts List Card */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0', borderRadius: 18, padding: 24,
              boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#faf5ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Shield size={20} color="#9333ea" />
                </div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                  Vos Responsables RH
                </h3>
              </div>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: '#64748b' }}>
                Vos interlocuteurs Ressources Humaines pour l'accompagnement, les demandes et congés.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {data.hrContacts.map(hr => (
                  <div key={hr.id} style={{
                    background: '#faf5ff', border: '1px solid #f3e8ff',
                    borderRadius: 12, padding: 14, display: 'flex', alignItems: 'center', gap: 12
                  }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: '50%',
                      background: 'linear-gradient(135deg, #a855f7, #7e22ce)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 15, color: '#fff'
                    }}>
                      {hr.name.charAt(0)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{hr.name}</p>
                      <p style={{ margin: '1px 0 0', fontSize: 12, color: '#7e22ce', fontWeight: 600 }}>{hr.jobTitle || 'Chargé RH'}</p>
                      <a href={`mailto:${hr.email}`} style={{ fontSize: 11.5, color: '#64748b', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <Mail size={12} /> {hr.email}
                      </a>
                    </div>
                  </div>
                ))}
                {data.hrContacts.length === 0 && (
                  <p style={{ fontSize: 13, color: '#94a3b8', fontStyle: 'italic' }}>Aucun contact RH répertorié.</p>
                )}
              </div>
            </div>

            {/* Team Members List Card */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0', borderRadius: 18, padding: 24,
              boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={20} color="#2563eb" />
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                    Membres de l'Équipe ({data.members.length})
                  </h3>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                {data.members.map(member => {
                  const rStyle = roleLabel(member.role);
                  const isCurrent = member.id === user?.id;

                  return (
                    <div key={member.id} style={{
                      background: isCurrent ? '#eff6ff' : '#f8fafc',
                      border: `1px solid ${isCurrent ? '#bfdbfe' : '#e2e8f0'}`,
                      borderRadius: 14, padding: 14, display: 'flex', alignItems: 'center', gap: 12,
                      transition: 'transform 0.15s, background 0.15s'
                    }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: '50%',
                        background: member.role === 'team_lead'
                          ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                          : 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: 15, color: '#fff', flexShrink: 0
                      }}>
                        {member.name.charAt(0)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {member.name}
                          </p>
                          {isCurrent && (
                            <span style={{ fontSize: 10, background: '#2563eb', color: '#fff', padding: '1px 6px', borderRadius: 10, fontWeight: 700 }}>
                              Moi
                            </span>
                          )}
                        </div>
                        <p style={{ margin: '2px 0', fontSize: 11.5, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {member.jobTitle || rStyle.label}
                        </p>
                        <span style={{
                          display: 'inline-block', padding: '2px 6px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                          background: rStyle.bg, color: rStyle.color, border: `1px solid ${rStyle.border}`
                        }}>
                          {rStyle.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
