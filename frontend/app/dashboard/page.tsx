'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import CreateMeetingModal from '@/components/CreateMeetingModal';
import api from '@/lib/api';
import Link from 'next/link';
import { 
  Calendar, 
  Clock, 
  CheckCircle, 
  TrendingUp, 
  TrendingDown,
  Video, 
  ArrowRight,
  AlertCircle,
  PlusCircle
} from 'lucide-react';

interface Meeting {
  id: string;
  title: string;
  status: string;
  jitsiRoomName: string;
  createdAt: string;
  startTime?: string;
}

interface PaginatedMeetings {
  data: Meeting[];
}

interface DashboardStats {
  totalMeetingsThisMonth: number;
  meetingsTrend: string;
  completedAnalyses: number;
  totalRecordingsDuration: string;
  nextMeeting: {
    id: string;
    title: string;
    startTime: string;
    platform: string;
    jitsiRoomUrl?: string;
  } | null;
  priorityActions: {
    id: string;
    task: string;
    assignee: string;
    deadline: string;
    meetingId: string;
    meetingTitle: string;
  }[];
}

export default function DashboardPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const handleMeetingCreated = (meeting: any) => {
    setIsModalOpen(false);
    router.push(`/meeting/${meeting.id}`);
  };
  
  useEffect(() => {
    if (user) {
      // 1. Charger les réunions récentes
      api.get<PaginatedMeetings>('/meetings')
        .then(res => {
          setMeetings(res.data.data);
        })
        .catch(err => console.error(err));

      // 2. Charger les statistiques réelles
      api.get('/meetings/dashboard/stats')
        .then(res => {
          setStats(res.data);
        })
        .catch(err => console.error(err))
        .finally(() => setIsStatsLoading(false));
    }
  }, [user]);

  if (isLoading || !user) return null;

  const isNegativeTrend = stats?.meetingsTrend?.startsWith('-');

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-800">Tableau de bord</h1>
            <p className="text-gray-500 mt-1">Vue d'ensemble de vos réunions et activités</p>
          </div>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="px-6 py-3 bg-blue-600 text-white font-bold rounded-lg shadow hover:bg-blue-700 transition flex items-center gap-2"
          >
            <PlusCircle className="w-5 h-5" />
            Nouvelle Réunion
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Réunions ce mois</p>
              <h3 className="text-2xl font-bold text-gray-800">
                {isStatsLoading ? '...' : stats?.totalMeetingsThisMonth ?? 0}
              </h3>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Video className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <div className={`mt-4 flex items-center text-sm ${isNegativeTrend ? 'text-red-600' : 'text-green-600'}`}>
            {isNegativeTrend ? <TrendingDown className="w-4 h-4 mr-1" /> : <TrendingUp className="w-4 h-4 mr-1" />}
            <span>{isStatsLoading ? 'Chargement...' : stats?.meetingsTrend ?? '0% vs mois dernier'}</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Analyse Terminée</p>
              <h3 className="text-2xl font-bold text-gray-800">
                {isStatsLoading ? '...' : stats?.completedAnalyses ?? 0}
              </h3>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <CheckCircle className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4 text-sm text-gray-400">Transcriptions & Résumés OK</div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Durée Enregistrements</p>
              <h3 className="text-2xl font-bold text-gray-800">
                {isStatsLoading ? '...' : stats?.totalRecordingsDuration ?? '0h 00m'}
              </h3>
            </div>
            <div className="p-3 bg-purple-50 rounded-lg">
              <Clock className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-4 text-sm text-gray-400">Cumulé en base de données</div>
        </div>

        {isStatsLoading ? (
          <div className="bg-slate-100 p-6 rounded-xl shadow-sm border border-gray-200 animate-pulse flex items-center justify-center">
            <span className="text-sm text-gray-400">Chargement...</span>
          </div>
        ) : stats?.nextMeeting ? (
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 rounded-xl shadow-sm text-white flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div className="min-w-0 flex-1">
                <p className="text-xs opacity-80 uppercase tracking-wider mb-1 font-semibold">Prochaine réunion</p>
                <h3 className="text-lg font-bold truncate pr-2" title={stats.nextMeeting.title}>
                  {stats.nextMeeting.title}
                </h3>
                <p className="text-xs opacity-90 mt-1 font-medium">
                  {new Date(stats.nextMeeting.startTime).toLocaleString('fr-FR', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>
              <div className="p-2.5 bg-white/20 rounded-lg shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4">
              <button 
                onClick={() => router.push(`/meeting/${stats.nextMeeting?.id}`)}
                className="flex items-center gap-2 text-sm bg-white text-blue-600 px-4 py-2 rounded-lg font-semibold hover:bg-gray-100 transition w-full justify-center shadow-sm"
              >
                Rejoindre <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-slate-800 p-6 rounded-xl shadow-sm text-white flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs opacity-70 uppercase tracking-wider mb-1 font-semibold">Prochaine réunion</p>
                <h3 className="text-base font-bold">Aucune réunion</h3>
                <p className="text-xs opacity-60 mt-1">Planifiez une réunion ou connectez Teams.</p>
              </div>
              <div className="p-2.5 bg-white/10 rounded-lg shrink-0">
                <Calendar className="w-5 h-5 text-slate-400" />
              </div>
            </div>
            <div className="mt-4">
              <button 
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 text-sm bg-white/20 text-white px-4 py-2 rounded-lg font-medium hover:bg-white/30 transition w-full justify-center"
              >
                Créer <PlusCircle className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-gray-800">Réunions récentes</h2>
            <Link href="/dashboard/meetings" className="text-blue-600 text-sm hover:underline">Voir tout</Link>
          </div>
          <div className="space-y-3">
            {meetings.length === 0 && <p className="text-gray-400 text-center py-4">Aucune réunion</p>}
            {meetings.slice(0, 5).map((meeting) => (
              <Link 
                key={meeting.id} 
                href={`/meeting/${meeting.id}`}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-blue-50 hover:border-blue-200 border border-transparent transition cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-3 h-3 rounded-full ${meeting.status === 'processed' ? 'bg-green-500' : meeting.status === 'in_progress' ? 'bg-yellow-500 animate-pulse' : 'bg-gray-400'}`}></div>
                  <div>
                    <p className="font-semibold text-gray-800">{meeting.title}</p>
                    <p className="text-xs text-gray-500">{new Date(meeting.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <span className={`px-3 py-1 text-xs font-bold rounded-full ${meeting.status === 'processed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                  {meeting.status === 'processed' ? 'Analyse Terminée' : 'En cours...'}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex justify-between items-center mb-4 border-b pb-3">
            <h2 className="text-lg font-bold text-gray-800">Actions prioritaires</h2>
            <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded font-semibold">Tâches IA</span>
          </div>
          <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
            {isStatsLoading ? (
              <p className="text-sm text-gray-400 text-center py-4">Chargement des actions...</p>
            ) : !stats || stats.priorityActions.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle className="w-10 h-10 text-green-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-gray-700">Tout est à jour !</p>
                <p className="text-xs text-gray-400 mt-1">Aucune action assignée issue des analyses de réunion.</p>
              </div>
            ) : (
              stats.priorityActions.map((action) => (
                <div 
                  key={action.id}
                  onClick={() => router.push(`/meeting/${action.meetingId}`)}
                  className="flex gap-3 p-3 hover:bg-slate-50 border border-slate-100 rounded-xl transition cursor-pointer min-w-0"
                >
                  <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-800 leading-tight" title={action.task}>
                      {action.task}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <p className="text-[11px] text-gray-400 truncate max-w-[140px]">
                        📁 {action.meetingTitle}
                      </p>
                      {action.assignee && action.assignee !== 'Non assigné' && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-semibold truncate shrink-0 max-w-[90px]">
                          👤 {action.assignee}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <CreateMeetingModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={handleMeetingCreated} />
    </div>
  );
}