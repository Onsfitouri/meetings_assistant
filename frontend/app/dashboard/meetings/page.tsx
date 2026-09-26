'use client';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CreateMeetingModal from '@/components/CreateMeetingModal';
import { Video, Clock, Users, ChevronRight, ChevronLeft, PlusCircle, Loader2, Search, Filter, X, Tag as TagIcon } from 'lucide-react';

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
  id: string;
  title: string;
  status: string;
  createdAt: string;
  startTime?: number | string;
  team?: { name: string } | null;
  recording?: {
    id: string;
    duration: number;
    speakers: string; // JSON string
  } | null;
  tags?: {
    id: string;
    name: string;
    color: string;
  }[];
}

interface PaginatedMeetings {
  data: Meeting[];
}

export default function MeetingsLibraryPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [dateQuery, setDateQuery] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('Toutes');
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAdvancedFiltersOpen, setIsAdvancedFiltersOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  
  const handleMeetingCreated = (meeting: any) => {
    setIsModalOpen(false);
    if (meeting?.id) {
      router.push(`/meeting/${meeting.id}`);
    } else {
      setIsLoading(true);
      api.get<PaginatedMeetings>('/meetings?limit=1000')
        .then(res => {
          const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
          setMeetings(list);
        })
        .catch(err => console.error(err))
        .finally(() => setIsLoading(false));
    }
  };

  // Filtres avancés
  const [dateFilter, setDateFilter] = useState('all');
  const [durationFilter, setDurationFilter] = useState('all');
  const [participantsFilter, setParticipantsFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [allTags, setAllTags] = useState<{id: string, name: string, color: string}[]>([]);

  useEffect(() => {
    api.get('/tags').then(res => setAllTags(res.data)).catch(console.error);
  }, []);

  const parsedDateQuery = useMemo(() => {
    if (!dateQuery) return null;
    const parts = dateQuery.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    const parsed = new Date(dateQuery);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }, [dateQuery]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setDateQuery(params.get('date'));
  }, []);

  const dateQueryLabel = useMemo(() => parsedDateQuery ? parsedDateQuery.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '', [parsedDateQuery]);

  // Chargement des données
  useEffect(() => {
    if (user) {
      api.get<PaginatedMeetings>('/meetings?limit=1000')
        .then(res => {
          const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
          setMeetings(list);
        })
        .catch(err => console.error(err))
        .finally(() => setIsLoading(false));
    }
  }, [user]);

  // Création d'une nouvelle réunion
  const handleCreateMeeting = async () => {
    try {
      const res = await api.post('/meetings', { title: `Réunion du ${new Date().toLocaleDateString()}` });
      router.push(`/meeting/${res.data.id}`);
    } catch (error) {
      console.error("Erreur création réunion", error);
    }
  };

  // Fonctions utilitaires pour l'affichage
  const formatDuration = (seconds: number | undefined) => {
    if (!seconds) return '-- min';
    const m = Math.floor(seconds / 60);
    const h = Math.floor(m / 60);
    if (h > 0) return `${h}h ${m % 60}min`;
    return `${m} min`;
  };

  const getParticipantCount = (speakersJson: string | undefined) => {
    if (!speakersJson) return 0;
    try {
      const arr = JSON.parse(speakersJson);
      return arr.length;
    } catch { return 0; }
  };

  // Logique de filtrage
  const filteredMeetings = meetings.filter(m => {
    // Tab filter
    let tabMatch = true;
    if (activeTab === 'Terminées') tabMatch = m.status === 'processed';
    else if (activeTab === 'En cours') tabMatch = m.status === 'in_progress' || m.status === 'transcribing';
    else if (activeTab === 'Planifiées') tabMatch = m.status === 'scheduled';

    // Search filter
    let searchMatch = true;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      searchMatch = m.title.toLowerCase().includes(query) || 
                    (m.team?.name?.toLowerCase().includes(query) ?? false);
    }

    // Advanced filters
    let advancedMatch = true;
    if (parsedDateQuery) {
      const meetingDate = new Date(m.startTime ?? m.createdAt);
      advancedMatch = advancedMatch && meetingDate.toDateString() === parsedDateQuery.toDateString();
    } else if (isAdvancedFiltersOpen) {
      // Date filter
      if (dateFilter !== 'all') {
        const meetingDate = new Date(m.createdAt);
        const now = new Date();
        if (dateFilter === 'today') {
          advancedMatch = advancedMatch && meetingDate.toDateString() === now.toDateString();
        } else if (dateFilter === 'this_week') {
          const lastWeek = new Date(now.setDate(now.getDate() - 7));
          advancedMatch = advancedMatch && meetingDate >= lastWeek;
        } else if (dateFilter === 'this_month') {
          const lastMonth = new Date(now.setMonth(now.getMonth() - 1));
          advancedMatch = advancedMatch && meetingDate >= lastMonth;
        }
      }

      // Duration filter
      if (durationFilter !== 'all') {
        const duration = m.recording?.duration || 0;
        if (durationFilter === 'short') {
          advancedMatch = advancedMatch && duration < 1800; // < 30m
        } else if (durationFilter === 'medium') {
          advancedMatch = advancedMatch && duration >= 1800 && duration <= 3600; // 30m-60m
        } else if (durationFilter === 'long') {
          advancedMatch = advancedMatch && duration > 3600; // > 60m
        }
      }

      // Participants filter
      if (participantsFilter !== 'all') {
        const count = getParticipantCount(m.recording?.speakers);
        if (participantsFilter === 'small') {
          advancedMatch = advancedMatch && count >= 1 && count <= 2;
        } else if (participantsFilter === 'medium') {
          advancedMatch = advancedMatch && count >= 3 && count <= 5;
        } else if (participantsFilter === 'large') {
          advancedMatch = advancedMatch && count > 5;
        }
      }

      // Tag Filter
      if (tagFilter !== 'all') {
        advancedMatch = advancedMatch && (m.tags?.some(t => t.id === tagFilter) ?? false);
      }
    }

    return tabMatch && searchMatch && advancedMatch;
  });

  // Réinitialiser la page courante quand un filtre change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, dateQuery, dateFilter, durationFilter, participantsFilter, tagFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMeetings.length / ITEMS_PER_PAGE));
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredMeetings.length);
  const paginatedMeetings = useMemo(() => {
    return filteredMeetings.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredMeetings, startIndex, ITEMS_PER_PAGE]);

  const tabs = ['Toutes', 'Terminées', 'En cours', 'Planifiées'];

  return (
    <div style={{ padding: '32px', background: 'var(--bg-page)', minHeight: '100vh' }}>
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-100" style={{ color: 'var(--text-main)' }}>
            Bibliothèque de réunions
          </h1>
          <p className="text-slate-400 mt-1" style={{ color: 'var(--text-secondary)' }}>
            Retrouvez l'historique de vos réunions passées et à venir.
          </p>
          {parsedDateQuery && (
            <p className="text-sm text-blue-400 mt-2" style={{ color: 'var(--text-tertiary)' }}>
              Réunions du {dateQueryLabel}
            </p>
          )}
        </div>
        <button 
            onClick={() => setIsModalOpen(true)}
            className="px-6 py-3 bg-blue-600 text-white font-bold rounded-lg shadow hover:bg-blue-700 transition flex items-center gap-2"
          >
            <PlusCircle className="w-5 h-5" />
            Nouvelle Réunion
        </button>
      </div>

      {/* Barre de recherche et Filtres avancés */}
      <div className="mb-6 flex flex-col md:flex-row gap-4 items-center justify-between p-4 rounded-xl"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
        <div className="relative w-full md:w-96">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-slate-400" />
          </div>
          <input
            type="text"
            placeholder="Rechercher par titre ou équipe..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
            className="block w-full pl-10 pr-10 py-2 rounded-lg leading-5 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm transition"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button 
            onClick={() => setIsAdvancedFiltersOpen(!isAdvancedFiltersOpen)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
              isAdvancedFiltersOpen 
                ? 'bg-blue-600 bg-opacity-20 border border-blue-500 text-blue-400' 
                : 'text-slate-300 hover:text-slate-100'
            }`}
            style={!isAdvancedFiltersOpen ? { background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' } : {}}
          >
            <Filter className="w-4 h-4" />
            Filtres avancés
          </button>
        </div>
      </div>

      {/* Advanced Filters Dropdown */}
      {isAdvancedFiltersOpen && (
        <div className="mb-6 p-5 rounded-xl animate-in fade-in slide-in-from-top-2"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Date Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" style={{ color: 'var(--text-secondary)' }}>
                Date
              </label>
              <select 
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
                className="w-full py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="all">Toutes les dates</option>
                <option value="today">Aujourd'hui</option>
                <option value="this_week">7 derniers jours</option>
                <option value="this_month">30 derniers jours</option>
              </select>
            </div>

            {/* Duration Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" style={{ color: 'var(--text-secondary)' }}>
                Durée
              </label>
              <select 
                value={durationFilter}
                onChange={(e) => setDurationFilter(e.target.value)}
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
                className="w-full py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="all">Toutes les durées</option>
                <option value="short">Courte (&lt; 30 min)</option>
                <option value="medium">Moyenne (30-60 min)</option>
                <option value="long">Longue (&gt; 1h)</option>
              </select>
            </div>

            {/* Participants Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" style={{ color: 'var(--text-secondary)' }}>
                Participants
              </label>
              <select 
                value={participantsFilter}
                onChange={(e) => setParticipantsFilter(e.target.value)}
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
                className="w-full py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="all">Tous les nombres</option>
                <option value="small">1 - 2 personnes</option>
                <option value="medium">3 - 5 personnes</option>
                <option value="large">Plus de 5 personnes</option>
              </select>
            </div>

            {/* Tag Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2" style={{ color: 'var(--text-secondary)' }}>
                Tag (Contexte)
              </label>
              <select 
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
                className="w-full py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="all">Tous les tags</option>
                {allTags.map(tag => (
                  <option key={tag.id} value={tag.id}>{tag.name}</option>
                ))}
              </select>
            </div>
          </div>
          
          <div className="mt-4 flex justify-end">
            <button 
              onClick={() => {
                setDateFilter('all');
                setDurationFilter('all');
                setParticipantsFilter('all');
                setTagFilter('all');
              }}
              className="text-sm text-slate-400 hover:text-red-400 transition"
            >
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6" style={{ borderBottom: '1px solid var(--border-color)' }}>
        <nav className="flex gap-8" aria-label="Tabs">
          {tabs.map((tab) => {
            // Count using only the tab filter (ignoring text search for the tab counter to show total available per category)
            const count = meetings.filter(m => {
              if (tab === 'Terminées') return m.status === 'processed';
              if (tab === 'En cours') return m.status === 'in_progress' || m.status === 'transcribing';
              if (tab === 'Planifiées') return m.status === 'scheduled';
              return true; // 'Toutes'
            }).length;

            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === tab
                    ? 'border-blue-500 text-blue-500'
                    : 'border-transparent hover:border-slate-400'
                }`}
                style={{ color: activeTab === tab ? '#3b82f6' : 'var(--text-secondary)' }}
              >
                {tab} 
                <span className="ml-2 py-0.5 px-2.5 rounded-full text-xs"
                  style={{ background: 'var(--bg-card-deep)', color: 'var(--text-muted)', border: '1px solid var(--border-color)' }}>
                  {count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Liste */}
      <div className="space-y-4">
        {isLoading ? (
            <div className="text-center py-10"><Loader2 className="animate-spin inline w-6 h-6 text-blue-500"/></div>
        ) : filteredMeetings.length === 0 ? (
          <div className="text-center py-10 rounded-lg" style={{ color: 'var(--text-muted)', background: 'var(--bg-card)', border: '1px dashed var(--border-color)' }}>
            <Video className="w-10 h-10 mx-auto mb-2 opacity-50"/>
            <p>Aucune réunion trouvée dans cette catégorie.</p>
          </div>
        ) : (
          paginatedMeetings.map((meeting) => (
            <Link 
              key={meeting.id} 
              href={`/meeting/${meeting.id}`}
              className="block p-6 rounded-xl hover:shadow-md transition group"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}
            >
              <div className="flex items-center justify-between">
                {/* Partie Gauche : Titre & Équipe */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-slate-100 truncate" style={{ color: 'var(--text-main)' }}>
                      {meeting.title}
                    </h3>
                    {/* Badge Statut */}
                    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                        meeting.status === 'processed' ? 'bg-green-100 text-green-700' :
                        meeting.status === 'in_progress' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-slate-100 text-slate-600'
                    }`} style={{
                        backgroundColor: meeting.status === 'processed' ? 'rgba(16,185,129,0.15)' :
                          meeting.status === 'in_progress' ? 'rgba(245,158,11,0.15)' : 'var(--bg-card-deep)',
                        color: meeting.status === 'processed' ? '#10b981' :
                          meeting.status === 'in_progress' ? '#f59e0b' : 'var(--text-muted)',
                    }}>
                        {meeting.status === 'processed' ? 'Terminée' : 
                         meeting.status === 'in_progress' ? 'En cours' : 
                         meeting.status === 'scheduled' ? 'Planifiée' : meeting.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400 mt-1" style={{ color: 'var(--text-secondary)' }}>
                    Équipe : <span className="font-medium text-slate-300" style={{ color: 'var(--text-secondary)' }}>
                      {meeting.team?.name || 'Aucune'}
                    </span>
                  </p>
                  {meeting.tags && meeting.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {meeting.tags.map(tag => (
                        <span key={tag.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium" style={{ backgroundColor: tag.color + '20', color: tag.color }}>
                          <TagIcon className="w-2.5 h-2.5" />
                          {tag.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Partie Droite : Métadonnées & Action */}
                <div className="flex items-center gap-8 ml-4">
                  {/* Métadonnées */}
                  <div className="hidden md:flex items-center gap-6 text-sm" style={{ color: 'var(--text-muted)' }}>
                    <div className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4"/>
                        <span>{new Date(meeting.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </div>
                    
                    {/* Si traitement terminé, on affiche durée et participants */}
                    {meeting.status === 'processed' && meeting.recording && (
                      <>
                        <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-300">{formatDuration(meeting.recording.duration)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Users className="w-4 h-4"/>
                            <span>{getParticipantCount(meeting.recording.speakers)} participants</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Action Icon */}
                  <div style={{ color: 'var(--text-muted)', transition: 'color 0.2s' }} className="group-hover:text-blue-400">
                    <ChevronRight className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>

      {/* Barre de Pagination */}
      {!isLoading && filteredMeetings.length > 0 && (
        <div 
          className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8 pt-6"
          style={{ borderTop: '1px solid var(--border-color)' }}
        >
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            Affichage de <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{filteredMeetings.length === 0 ? 0 : startIndex + 1}</span> à{' '}
            <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{endIndex}</span> sur{' '}
            <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{filteredMeetings.length}</span> réunion{filteredMeetings.length > 1 ? 's' : ''}
          </p>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-700/30"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Précédent
              </button>

              <div className="flex items-center gap-1">
                {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                  if (p === '...') {
                    return (
                      <span key={`ellipsis-${idx}`} className="px-2 py-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                        …
                      </span>
                    );
                  }
                  const isCurrent = p === currentPage;
                  return (
                    <button
                      key={`page-${p}`}
                      onClick={() => setCurrentPage(p as number)}
                      className={`w-8 h-8 rounded-lg text-xs font-semibold transition flex items-center justify-center ${
                        isCurrent ? 'bg-blue-600 text-white shadow-sm' : 'hover:bg-slate-700/30'
                      }`}
                      style={{
                        background: isCurrent ? '#2563eb' : 'var(--bg-card)',
                        border: isCurrent ? '1px solid #2563eb' : '1px solid var(--border-color)',
                        color: isCurrent ? '#ffffff' : 'var(--text-main)',
                      }}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-700/30"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
              >
                Suivant <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
      <CreateMeetingModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={handleMeetingCreated} />
    </div>
  );
}