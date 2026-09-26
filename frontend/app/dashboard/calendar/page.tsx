'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, ExternalLink, Users, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import CreateMeetingModal from '@/components/CreateMeetingModal';
import { useToast, ToastContainer } from '@/components/ui/Toast';

const daysOfWeek = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

function getMonthMatrix(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = firstDay.getDay();
  const totalDays = lastDay.getDate();

  const matrix: Array<Array<number | null>> = [];
  let currentDay = 1;

  for (let week = 0; week < 6; week += 1) {
    const weekRow: Array<number | null> = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      if (week === 0 && weekday < startWeekday) {
        weekRow.push(null);
      } else if (currentDay > totalDays) {
        weekRow.push(null);
      } else {
        weekRow.push(currentDay);
        currentDay += 1;
      }
    }
    matrix.push(weekRow);
  }

  return matrix;
}

interface MeetingEvent {
  id: string;
  title: string;
  date: Date;
  type: string;
  participants?: number;
}

interface ApiMeeting {
  id: string;
  title: string;
  createdAt: string;
  startTime?: number | string;
  status?: string;
}

export default function CalendarPage() {
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [events, setEvents] = useState<MeetingEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [dbUser, setDbUser] = useState<any>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingZoom, setIsSyncingZoom] = useState(false);

  const fetchMeetings = () => {
    setIsLoading(true);
    api.get<any>('/meetings?limit=1000')
      .then((res) => {
        const raw = res.data;
        const meetings: ApiMeeting[] = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.data)
          ? raw.data
          : [];

        const mappedEvents = meetings
          .map((meeting) => {
            const startValue = meeting.startTime || meeting.createdAt;
            if (!startValue) return null;

            const date = typeof startValue === 'number'
              ? new Date(startValue)
              : new Date(startValue);

            if (Number.isNaN(date.getTime())) return null;

            return {
              id: meeting.id,
              title: meeting.title || 'Réunion',
              date,
              type: meeting.status === 'processed' ? 'archive' : 'meeting',
            } as MeetingEvent;
          })
          .filter((event): event is MeetingEvent => event !== null);

        setEvents(mappedEvents);
      })
      .catch((err) => {
        console.error('Erreur chargement réunions calendrier:', err);
        setEvents([]);
      })
      .finally(() => setIsLoading(false));
  };

  const fetchDbUser = () => {
    api.get('/auth/me')
      .then((res) => setDbUser(res.data))
      .catch((err) => console.error('Erreur chargement profil utilisateur', err));
  };

  useEffect(() => {
    fetchMeetings();
    fetchDbUser();
  }, []);

  const handleMeetingCreated = (meeting: any) => {
    setIsModalOpen(false);
    if (meeting?.id) {
      toast.success('Réunion créée', 'La réunion a été enregistrée avec succès.');
    }
    fetchMeetings();
  };

  const handleSyncOutlook = async () => {
    setIsSyncing(true);
    try {
      await api.post('/meetings/sync/outlook');
      toast.success('Synchronisation terminée', 'Vos événements Teams/Outlook ont été importés avec succès.');
      fetchMeetings();
    } catch (e) {
      console.error(e);
      toast.error('Erreur de synchro', 'Impossible de récupérer vos événements depuis Microsoft Outlook.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncZoomCalendar = async () => {
    setIsSyncingZoom(true);
    try {
      const res = await api.post('/integrations/zoom/sync');
      const { created, updated, totalFetched } = res.data;
      toast.success(
        'Synchronisation terminée',
        `${created} réunion(s) importée(s), ${updated} réunion(s) mise(s) à jour (${totalFetched} réunions trouvées sur Zoom).`
      );
      fetchMeetings();
    } catch (e: any) {
      console.error(e);
      const msg = e?.response?.data?.message || "Impossible de récupérer vos réunions depuis Zoom.";
      toast.error('Erreur de synchro', msg);
    } finally {
      setIsSyncingZoom(false);
    }
  };

  const handleConnectOutlook = () => {
    if (user?.id) {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
      window.location.href = `${apiUrl}/auth/microsoft-calendar?userId=${user.id}`;
    } else {
      toast.error('Erreur', 'Utilisateur non connecté.');
    }
  };



  const openDateMeetings = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateParam = `${year}-${month}-${day}`;
    router.push(`/dashboard/meetings?date=${dateParam}`);
  };

  const today = new Date();
  const [currentDate, setCurrentDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const matrix = useMemo(
    () => getMonthMatrix(currentDate.getFullYear(), currentDate.getMonth()),
    [currentDate],
  );

  const previousMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const monthLabel = currentDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  const monthEvents = useMemo(
    () => events.filter((event) => (
      event.date.getFullYear() === currentDate.getFullYear()
      && event.date.getMonth() === currentDate.getMonth()
    )),
    [events, currentDate],
  );

  const eventsByDay = useMemo(() => {
    return monthEvents.reduce((acc, event) => {
      const day = event.date.getDate();
      const list = acc[day] ?? [];
      list.push(event);
      acc[day] = list;
      return acc;
    }, {} as Record<number, MeetingEvent[]>);
  }, [monthEvents]);

  const todayEvents = useMemo(() => events.filter((event) => {
    const date = event.date;
    return date.getDate() === today.getDate()
      && date.getMonth() === today.getMonth()
      && date.getFullYear() === today.getFullYear();
  }), [events, today]);

  return (
    <div style={{ padding: '32px', background: 'var(--bg-page)', minHeight: '100vh' }}>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold" style={{ color: 'var(--text-main)' }}>Calendrier</h1>
          <p className="mt-2 text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            Suivez vos réunions planifiées et synchronisez vos événements depuis votre calendrier Microsoft Teams / Outlook.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={previousMonth}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-sm transition"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
          >
            <ChevronLeft className="w-4 h-4" /> Mois précédent
          </button>
          <button
            onClick={nextMonth}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-sm transition"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}
          >
            Mois suivant <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.8fr_1fr]">
        <section className="rounded-[32px] p-6 shadow-sm" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5" style={{ borderBottom: '1px solid var(--border-color)' }}>
            <div>
              <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold" style={{ background: 'rgba(59,130,246,0.15)', color: '#93c5fd' }}>
                <CalendarDays className="w-4 h-4" /> {monthLabel}
              </span>
              <p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>Affichage mensuel des réunions à venir.</p>
            </div>
            <button onClick={() => setIsModalOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800">
              <Plus className="w-4 h-4" /> Ajouter un événement
            </button>
          </div>

          <div className="mt-6 overflow-x-auto">
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--text-muted)' }}>
              {daysOfWeek.map((day) => (
                <div key={day} className="py-2">{day}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-2 mt-3">
              {matrix.flatMap((week, weekIndex) =>
                week.map((day, dayIndex) => {
                  const isToday = day === today.getDate() && currentDate.getMonth() === today.getMonth() && currentDate.getFullYear() === today.getFullYear();
                  const dayEvents = day ? eventsByDay[day] ?? [] : [];
                  const eventForDay = dayEvents[0] ?? null;
                  const canOpen = dayEvents.length > 0 && day !== null;

                  return (
                    <div
                      key={`${weekIndex}-${dayIndex}`}
                      onClick={() => {
                        if (!canOpen) return;
                        if (dayEvents.length === 1) {
                          router.push(`/meeting/${dayEvents[0].id}`);
                        } else {
                          openDateMeetings(new Date(currentDate.getFullYear(), currentDate.getMonth(), day!));
                        }
                      }}
                      className={`min-h-[96px] rounded-3xl p-3 text-left transition ${isToday ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#0f172a]' : ''} ${canOpen ? 'hover:border-blue-500/40 cursor-pointer' : ''}`}
                      style={{
                        background: day ? 'var(--bg-card)' : 'rgba(15,23,42,0.4)',
                        border: day ? '1px solid var(--border-color)' : '1px solid transparent',
                        color: 'var(--text-main)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold" style={{ color: day ? 'var(--text-main)' : 'var(--text-sub)' }}>{day ?? ''}</span>
                        {eventForDay && (
                          <span className="h-2 w-2 rounded-full bg-blue-600" />
                        )}
                      </div>
                      {canOpen && (
                        <p className="mt-1 text-[11px] text-blue-500">
                          {dayEvents.length} réunion{dayEvents.length > 1 ? 's' : ''}
                        </p>
                      )}
                      {eventForDay && (
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/meeting/${eventForDay.id}`);
                          }}
                          className="mt-3 rounded-2xl px-2 py-2 text-[11px] hover:bg-blue-600/30 transition-all cursor-pointer group" 
                          style={{ background: 'rgba(59,130,246,0.18)', color: '#93c5fd' }}
                          title={`Accéder à la réunion : ${eventForDay.title}`}
                        >
                          <p className="font-semibold truncate group-hover:text-white transition-colors">{eventForDay.title}</p>
                          <p>{eventForDay.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
                          {dayEvents.length > 1 && (
                            <p 
                              className="mt-1 text-[10px] hover:underline" 
                              style={{ color: '#60a5fa' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openDateMeetings(new Date(currentDate.getFullYear(), currentDate.getMonth(), day!));
                              }}
                            >
                              +{dayEvents.length - 1} autre réunion
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }),
              )}
            </div>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="rounded-[32px] p-6 shadow-sm" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: 'var(--text-muted)' }}>Aujourd'hui</p>
                <h2 className="mt-2 text-xl font-semibold" style={{ color: 'var(--text-main)' }}>Agenda du jour</h2>
              </div>
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                {isLoading ? 'Chargement...' : `${todayEvents.length} événement${todayEvents.length > 1 ? 's' : ''}`}
              </span>
            </div>

            <div className="mt-6 space-y-4">
              {isLoading && (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Chargement des événements...</p>
              )}
              {!isLoading && todayEvents.length === 0 && (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Aucun événement prévu aujourd'hui.</p>
              )}
              {!isLoading && todayEvents.map((event) => (
                <div 
                  key={event.id} 
                  onClick={() => router.push(`/meeting/${event.id}`)}
                  className="rounded-3xl p-4 cursor-pointer hover:border-blue-500/50 hover:scale-[1.01] transition-all group" 
                  style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}
                  title={`Ouvrir la réunion : ${event.title}`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate group-hover:text-blue-400 transition-colors" style={{ color: 'var(--text-main)' }}>{event.title}</p>
                      <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                        {event.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold shrink-0" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                      <Users className="w-3 h-3" />
                      Réunion
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <Link href="/dashboard/meetings" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition" style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)' }}>
              Voir toutes les réunions <ExternalLink className="w-4 h-4" />
            </Link>
          </div>

          <div className="rounded-[32px] bg-gradient-to-br from-slate-950 to-slate-900 p-6 text-white shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-slate-300">Intégration agenda</p>
                <h2 className="mt-3 text-2xl font-semibold text-blue-200">Microsoft Teams</h2>
              </div>
              <CalendarDays className="h-10 w-10 rounded-2xl bg-white/10 p-2 text-blue-200" />
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              {dbUser?.outlookAccessToken 
                ? 'Votre compte Microsoft Teams est connecté. Vos réunions de calendrier Teams/Outlook sont automatiquement synchronisées.'
                : 'Synchronisez votre calendrier pour afficher vos réunions Teams/Outlook automatiquement et éviter les doublons.'}
            </p>
            {dbUser?.outlookAccessToken ? (
              <button 
                onClick={handleSyncOutlook}
                disabled={isSyncing}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-white px-4 py-3 text-sm font-semibold transition hover:bg-blue-700 disabled:opacity-50"
              >
                {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Synchroniser les réunions
              </button>
            ) : (
              <button 
                onClick={handleConnectOutlook}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-200"
              >
                Connecter Microsoft Teams
              </button>
            )}
            {dbUser?.outlookAccessToken && (
              <p className="mt-4 text-xs text-emerald-400 font-semibold text-center">
                Microsoft Teams connecté ✅
              </p>
            )}
          </div>

          <div className="rounded-[32px] bg-gradient-to-br from-sky-950 to-blue-900 p-6 text-white shadow-sm border border-blue-900/30">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-sky-200">Intégration agenda</p>
                <h2 className="mt-3 text-2xl font-semibold text-sky-200">Zoom Calendar</h2>
              </div>
              <CalendarDays className="h-10 w-10 rounded-2xl bg-white/10 p-2 text-sky-200" />
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              Notre plateforme est connectée à Zoom (S2S). Vous pouvez synchroniser les réunions Zoom directement dans votre calendrier.
            </p>
            <button 
              onClick={handleSyncZoomCalendar}
              disabled={isSyncingZoom}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-white px-4 py-3 text-sm font-semibold transition hover:bg-blue-700 disabled:opacity-50"
            >
              {isSyncingZoom ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Synchroniser les réunions Zoom
            </button>
            <p className="mt-4 text-xs text-sky-300 font-semibold text-center">
              Zoom connecté (S2S) ✅
            </p>
          </div>
        </aside>
      </div>
      <CreateMeetingModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={handleMeetingCreated} />
    </div>
  );
}
