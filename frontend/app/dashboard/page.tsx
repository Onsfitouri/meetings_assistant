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

export default function DashboardPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [stats, setStats] = useState({ total: 0, completed: 0, upcoming: 0 });
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const handleMeetingCreated = (meetingId: string) => {
    setIsModalOpen(false);
    router.push(`/meeting/${meetingId}`);
  };
  
  useEffect(() => {
    if (user) {
      api.get('/meetings')
        .then(res => {
          const data = res.data;
          setMeetings(data);
          
          // Calcul simple de stats
          const now = new Date();
          setStats({
            total: data.length,
            completed: data.filter((m: Meeting) => m.status === 'processed').length,
            upcoming: data.filter((m: Meeting) => new Date(m.startTime || m.createdAt) > now).length
          });
        })
        .catch(err => console.error(err));
    }
  }, [user]);

  if (isLoading || !user) return null; // Layout gère la redirection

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
        onClick={() => setIsModalOpen(true)} // Ouvre le modal au lieu de créer direct
        className="px-6 py-3 bg-blue-600 text-white font-bold rounded-lg shadow hover:bg-blue-700 transition flex items-center gap-2"
      >
        <PlusCircle className="w-5 h-5" />
        Nouvelle Réunion
      </button>
  </div>
        
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Card 1: Total Meetings */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Réunions ce mois</p>
              <h3 className="text-2xl font-bold text-gray-800">{stats.total}</h3>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Video className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm text-green-600">
            <TrendingUp className="w-4 h-4 mr-1" />
            <span>+12% vs mois dernier</span>
          </div>
        </div>

        {/* Card 2: Completed */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Analyse Terminée</p>
              <h3 className="text-2xl font-bold text-gray-800">{stats.completed}</h3>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <CheckCircle className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4 text-sm text-gray-400">
            Transcriptions & Résumés OK
          </div>
        </div>

        {/* Card 3: Duration (Mock) */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 mb-1">Durée Enregistrements</p>
              <h3 className="text-2xl font-bold text-gray-800">12h 30m</h3>
            </div>
            <div className="p-3 bg-purple-50 rounded-lg">
              <Clock className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm text-green-600">
            <TrendingUp className="w-4 h-4 mr-1" />
            <span>+8% vs mois dernier</span>
          </div>
        </div>

        {/* Card 4: Next Meeting */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 rounded-xl shadow-sm text-white">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm opacity-80 mb-1">Prochaine réunion</p>
              <h3 className="text-xl font-bold">Sprint Planning</h3>
            </div>
            <div className="p-3 bg-white/20 rounded-lg">
              <Calendar className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-6">
            <button className="flex items-center gap-2 text-sm bg-white text-blue-600 px-4 py-2 rounded-lg font-medium hover:bg-gray-100 transition">
              Rejoindre
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Lists Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Recent Meetings (takes 2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-gray-800">Réunions récentes</h2>
            <Link href="/dashboard/meetings" className="text-blue-600 text-sm hover:underline">Voir tout</Link>
          </div>
          
          <div className="space-y-3">
            {meetings.length === 0 && <p className="text-gray-400 text-center py-4">Aucune réunion</p>}
            
            {meetings.slice(0, 15).map((meeting) => (
              <Link 
                key={meeting.id} 
                href={`/meeting/${meeting.id}`} // Lien vers la page de détail
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-blue-50 hover:border-blue-200 border border-transparent transition cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-3 h-3 rounded-full ${
                    meeting.status === 'processed' ? 'bg-green-500' : 
                    meeting.status === 'in_progress' ? 'bg-yellow-500 animate-pulse' : 'bg-gray-400'
                  }`}></div>
                  <div>
                    <p className="font-semibold text-gray-800">{meeting.title}</p>
                    <p className="text-xs text-gray-500">{new Date(meeting.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                
                {/* Badge de statut visible */}
                <span className={`px-3 py-1 text-xs font-bold rounded-full ${
                   meeting.status === 'processed' 
                    ? 'bg-green-100 text-green-700' 
                    : 'bg-yellow-100 text-yellow-700'
                }`}>
                  {meeting.status === 'processed' ? 'Analyse Terminée' : 'En cours...'}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Priority Actions (takes 1 col) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-gray-800">Actions prioritaires</h2>
          </div>
          
          <div className="space-y-4">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-gray-800">Valider le compte rendu</p>
                <p className="text-xs text-gray-500">Revue Sprint #12</p>
              </div>
            </div>
            <div className="flex gap-3">
              <CheckCircle className="w-5 h-5 text-yellow-500 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-gray-800">Envoyer le rapport</p>
                <p className="text-xs text-gray-500">Client Alpha</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Calendar className="w-5 h-5 text-blue-500 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-gray-800">Planifier le Audit</p>
                <p className="text-xs text-gray-500">Équipe Technique</p>
              </div>
            </div>
          </div>
        </div>

      </div>
      <CreateMeetingModal 
            isOpen={isModalOpen} 
            onClose={() => setIsModalOpen(false)} 
            onSuccess={handleMeetingCreated}
        />
    </div>
  );
}