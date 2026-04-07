'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import dynamic from 'next/dynamic';
import { Loader2, Calendar, Users, FileText, Sparkles, Clock } from 'lucide-react';

// Importation dynamique pour Jitsi (SSR désactivé)
const JitsiMeeting = dynamic(() => import('@jitsi/react-sdk').then(mod => mod.JitsiMeeting), {
  ssr: false,
  loading: () => <p className="text-center p-10">Chargement de la salle de réunion...</p>
});

interface Meeting {
  id: string;
  title: string;
  status: string;
  jitsiRoomName: string;
  createdAt: string;
  recording?: {
    transcription: string;
    summary: string;
    semanticAnalysis: string;
    status: string;
  };
}

export default function MeetingPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Polling pour mettre à jour les infos (simulation temps réel)
  useEffect(() => {
    const fetchMeeting = () => {
      if (user && id) {
        api.get(`/meetings/${id}`)
          .then(res => setMeeting(res.data))
          .catch(err => console.error(err))
          .finally(() => setIsLoading(false));
      }
    };

    fetchMeeting();
    
    // Rafraîchir toutes les 5 secondes si le statut est 'in_progress' pour voir la magie de l'IA
    const interval = setInterval(() => {
      if(meeting?.status === 'in_progress' || meeting?.recording?.status === 'transcribing') {
        fetchMeeting();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [id, user, meeting?.status]);

  if (authLoading || isLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (!meeting) return <div className="p-10">Réunion non trouvée</div>;
  //{console.log("Données reçues par le frontend :", meeting)}
  // {console.log("Enregistrement présent ?", meeting.recording)}
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      {/* Header */}
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{meeting.title}</h1>
          <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
            <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {new Date(meeting.createdAt).toLocaleString()}</span>
            <span className={`px-2 py-1 rounded text-xs font-bold ${
              meeting.status === 'processed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
            }`}>
              {meeting.status}
            </span>
          </div>
        </div>
        <button onClick={() => router.push('/dashboard')} className="text-gray-600 hover:text-gray-900 border px-4 py-2 rounded">
          Retour
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Colonne Gauche : Jitsi Video */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow overflow-hidden">
          {/* CORRECTION ICI : On remplace aspect-video par une hauteur minimale ou relative */}
          <div className="h-[70vh] bg-gray-900 relative w-full">
            {user && meeting.jitsiRoomName && (
              <JitsiMeeting
                domain="meet.local:8443"
                roomName={meeting.jitsiRoomName}
                configOverwrite={{
                  startWithAudioMuted: false,
                  startWithVideoMuted: false,
                  prejoinPageEnabled: false,
                }}
                interfaceConfigOverwrite={{
                  SHOW_JITSI_WATERMARK: false,
                  // Important pour s'assurer que le fond prend toute la place
                  DEFAULT_BACKGROUND: '#111', 
                }}
                userInfo={{
                  displayName: user.name,
                  email: user.email
                }}
                onApiReady={(externalApi) => {
                  console.log('Jitsi API Ready', externalApi);
                }}
                getIFrameRef={(node) => {
                  // On force l'iframe à prendre 100% de la hauteur du parent
                  if (node) {
                    node.style.border = 'none';
                    node.style.width = '100%';
                    node.style.height = '100%'; 
                    node.style.minHeight = '600px'; // Sécurité
                  }
                }}
              />
            )}

        </div>
          <div className="p-4 border-t">
            <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Users className="w-4 h-4"/> Participants</h3>
            <p className="text-sm text-gray-500 mt-1">Connectez-vous pour démarrer l'enregistrement.</p>
            <div className="mt-2 p-2 bg-blue-50 rounded text-blue-800 text-sm">
              Pour tester le pipeline : Cliquez sur les 3 points dans Jitsi → "Start recording".
            </div>
          </div>
        </div>
        

        {/* Colonne Droite : Résultats IA */}
        <div className="space-y-6">
          
          {/* Statut IA */}
          <div className="bg-white p-6 rounded-xl shadow">
            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-500" />
              Analyse Intelligente
            </h3>
            
            {meeting.status === 'scheduled' && (
              <p className="text-gray-400 text-sm">En attente du début de la réunion...</p>
            )}
            
            {meeting.status === 'in_progress' && !meeting.recording && (
              <div className="flex items-center gap-2 text-yellow-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Enregistrement en cours...</span>
              </div>
            )}

            {meeting.recording?.status === 'transcribing' && (
              <div className="flex items-center gap-2 text-blue-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Transcription IA en cours...</span>
              </div>
            )}

            {meeting.recording?.status === 'completed' && (
              <div className="text-green-600 text-sm font-medium flex items-center gap-2">
                <FileText className="w-4 h-4" /> Analyse Terminée !
              </div>
            )}
          </div>

          {/* Résumé */}
          {meeting.recording?.summary && (
            <div className="bg-white p-6 rounded-xl shadow">
              <h3 className="font-bold text-gray-800 mb-2">Résumé</h3>
              <div className="text-sm text-gray-600 space-y-2">
                <p className="italic">"{JSON.parse(meeting.recording.summary)?.summary}"</p>
                <div className="mt-2">
                  <strong>Action Items:</strong>
                  <ul className="list-disc ml-4 text-gray-500">
                    {JSON.parse(meeting.recording.summary)?.action_items?.map((item: any, idx: number) => (
                      <li key={idx}>{item.task}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Transcription */}
          {meeting.recording?.transcription && (
            <div className="bg-white p-6 rounded-xl shadow max-h-96 overflow-y-auto">
              <h3 className="font-bold text-gray-800 mb-2 sticky top-0 bg-white pb-2">Transcription</h3>
              <pre className="text-xs text-gray-500 whitespace-pre-wrap font-sans">
                {meeting.recording.transcription}
              </pre>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}