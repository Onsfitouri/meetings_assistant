'use client';
import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import dynamic from 'next/dynamic';
import { 
  Loader2, Calendar, Clock, Users, ArrowLeft, Download, 
  FileText, Sparkles, CheckCircle, ListChecks, Lightbulb, Gavel, Play, MessageSquare, Search, X, Edit2, Check, RefreshCw, MessageCircle, StickyNote, Trash2
} from 'lucide-react';
import MeetingStats from '@/components/MeetingStats';
import MeetingAssistant from '@/components/MeetingAssistant';
import { useToast, ToastContainer } from '@/components/ui/Toast';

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
  chatHistory?: string | any[];
  recording?: {
    id: string;
    duration: number;
    transcription: string;
    summary: string;
    speakers: string;
    status: string;
    semanticAnalysis: string; 
    diarization: string;
    segments?: {
      id: string;
      speaker: string;
      startTime: number;
      endTime: number;
      text: string;
    }[];
  } | null;
}

export default function MeetingPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'statics'|'transcription' | 'chat' | 'synthese' | 'actions' | 'assistant' | 'notes'>('synthese');
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [transcriptionSearch, setTranscriptionSearch] = useState('');
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingSpeakerName, setEditingSpeakerName] = useState<string | null>(null);
  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [meetingNotes, setMeetingNotes] = useState<{ id: string; content: string; createdAt: string; updatedAt: string; user: { id: string; name: string } }[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]); // Nouvel état pour le chat
  const chatMessagesRef = useRef<any[]>([]);
  const toast = useToast();

  const handleRegenerate = async () => {
    if (!meeting?.recording?.id) return;
    setIsRegenerating(true);
    try {
        await api.post(`/recordings/${meeting.recording.id}/regenerate`);
        toast.success('Analyse lancée', 'La nouvelle synthèse sera prête dans quelques instants.');
    } catch (err) {
        console.error(err);
        toast.error('Erreur', 'Impossible de lancer la régénération.');
    } finally {
        setIsRegenerating(false);
    }
  };

  const handleRenameSpeaker = async (oldName: string) => {
    if (!meeting?.recording?.id) return;
    try {
        await api.patch(`/recordings/${meeting.recording.id}/rename-speaker`, { 
            oldName, 
            newName: newSpeakerName 
        });
        
        // Update local state globally for all segments
        if (meeting?.recording?.segments) {
            const updatedSegments = meeting.recording.segments.map(s => 
                s.speaker === oldName ? { ...s, speaker: newSpeakerName } : s
            );
            setMeeting({
                ...meeting,
                recording: {
                    ...meeting.recording,
                    segments: updatedSegments
                }
            });
        }
        setEditingSpeakerName(null);
        toast.success('Succès', 'Nom du locuteur mis à jour');
    } catch (err) {
        console.error(err);
        toast.error('Erreur', 'Impossible de renommer le locuteur');
    }
  };

  const handleUpdateSegment = async (segmentId: string) => {
    try {
        await api.patch(`/recordings/segments/${segmentId}`, { text: editingText });
        
        // Update local state
        if (meeting?.recording?.segments) {
            const updatedSegments = meeting.recording.segments.map(s => 
                s.id === segmentId ? { ...s, text: editingText } : s
            );
            setMeeting({
                ...meeting,
                recording: {
                    ...meeting.recording,
                    segments: updatedSegments
                }
            });
        }
        setEditingSegmentId(null);
        toast.success('Succès', 'Transcription mise à jour');
    } catch (err) {
        console.error(err);
        toast.error('Erreur', 'Impossible de mettre à jour le segment');
    }
  };

  const fetchMeetingNotes = async () => {
    if (!id) return;
    setIsLoadingNotes(true);

    try {
      const res = await api.get(`/meetings/${id}/notes`);
      setMeetingNotes(res.data);
    } catch (err) {
      console.error('Erreur récupération des notes', err);
    } finally {
      setIsLoadingNotes(false);
    }
  };

  const handleCreateNote = async () => {
    if (!noteDraft.trim()) return;
    setIsSavingNote(true);

    try {
      const res = await api.post(`/meetings/${id}/notes`, { content: noteDraft });
      setMeetingNotes((prev) => [res.data, ...prev]);
      setNoteDraft('');
      toast.success('Note ajoutée', 'Votre note a bien été enregistrée.');
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible d’enregistrer la note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleSaveNote = async (noteId: string) => {
    if (!editingNoteContent.trim()) return;
    setIsSavingNote(true);

    try {
      const res = await api.patch(`/notes/${noteId}`, { content: editingNoteContent });
      setMeetingNotes((prev) => prev.map((note) => note.id === noteId ? res.data : note));
      setEditingNoteId(null);
      setEditingNoteContent('');
      toast.success('Note mise à jour', 'Modifications enregistrées.');
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible de mettre à jour la note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!window.confirm('Supprimer cette note ?')) return;

    try {
      await api.delete(`/notes/${noteId}`);
      setMeetingNotes((prev) => prev.filter((note) => note.id !== noteId));
      toast.success('Note supprimée', 'La note a été supprimée.');
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible de supprimer la note.');
    }
  };

  useEffect(() => {
    const fetchMeeting = () => {
      if (user && id) {
        api.get(`/meetings/${id}`)
          .then(res => setMeeting(res.data))
          .catch(err => {
             console.error(err);
             if (err.response?.status === 403) {
                 toast.error('Accès refusé', "Vous n'êtes pas autorisé à consulter cette réunion.");
                 setTimeout(() => router.push('/dashboard'), 1800);
             }
          })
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

  useEffect(() => {
    fetchMeetingNotes();
  }, [id, user]);

  useEffect(() => {
    const fetchStreamUrl = async () => {
      if (meeting?.recording?.id) {
        try {
          const res = await api.get(`/recordings/${meeting.recording.id}/stream`);
          setStreamUrl(res.data.url);
        } catch (error) {
          console.error("Erreur récupération URL stream", error);
        }
      }
    };
    fetchStreamUrl();
  }, [meeting?.recording?.id]);

  useEffect(() => {
    if (meeting && !meeting.recording && meeting.chatHistory) {
      setActiveTab('chat');
    }
  }, [meeting]);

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

  const formatTimestamp = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const seekTo = (time: number) => {
    if (videoElement) {
        videoElement.currentTime = time;
        videoElement.play();
        videoElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const getInitials = (name: string) => name.substring(0, 2).toUpperCase();

  const highlightText = (text: string, search: string) => {
    if (!search.trim()) return text;
    const parts = text.split(new RegExp(`(${search})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) => 
          part.toLowerCase() === search.toLowerCase() ? 
            <mark key={i} className="bg-yellow-200 text-yellow-900 rounded-sm px-0.5">{part}</mark> : 
            part
        )}
      </span>
    );
  };

  const speakerColors: Record<string, string> = {
    'SPEAKER_00': 'bg-blue-500', 'SPEAKER_01': 'bg-green-500',
    'SPEAKER_02': 'bg-purple-500', 'SPEAKER_03': 'bg-red-500', 'default': 'bg-gray-500'
  };

  if (isLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin w-8 h-8 text-blue-600"/></div>;
  if (!meeting) return <div className="p-10">Réunion introuvable</div>;

  const isActive = meeting.status === 'scheduled' || meeting.status === 'in_progress';

  let summaryData: any = null;
  try {
    summaryData = meeting.recording?.summary ? JSON.parse(meeting.recording.summary) : null;
  } catch (e) { console.error("Erreur parsing summary", e); }

  return (
    <div className="min-h-screen bg-gray-50">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-full">
                <ArrowLeft className="w-5 h-5 text-gray-600"/>
              </button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">{meeting.title}</h1>
                <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                  <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4"/> {new Date(meeting.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  {meeting.recording && (
                    <>
                      <span className="flex items-center gap-1.5"><Clock className="w-4 h-4"/> {formatDuration(meeting.recording.duration)}</span>
                      <span className="flex items-center gap-1.5"><Users className="w-4 h-4"/> {getParticipantCount(meeting.recording.speakers)} participants</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {meeting.recording?.summary && (
                <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700">
                  <Download className="w-4 h-4"/> Exporter PDF
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6">
        
        {isActive && !meeting.recording && (
          <div className="mb-8 bg-gray-900 rounded-xl overflow-hidden shadow-lg h-[70vh] relative w-full">
             <JitsiMeeting
                domain="meet.local:8443"
                roomName={meeting.jitsiRoomName}
                configOverwrite={{ startWithAudioMuted: false, startWithVideoMuted: false, prejoinPageEnabled: false }}
                interfaceConfigOverwrite={{ SHOW_JITSI_WATERMARK: false }}
                userInfo={{ displayName: user?.name || 'Guest', email: user?.email || 'guest@example.com' }}
                onApiReady={(externalApi) => {
                  console.log("Jitsi API Ready - Écoute du chat activée");
                  
                  externalApi.addListener('incomingMessage', (event: any) => {
                    console.log("Nouveau message reçu dans Jitsi :", event);
                    const newMsg = { speaker: event.nick || event.from, text: event.message, time: new Date() };
                    setChatMessages(prev => {
                      const updated = [...prev, newMsg];
                      chatMessagesRef.current = updated;
                      return updated;
                    });
                  });
              
                  externalApi.addListener('outgoingMessage', (event: any) => {
                    console.log("J'ai envoyé un message :", event);
                    const newMsg = { speaker: user?.name || 'Moi', text: event.message, time: new Date() };
                    setChatMessages(prev => {
                      const updated = [...prev, newMsg];
                      chatMessagesRef.current = updated;
                      return updated;
                    });
                  });
                }}
                onReadyToClose={async () => {
                  console.log("Fermeture de la réunion. Sauvegarde du chat...", chatMessagesRef.current);
                  if (chatMessagesRef.current.length > 0) {
                      try {
                          await api.patch(`/meetings/${meeting.id}/chat`, { chatHistory: chatMessagesRef.current });
                      } catch (err) {
                          console.error("Erreur lors de la sauvegarde du chat:", err);
                      }
                  }
                  window.location.reload(); // Ou rediriger vers le dashboard
                }}
                getIFrameRef={(node) => {
                  if (node) {
                    node.style.width = '100%'; node.style.height = '100%';
                    node.style.position = 'absolute'; node.style.top = '0'; node.style.left = '0'; node.style.border = 'none';
                  }
                }}
             />
          </div>
        )}

        {meeting.recording && streamUrl && (
        <div className="mb-6 bg-gray-900 rounded-xl overflow-hidden shadow-lg border border-gray-800">
          <div className="p-2 bg-gray-800 flex items-center gap-2 text-white text-xs">
              <Play className="w-4 h-4 text-blue-400"/>
              <span>Lecture de l'enregistrement</span>
              <span className="ml-auto text-gray-400">{formatDuration(meeting.recording.duration)}</span>
          </div>
          <video 
            ref={(el) => setVideoElement(el)}
            controls 
            className="w-full max-h-[450px] bg-black"
            src={streamUrl}
          >
            Votre navigateur ne supporte pas la lecture.
          </video>
        </div>
        )}

        {(meeting.recording || meeting.chatHistory || isActive) && (
          <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
            
            <div className="flex border-b border-gray-200 bg-gray-50">
              <button onClick={() => setActiveTab('synthese')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'synthese' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><Sparkles className="w-4 h-4"/> Synthèse</button>
              <button onClick={() => setActiveTab('actions')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'actions' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><ListChecks className="w-4 h-4"/> Actions</button>
              <button onClick={() => setActiveTab('transcription')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'transcription' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><FileText className="w-4 h-4"/> Transcription</button>
              <button onClick={() => setActiveTab('chat')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'chat' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><MessageCircle className="w-4 h-4"/> Chat Écrit</button>
              <button onClick={() => setActiveTab('notes')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'notes' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><StickyNote className="w-4 h-4"/> Notes</button>
              <button onClick={() => setActiveTab('statics')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'statics' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><Users className="w-4 h-4"/> Statistiques</button>
              <button onClick={() => setActiveTab('assistant')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition ${activeTab === 'assistant' ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><MessageSquare className="w-4 h-4"/> Assistant IA</button>
            </div>

            <div className="p-6 min-h-[400px]">
              
              {activeTab === 'synthese' && !summaryData && (
                <p className="text-center text-gray-400 py-10">Aucune synthèse disponible pour cette réunion.</p>
              )}

              {activeTab === 'synthese' && summaryData && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-3 bg-blue-50 p-6 rounded-xl border border-blue-100">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-4">
                      <h3 className="text-lg font-bold text-blue-800 flex items-center gap-2">
                        <Lightbulb className="w-5 h-5"/> Vue d'ensemble
                      </h3>
                      <button 
                         onClick={handleRegenerate}
                         disabled={isRegenerating}
                         className={`flex items-center gap-2 px-4 py-2 bg-white text-blue-600 text-xs font-bold rounded-lg border border-blue-200 hover:bg-blue-50 transition shadow-sm ${isRegenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                         title="Relancer l'analyse IA (Prend en compte vos corrections)"
                       >
                         <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`}/>
                         {isRegenerating ? 'Analyse en cours...' : 'Régénérer la synthèse'}
                       </button>
                    </div>
                    <p className="text-gray-700 leading-relaxed">{summaryData.summary}</p>
                  </div>

                  <div className="bg-white p-6 rounded-xl border shadow-sm">
                    <h3 className="text-md font-bold text-gray-800 mb-3 flex items-center gap-2"><Sparkles className="w-4 h-4 text-yellow-500"/> Points Clés</h3>
                    <ul className="space-y-2">
                      {summaryData.key_points?.map((point: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-gray-600"><span className="text-blue-500 mt-1">•</span>{point}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-xl border shadow-sm">
                    <h3 className="text-md font-bold text-gray-800 mb-3 flex items-center gap-2"><Gavel className="w-4 h-4 text-indigo-500"/> Décisions Prises</h3>
                    {summaryData.decisions?.length > 0 ? (
                       <ul className="space-y-2">
                        {summaryData.decisions.map((decision: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-gray-600"><CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0"/>{decision}</li>
                        ))}
                      </ul>
                    ) : ( <p className="text-sm text-gray-400 italic">Aucune décision formelle détectée.</p> )}
                  </div>

                  <div className="bg-white p-6 rounded-xl border shadow-sm">
                    <h3 className="text-md font-bold text-gray-800 mb-3">Analyse Sémantique</h3>
                     <div className="flex flex-wrap gap-2">
                      {(() => {
                         try {
                           const sem = JSON.parse(meeting.recording?.semanticAnalysis || '{}');
                           return sem.keywords?.map((kw: string, idx: number) => (
                             <span key={idx} className="px-2 py-1 bg-gray-100 text-gray-700 rounded-full text-xs">{kw}</span>
                           ));
                         } catch { return null; }
                      })()}
                     </div>
                  </div>
                </div>
              )}

              {activeTab === 'actions' && !summaryData && (
                <p className="text-center text-gray-400 py-10">Aucune action détectée pour cette réunion.</p>
              )}

              {activeTab === 'actions' && summaryData && (
                <div>
                  <h3 className="text-lg font-bold text-gray-800 mb-4">Plan d'Action</h3>
                  {summaryData.action_items?.length > 0 ? (
                    <div className="space-y-3">
                      {summaryData.action_items.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border hover:border-blue-200 transition">
                          <div className="flex items-center gap-3">
                            <input type="checkbox" className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"/>
                            <span className="font-medium text-gray-800">{item.task}</span>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            {item.assignee && <span className="flex items-center gap-1 bg-white px-2 py-1 rounded border text-xs"><Users className="w-3 h-3"/> {item.assignee}</span>}
                            {item.deadline && <span className="flex items-center gap-1 text-xs"><Clock className="w-3 h-3"/> {item.deadline}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : ( <div className="text-center py-10 text-gray-400">Aucune action identifiée.</div> )}
                </div>
              )}

              {activeTab === 'transcription' && (
                <div className="space-y-4">
                  <div className="relative mb-6">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Search className="h-5 w-5 text-gray-400" />
                    </div>
                    <input
                      type="text"
                      className="block w-full pl-10 pr-10 py-2.5 border border-gray-200 rounded-xl leading-5 bg-gray-50 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition sm:text-sm"
                      placeholder="Chercher un mot, une phrase ou un participant..."
                      value={transcriptionSearch}
                      onChange={(e) => setTranscriptionSearch(e.target.value)}
                    />
                    {transcriptionSearch && (
                      <button onClick={() => setTranscriptionSearch('')} className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-red-500 transition">
                        <X className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  {(!meeting.recording?.segments || meeting.recording.segments.length === 0) ? (
                    <p className="text-center text-gray-400 py-10">Aucune transcription détaillée disponible.</p>
                  ) : (
                    (() => {
                      const filtered = meeting.recording.segments.filter(s => 
                        s.text.toLowerCase().includes(transcriptionSearch.toLowerCase()) || 
                        s.speaker.toLowerCase().includes(transcriptionSearch.toLowerCase())
                      );

                      if (filtered.length === 0) return <p className="text-center text-gray-400 py-10">Aucun résultat.</p>;

                      return filtered.map((segment) => (
                        <div 
                          key={segment.id} 
                          className={`group flex gap-3 p-3 rounded-xl transition border ${
                            transcriptionSearch && segment.text.toLowerCase().includes(transcriptionSearch.toLowerCase())
                              ? 'bg-blue-50 border-blue-200'
                              : 'hover:bg-gray-50 border-transparent hover:border-gray-200'
                          }`}
                        >
                          <div className="flex-shrink-0 pt-1 cursor-pointer" onClick={() => seekTo(segment.startTime)}>
                            <div className={`w-10 h-10 rounded-full ${speakerColors[segment.speaker] || speakerColors.default} flex items-center justify-center text-white text-xs font-bold shadow-sm`}>
                              {getInitials(segment.speaker)}
                            </div>
                            <div className="text-[10px] text-gray-400 text-center mt-1 font-mono">
                              {formatTimestamp(segment.startTime)}
                            </div>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-2">
                                {editingSpeakerName === segment.speaker ? (
                                    <div className="flex items-center gap-1">
                                        <input 
                                            type="text" 
                                            className="border border-blue-300 rounded px-2 py-0.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none w-32"
                                            value={newSpeakerName}
                                            onChange={(e) => setNewSpeakerName(e.target.value)}
                                            autoFocus
                                        />
                                        <button onClick={() => handleRenameSpeaker(segment.speaker)} className="p-1 hover:bg-blue-50 rounded text-blue-600 transition"><Check className="w-3.5 h-3.5"/></button>
                                        <button onClick={() => setEditingSpeakerName(null)} className="p-1 hover:bg-gray-100 rounded text-gray-400 transition"><X className="w-3.5 h-3.5"/></button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-1 group/speaker cursor-pointer" onClick={() => { setEditingSpeakerName(segment.speaker); setNewSpeakerName(segment.speaker); }}>
                                        <span className={`font-bold text-sm ${speakerColors[segment.speaker]?.replace('bg-', 'text-') || 'text-gray-600'}`} title="Cliquez pour renommer ce locuteur partout">
                                          {segment.speaker}
                                        </span>
                                        <Edit2 className="w-3 h-3 opacity-0 group-hover/speaker:opacity-100 text-gray-400 transition" />
                                    </div>
                                )}
                                <button 
                                  onClick={() => seekTo(segment.startTime)}
                                  className="opacity-0 group-hover:opacity-100 transition text-[10px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded flex items-center gap-1"
                                >
                                    <Play className="w-2 h-2 fill-current"/> Écouter
                                </button>
                              </div>
                              
                              {editingSegmentId !== segment.id && (
                                <button 
                                  onClick={() => { setEditingSegmentId(segment.id); setEditingText(segment.text); }}
                                  className="opacity-0 group-hover:opacity-100 p-1 hover:bg-gray-200 rounded text-gray-400 transition"
                                  title="Modifier la transcription"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {editingSegmentId === segment.id ? (
                                <div className="mt-1">
                                    <textarea 
                                        className="w-full p-2 border border-blue-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                                        rows={3}
                                        value={editingText}
                                        onChange={(e) => setEditingText(e.target.value)}
                                        autoFocus
                                    />
                                    <div className="flex justify-end gap-2 mt-2">
                                        <button 
                                            onClick={() => setEditingSegmentId(null)}
                                            className="px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-lg flex items-center gap-1 transition"
                                        >
                                            <X className="w-3 h-3" /> Annuler
                                        </button>
                                        <button 
                                            onClick={() => handleUpdateSegment(segment.id)}
                                            className="px-3 py-1 text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-lg flex items-center gap-1 shadow-sm transition"
                                        >
                                            <Check className="w-3 h-3" /> Enregistrer
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-gray-800 leading-relaxed">
                                  {highlightText(segment.text, transcriptionSearch)}
                                </p>
                            )}
                          </div>
                        </div>
                      ));
                    })()
                  )}
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="space-y-4 max-w-4xl mx-auto">
                  {(!meeting.chatHistory || meeting.chatHistory === '[]') ? (
                    <p className="text-center text-gray-400 py-10">Aucun message n'a été échangé dans le chat pendant cette réunion.</p>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {(() => {
                        try {
                          const parsedChat = typeof meeting.chatHistory === 'string' ? JSON.parse(meeting.chatHistory) : meeting.chatHistory;
                          return (parsedChat as any[]).map((msg, idx) => {
                            const isMe = msg.speaker === user?.name || msg.speaker === 'Moi';
                            return (
                              <div key={idx} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-sm ${speakerColors[msg.speaker] || speakerColors.default}`}>
                                  {getInitials(msg.speaker)}
                                </div>
                                <div className={`flex flex-col max-w-[80%] ${isMe ? 'items-end' : 'items-start'}`}>
                                  <span className="text-xs text-gray-500 mb-1">{msg.speaker} • {new Date(msg.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                  <div className={`p-3 text-sm shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm' : 'bg-gray-100 text-gray-800 rounded-2xl rounded-tl-sm'}`}>
                                    {msg.text}
                                  </div>
                                </div>
                              </div>
                            );
                          });
                        } catch (e) {
                          return <p className="text-center text-red-400 py-10">Erreur lors de la lecture du chat.</p>;
                        }
                      })()}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'notes' && (
                <div className="space-y-6 max-w-5xl mx-auto">
                  <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
                      <div>
                        <h2 className="text-xl font-semibold text-gray-900">Prendre une note</h2>
                        <p className="text-sm text-gray-500 mt-1">Votre note sera enregistrée directement pour cette réunion.</p>
                      </div>
                      <div className="text-sm text-gray-500">{meetingNotes.length} note{meetingNotes.length !== 1 ? 's' : ''} enregistrée{meetingNotes.length !== 1 ? 's' : ''}</div>
                    </div>

                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Tapez vos idées, décisions ou points d'action..."
                      className="w-full min-h-[140px] rounded-3xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    <div className="mt-4 flex flex-wrap gap-3 justify-end">
                      <button
                        onClick={() => setNoteDraft('')}
                        className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                      >Annuler</button>
                      <button
                        onClick={handleCreateNote}
                        disabled={isSavingNote || !noteDraft.trim()}
                        className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Enregistrer la note
                      </button>
                    </div>
                  </div>

                  {isLoadingNotes ? (
                    <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">Chargement des notes...</div>
                  ) : meetingNotes.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">Aucune note pour l'instant. Commencez à écrire pour les retrouver ici.</div>
                  ) : (
                    <div className="space-y-4">
                      {meetingNotes.map((note) => (
                        <div key={note.id} className="rounded-3xl border border-gray-200 bg-gray-50 p-5 shadow-sm">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{note.user.name}</p>
                              <p className="text-xs text-gray-500">Mis à jour le {new Date(note.updatedAt).toLocaleDateString('fr-FR')}</p>
                            </div>
                            {note.user.id === user?.id && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    setEditingNoteId(note.id);
                                    setEditingNoteContent(note.content);
                                  }}
                                  className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                                >
                                  <Edit2 className="w-3.5 h-3.5" /> Modifier
                                </button>
                                <button
                                  onClick={() => handleDeleteNote(note.id)}
                                  className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                                </button>
                              </div>
                            )}
                          </div>

                          {editingNoteId === note.id ? (
                            <div className="mt-4 space-y-3">
                              <textarea
                                value={editingNoteContent}
                                onChange={(e) => setEditingNoteContent(e.target.value)}
                                className="w-full min-h-[120px] rounded-3xl border border-gray-200 bg-white p-4 text-sm text-gray-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                              />
                              <div className="flex flex-wrap gap-3 justify-end">
                                <button
                                  onClick={() => setEditingNoteId(null)}
                                  className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                                >Annuler</button>
                                <button
                                  onClick={() => handleSaveNote(note.id)}
                                  disabled={isSavingNote || !editingNoteContent.trim()}
                                  className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Enregistrer
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-4 whitespace-pre-line text-gray-800 leading-7">{note.content}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'statics' && (
                <div>{meeting.recording?.diarization ? <MeetingStats meetingId={meeting.id} /> : <p className="text-center text-gray-400 py-10">Aucune donnée statistique.</p>}</div>
              )}

              {activeTab === 'assistant' && meeting.recording && (
                <div className="max-w-2xl mx-auto"><MeetingAssistant recordingId={meeting.recording.id} /></div>
              )}

            </div>
          </div>
        )}
      </main>
    </div>
  );
}