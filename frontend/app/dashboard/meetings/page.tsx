// frontend/app/dashboard/meetings/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Video, Clock, Users, ChevronRight, PlusCircle, Loader2 } from 'lucide-react';

interface Meeting {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  team?: { name: string } | null;
  recording?: {
    id: string;
    duration: number;
    speakers: string; // JSON string
  } | null;
}

export default function MeetingsLibraryPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [activeTab, setActiveTab] = useState('Toutes');
  const [isLoading, setIsLoading] = useState(true);

  // Chargement des données
  useEffect(() => {
    if (user) {
      api.get('/meetings')
        .then(res => setMeetings(res.data))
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
    if (activeTab === 'Toutes') return true;
    if (activeTab === 'Terminées') return m.status === 'processed';
    if (activeTab === 'En cours') return m.status === 'in_progress' || m.status === 'transcribing';
    if (activeTab === 'Planifiées') return m.status === 'scheduled';
    return true;
  });

  const tabs = ['Toutes', 'Terminées', 'En cours', 'Planifiées'];

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Bibliothèque de réunions</h1>
          <p className="text-gray-500 mt-1">Retrouvez l'historique de vos réunions passées et à venir.</p>
        </div>
        <button 
          onClick={handleCreateMeeting}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg shadow hover:bg-blue-700 transition"
        >
          <PlusCircle className="w-5 h-5" />
          Nouvelle réunion
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-gray-200">
        <nav className="flex gap-8" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                activeTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab} 
              {/* Affichage du count (optionnel) */}
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2.5 rounded-full text-xs">
                {tab === 'Toutes' ? meetings.length : meetings.filter(m => 
                    (tab === 'Terminées' && m.status === 'processed') ||
                    (tab === 'En cours' && (m.status === 'in_progress' || m.status === 'transcribing')) ||
                    (tab === 'Planifiées' && m.status === 'scheduled')
                ).length}
              </span>
            </button>
          ))}
        </nav>
      </div>

      {/* Liste */}
      <div className="space-y-4">
        {isLoading ? (
            <div className="text-center py-10"><Loader2 className="animate-spin inline w-6 h-6 text-blue-500"/></div>
        ) : filteredMeetings.length === 0 ? (
          <div className="text-center py-10 text-gray-400 bg-white rounded-lg border border-dashed">
            <Video className="w-10 h-10 mx-auto mb-2 opacity-50"/>
            <p>Aucune réunion trouvée dans cette catégorie.</p>
          </div>
        ) : (
          filteredMeetings.map((meeting) => (
            <Link 
              key={meeting.id} 
              href={`/meeting/${meeting.id}`}
              className="block bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md hover:border-blue-200 transition group"
            >
              <div className="flex items-center justify-between">
                {/* Partie Gauche : Titre & Équipe */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-gray-800 truncate">{meeting.title}</h3>
                    {/* Badge Statut */}
                    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                        meeting.status === 'processed' ? 'bg-green-100 text-green-700' :
                        meeting.status === 'in_progress' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-gray-100 text-gray-600'
                    }`}>
                        {meeting.status === 'processed' ? 'Terminée' : 
                         meeting.status === 'in_progress' ? 'En cours' : 
                         meeting.status === 'scheduled' ? 'Planifiée' : meeting.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    {meeting.team?.name || 'Aucune équipe assignée'}
                  </p>
                </div>

                {/* Partie Droite : Métadonnées & Action */}
                <div className="flex items-center gap-8 ml-4">
                  {/* Métadonnées */}
                  <div className="hidden md:flex items-center gap-6 text-sm text-gray-500">
                    <div className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4"/>
                        <span>{new Date(meeting.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </div>
                    
                    {/* Si traitement terminé, on affiche durée et participants */}
                    {meeting.status === 'processed' && meeting.recording && (
                      <>
                        <div className="flex items-center gap-1.5">
                            <span className="font-medium text-gray-700">{formatDuration(meeting.recording.duration)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Users className="w-4 h-4"/>
                            <span>{getParticipantCount(meeting.recording.speakers)} participants</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Action Icon */}
                  <div className="text-gray-300 group-hover:text-blue-600 transition">
                    <ChevronRight className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}