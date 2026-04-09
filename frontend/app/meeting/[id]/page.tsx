'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import dynamic from 'next/dynamic';
import { 
  Loader2, Calendar, Clock, Users, FileText, Sparkles, 
  ArrowLeft, Download, Share2, PlayCircle, CheckCircle
} from 'lucide-react';

// Import dynamique Jitsi
const JitsiMeeting = dynamic(() => import('@jitsi/react-sdk').then(mod => mod.JitsiMeeting), {
  ssr: false,
  loading: () => <div className="text-center p-10 bg-gray-900 rounded-lg text-white">Chargement de la salle...</div>
});

interface Meeting {
  id: string;
  title: string;
  status: string;
  jitsiRoomName: string;
  createdAt: string;
  team?: { name: string } | null;
  recording?: {
    duration: number;
    transcription: string;
    summary: string;
    semanticAnalysis: string;
    speakers: string; // JSON string
    status: string;
  } | null;
}

export default function MeetingPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Rafraîchissement auto si en cours d'analyse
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
    const interval = setInterval(() => {
      if(meeting?.status === 'in_progress' || meeting?.recording?.status === 'transcribing') {
        fetchMeeting();
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [id, user, meeting?.status]);

  // Helpers
  const formatDuration = (seconds: number | undefined) => {
    if (!seconds) return '--:--';
    const m = Math.floor(seconds / 60);
    const h = Math.floor(m / 60);
    return h > 0 ? `${h}h ${m % 60}min` : `${m} min`;
  };

  const getParticipantCount = (speakersJson: string | undefined) => {
    if (!speakersJson) return 0;
    try { return JSON.parse(speakersJson).length; } 
    catch { return 0; }
  };

  const getInitials = (name: string) => {
    return name.substring(0, 2).toUpperCase();
  };

  // Parseur de transcription (SPEAKER_00: texte -> [{speaker, text}])
  const getParsedTranscription = (text: string) => {
    if (!text) return [];
    return text.split('\n').map(line => {
      const match = line.match(/^(SPEAKER_\d+): (.*)$/);
      if (match) {
        return { speaker: match[1], text: match[2] };
      }
      return { speaker: 'System', text: line };
    });
  };

  // Couleurs pour les avatars des speakers
  const speakerColors: Record<string, string> = {
    'SPEAKER_00': 'bg-blue-500',
    'SPEAKER_01': 'bg-green-500',
    'SPEAKER_02': 'bg-purple-500',
    'SPEAKER_03': 'bg-red-500',
    'default': 'bg-gray-500'
  };

  if (isLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin w-8 h-8 text-blue-600"/></div>;
  if (!meeting) return <div className="p-10">Réunion introuvable</div>;

  const isActive = meeting.status === 'scheduled' || meeting.status === 'in_progress';
  const transcriptionLines = meeting.recording ? getParsedTranscription(meeting.recording.transcription) : [];

  return (
    <div className="min-h-screen bg-gray-50">
      
      {/* HEADER SECTION */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-full">
                <ArrowLeft className="w-5 h-5 text-gray-600"/>
              </button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">{meeting.title}</h1>
                <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4"/> {new Date(meeting.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </span>
                  {meeting.recording && (
                    <>
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4"/> {formatDuration(meeting.recording.duration)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users className="w-4 h-4"/> {getParticipantCount(meeting.recording.speakers)} participants
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {meeting.recording?.summary && (
                <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700">
                  <Download className="w-4 h-4"/> Exporter
                </button>
              )}
              {isActive && (
                 <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors">
                  <Share2 className="w-4 h-4" /> Partager
                 </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Si réunion active : Jitsi */}
        {isActive && !meeting.recording && (
          <div className="mb-8 bg-gray-900 rounded-xl overflow-hidden shadow-lg h-[70vh] relative w-full">
            <JitsiMeeting
                domain="meet.local:8443"
                roomName={meeting.jitsiRoomName}
                configOverwrite={{ 
                  startWithAudioMuted: false, 
                  startWithVideoMuted: false, 
                  prejoinPageEnabled: false 
                }}
                interfaceConfigOverwrite={{ SHOW_JITSI_WATERMARK: false }}
                userInfo={{ 
                  displayName: user?.name || 'Guest', 
                  email: user?.email || 'guest@example.com' 
                }}
                getIFrameRef={(node) => {
                  // Force l'iframe à prendre 100% de la taille du parent
                  if (node) {
                    node.style.width = '100%';
                    node.style.height = '100%';
                    node.style.position = 'absolute'; // Important pour le positionnement
                    node.style.top = '0';
                    node.style.left = '0';
                    node.style.border = 'none';
                  }
                }}
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* COLONNE PRINCIPALE (Transcription) */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Participants Section (si données dispo) */}
            {meeting.recording?.speakers && (
              <div className="bg-white p-6 rounded-xl shadow-sm border">
                <h3 className="text-sm font-semibold text-gray-500 mb-3">PARTICIPANTS</h3>
                <div className="flex flex-wrap gap-4">
                  {JSON.parse(meeting.recording.speakers).map((speaker: string) => (
                    <div key={speaker} className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-full ${speakerColors[speaker] || speakerColors.default} flex items-center justify-center text-white text-xs font-bold`}>
                        {getInitials(speaker)}
                      </div>
                      <span className="text-sm font-medium text-gray-700">{speaker.replace('_', ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transcription View */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
              <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600"/> Transcription
                </h3>
                {meeting.recording?.status === 'transcribing' && (
                  <span className="text-xs text-blue-600 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin"/> Traitement en cours...</span>
                )}
              </div>
              
              <div className="p-6 max-h-[600px] overflow-y-auto space-y-4 bg-gray-50/50">
                {transcriptionLines.length === 0 && !isActive && (
                  <p className="text-center text-gray-400 py-10">Aucune transcription disponible.</p>
                )}
                
                {transcriptionLines.map((line, index) => (
                  <div key={index} className="flex gap-3">
                    <div className="flex-shrink-0 pt-1">
                       <div className={`w-8 h-8 rounded-full ${speakerColors[line.speaker] || speakerColors.default} flex items-center justify-center text-white text-xs font-bold`}>
                          {getInitials(line.speaker)}
                       </div>
                    </div>
                    <div className="bg-white p-3 rounded-lg shadow-sm border flex-1">
                      <span className={`font-bold text-sm ${speakerColors[line.speaker]?.replace('bg-', 'text-') || 'text-gray-600'}`}>
                        {line.speaker}
                      </span>
                      <p className="text-sm text-gray-800 mt-1">{line.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* COLONNE LATÉRALE (Résumé & Analyse) */}
          <div className="space-y-6">
            
            {/* Statut AI */}
            {meeting.status === 'processed' && (
              <div className="bg-green-50 border border-green-100 p-4 rounded-xl flex items-center gap-3 text-green-800">
                <CheckCircle className="w-5 h-5 text-green-600"/>
                <div className="text-sm font-medium">Analyse terminée avec succès</div>
              </div>
            )}

            {/* Résumé */}
            {meeting.recording?.summary && (
              <div className="bg-white p-6 rounded-xl shadow-sm border">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-purple-500"/> Résumé
                </h3>
                <div className="text-sm text-gray-600 space-y-3">
                  {(() => {
                    try {
                      const s = JSON.parse(meeting.recording.summary);
                      return (
                        <>
                          <p className="italic border-l-4 border-blue-200 pl-3 text-gray-700">"{s.summary}"</p>
                          
                          {s.action_items && s.action_items.length > 0 && (
                            <div>
                              <h4 className="font-semibold text-gray-800 mt-4 mb-2">Actions à suivre</h4>
                              <ul className="space-y-2">
                                {s.action_items.map((item: any, idx: number) => (
                                  <li key={idx} className="flex items-start gap-2 bg-gray-50 p-2 rounded">
                                    <span className="text-blue-600 font-bold mt-0.5">•</span>
                                    <div>
                                      <span className="text-gray-800">{item.task}</span>
                                      {item.assignee && <span className="block text-xs text-gray-400">Assigné à: {item.assignee}</span>}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      );
                    } catch { return <p>Erreur de format</p>; }
                  })()}
                </div>
              </div>
            )}

            {/* Mots clés */}
            {meeting.recording?.semanticAnalysis && (
              <div className="bg-white p-6 rounded-xl shadow-sm border">
                 <h3 className="font-bold text-gray-800 mb-3">Analyse Sémantique</h3>
                 <div className="flex flex-wrap gap-2">
                    {(() => {
                       try {
                         const s = JSON.parse(meeting.recording.semanticAnalysis);
                         return s.keywords?.map((kw: string, idx: number) => (
                           <span key={idx} className="px-2 py-1 bg-gray-100 text-gray-700 rounded-full text-xs">{kw}</span>
                         ));
                       } catch { return null; }
                    })()}
                 </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}