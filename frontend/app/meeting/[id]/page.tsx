'use client';
import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import dynamic from 'next/dynamic';
import {
  Loader2, Calendar, Clock, Users, ArrowLeft, Download,
  FileText, Sparkles, CheckCircle, ListChecks, Lightbulb, Gavel, Play, MessageSquare, Search, X, Edit2, Check, RefreshCw, MessageCircle, StickyNote, Trash2,
  Upload, Video, ExternalLink, Paperclip, File, FileImage, FileArchive, Tag as TagIcon, Plus, Mail
} from 'lucide-react';
import MeetingStats from '@/components/MeetingStats';
import MeetingAssistant from '@/components/MeetingAssistant';
import LiveSubtitles from '@/components/LiveSubtitles';
import { useToast, ToastContainer } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

const JitsiMeeting = dynamic(() => import('@jitsi/react-sdk').then(mod => mod.JitsiMeeting), {
  ssr: false,
  loading: () => <div className="text-center p-10 bg-gray-900 rounded-lg text-white">Chargement de la salle...</div>
});

interface NoteFile {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  minioUrl?: string;
}

interface Note {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
  };
  files?: NoteFile[];
}

const getFileIcon = (mimeType: string) => {
  if (!mimeType) return <File className="w-4 h-4 text-gray-500" />;
  if (mimeType.startsWith('image/')) {
    return <FileImage className="w-4 h-4 text-blue-500" />;
  }
  if (mimeType === 'application/pdf') {
    return <FileText className="w-4 h-4 text-red-500" />;
  }
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('rar') || mimeType.includes('7z')) {
    return <FileArchive className="w-4 h-4 text-yellow-600" />;
  }
  return <File className="w-4 h-4 text-gray-500" />;
};

interface Meeting {
  id: string;
  title: string;
  status: string;
  jitsiRoomName: string;
  jitsiRoomUrl: string;
  createdAt: string;
  startTime?: string;
  description?: string;
  platform?: string;
  participants?: any[];
  organizer?: any;
  chatHistory?: string | any[];
  team?: {
    id: string;
    name: string;
    users?: { id: string, name: string, email: string }[];
  } | null;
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
      editedBy?: string;
    }[];
  } | null;
  tags?: {
    id: string;
    name: string;
    color: string;
  }[];
}

export default function MeetingPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'statics' | 'transcription' | 'chat' | 'synthese' | 'actions' | 'assistant' | 'notes'>('synthese');
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [transcriptionSearch, setTranscriptionSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const segmentsPerPage = 100;
  useEffect(() => {
    setCurrentPage(1);
  }, [transcriptionSearch, activeTab]);
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingSpeakerName, setEditingSpeakerName] = useState<string | null>(null);
  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [meetingNotes, setMeetingNotes] = useState<Note[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [createNoteFiles, setCreateNoteFiles] = useState<File[]>([]);
  const [editingNoteFiles, setEditingNoteFiles] = useState<File[]>([]);
  const [chatMessages, setChatMessages] = useState<any[]>([]); // Nouvel état pour le chat
  const chatMessagesRef = useRef<any[]>([]);
  const toast = useToast();

  // États pour la planification et l'upload
  const [isJitsiActive, setIsJitsiActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // État pour la récupération de transcription Teams
  const [isFetchingTranscript, setIsFetchingTranscript] = useState(false);

  // Tags
  const [allTags, setAllTags] = useState<{ id: string, name: string, color: string }[]>([]);
  const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDelete = Boolean(
    user?.role === 'admin' ||
    (user?.id && meeting?.organizer?.id === user.id) ||
    (user?.role === 'team_lead' && user?.team?.id && meeting?.team?.id === user.team.id)
  );

  const handleDeleteMeeting = async () => {
    if (!meeting) return;
    setIsDeleting(true);
    try {
      await api.delete(`/meetings/${meeting.id}`);
      setIsDeleteDialogOpen(false);
      toast.success('Réunion supprimée', 'La réunion et toutes ses données associées ont été supprimées.');
      setTimeout(() => {
        router.push('/dashboard');
      }, 1000);
    } catch (err: any) {
      console.error('Erreur suppression réunion:', err);
      toast.error('Erreur', err.response?.data?.message || 'Impossible de supprimer la réunion.');
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    api.get('/tags').then(res => setAllTags(res.data)).catch(console.error);
  }, []);

  const handleStartJitsi = async () => {
    if (!meeting) return;
    try {
      const res = await api.patch(`/meetings/${meeting.id}`, { status: 'in_progress' });
      setMeeting(res.data);
      setIsJitsiActive(true);
    } catch (e) {
      console.error("Erreur lancement Jitsi", e);
      toast.error("Erreur", "Impossible de démarrer la réunion Jitsi.");
    }
  };

  const handleUploadRecording = async () => {
    if (!meeting || !uploadFile) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', uploadFile);
    try {
      const res = await api.post(`/meetings/${meeting.id}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setMeeting(res.data);
      toast.success("Succès", "L'enregistrement a bien été importé. L'analyse IA a démarré.");
      setUploadFile(null);
    } catch (e) {
      console.error(e);
      toast.error("Échec de l'import", "Impossible d'importer l'enregistrement.");
    } finally {
      setIsUploading(false);
    }
  };

  // Récupère automatiquement la transcription Teams via Microsoft Graph
  const handleFetchTeamsTranscript = async () => {
    if (!meeting) return;
    setIsFetchingTranscript(true);
    try {
      const res = await api.post(`/meetings/${meeting.id}/fetch-teams-transcript`);
      if (res.data.success) {
        toast.success('Transcription récupérée !', res.data.message);
        // Rafraîchir la page de réunion pour afficher la transcription
        setTimeout(() => window.location.reload(), 2000);
      } else {
        toast.error('Impossible de récupérer la transcription', res.data.message);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Erreur', err.response?.data?.message || 'Une erreur est survenue.');
    } finally {
      setIsFetchingTranscript(false);
    }
  };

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

  const handleExport = async (type: 'pdf' | 'word') => {
    if (!meeting) return;
    setExportingType(type);
    try {
      const response = await api.get(`/export/${type}/${meeting.id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `meeting-${meeting.id}.${type === 'word' ? 'docx' : 'pdf'}`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Export réussi', `Fichier ${type.toUpperCase()} téléchargé.`);
    } catch (error) {
      console.error('Erreur export', error);
      toast.error('Erreur', `Impossible de générer le fichier ${type.toUpperCase()}.`);
    } finally {
      setExportingType(null);
      setIsExportMenuOpen(false);
    }
  };

  const handleSendToSlack = async () => {
    if (!meeting) return;
    setExportingType('slack');
    try {
      const channelId = window.prompt("Entrez l'ID du canal Slack (ex: C12345678) :");
      if (!channelId) {
        setExportingType(null);
        setIsExportMenuOpen(false);
        return;
      }

      const res = await api.post(`/export/slack/${meeting.id}`, { channelId });
      if (res.data.success) {
        toast.success('Envoyé sur Slack', 'Le compte rendu a été partagé sur Slack.');
      } else {
        toast.error('Erreur Slack', res.data.message || 'Impossible d\'envoyer.');
      }
    } catch (error: any) {
      console.error('Erreur Slack', error);
      toast.error('Erreur', error.response?.data?.message || 'Erreur lors de l\'envoi vers Slack.');
    } finally {
      setExportingType(null);
      setIsExportMenuOpen(false);
    }
  };

  const handleSendEmailViaGmail = () => {
    if (!meeting) return;

    // --- Construct AI report body ---
    let parsedSummary: any = null;
    try {
      parsedSummary = meeting.recording?.summary ? JSON.parse(meeting.recording.summary) : null;
    } catch (e) { /* ignore */ }

    let parsedSemantic: any = null;
    try {
      parsedSemantic = meeting.recording?.semanticAnalysis ? JSON.parse(meeting.recording.semanticAnalysis) : null;
    } catch (e) { /* ignore */ }

    const meetingDate = new Date(meeting.createdAt).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    // Subject
    const subject = `Compte rendu IA – ${meeting.title} (${meetingDate})`;

    // Body sections
    const lines: string[] = [];
    lines.push(`Bonjour,`);
    lines.push('');
    lines.push(`Voici le rapport généré par l'IA pour la réunion : "${meeting.title}" du ${meetingDate}.`);
    lines.push('');
    lines.push('═══════════════════════════════════════');
    lines.push('📋  RÉSUMÉ EXÉCUTIF');
    lines.push('═══════════════════════════════════════');
    if (parsedSummary?.summary) {
      lines.push(parsedSummary.summary);
    } else {
      lines.push('Aucun résumé disponible.');
    }
    lines.push('');

    lines.push('───────────────────────────────────────');
    lines.push('✨  POINTS CLÉS');
    lines.push('───────────────────────────────────────');
    if (parsedSummary?.key_points?.length > 0) {
      parsedSummary.key_points.forEach((point: string, idx: number) => {
        lines.push(`  ${idx + 1}. ${point}`);
      });
    } else {
      lines.push('Aucun point clé identifié.');
    }
    lines.push('');

    lines.push('───────────────────────────────────────');
    lines.push('⚖️  DÉCISIONS PRISES');
    lines.push('───────────────────────────────────────');
    if (parsedSummary?.decisions?.length > 0) {
      parsedSummary.decisions.forEach((decision: string, idx: number) => {
        lines.push(`  ✔ ${decision}`);
      });
    } else {
      lines.push('Aucune décision formelle détectée.');
    }
    lines.push('');

    lines.push('───────────────────────────────────────');
    lines.push('🔍  ANALYSE SÉMANTIQUE – MOTS-CLÉS');
    lines.push('───────────────────────────────────────');
    if (parsedSemantic?.keywords?.length > 0) {
      lines.push(parsedSemantic.keywords.join(' · '));
    } else {
      lines.push('Aucune donnée sémantique disponible.');
    }
    lines.push('');

    lines.push('───────────────────────────────────────');
    lines.push("🗂️  PLAN D'ACTIONS");
    lines.push('───────────────────────────────────────');
    if (parsedSummary?.action_items?.length > 0) {
      parsedSummary.action_items.forEach((item: any, idx: number) => {
        let actionLine = `  ${idx + 1}. ${item.task}`;
        if (item.assignee) actionLine += ` → ${item.assignee}`;
        if (item.deadline) actionLine += ` (avant le ${item.deadline})`;
        lines.push(actionLine);
      });
    } else {
      lines.push('Aucune action identifiée.');
    }
    lines.push('');
    lines.push('═══════════════════════════════════════');
    lines.push('');
    lines.push('Ce rapport a été généré automatiquement par votre assistant IA de réunion.');
    lines.push('Cordialement,');

    const body = lines.join('\n');

    // Recipients: participants with emails
    const participantEmails: string[] = (
      meeting.participants
        ?.map((p: any) => p.email)
        .filter((e: any): e is string => typeof e === 'string' && e.includes('@'))
    ) || [];

    // Also include team members if available
    const teamEmails: string[] = (
      meeting.team?.users
        ?.map((u) => u.email)
        .filter((e): e is string => typeof e === 'string' && e.includes('@') && !participantEmails.includes(e))
    ) || [];

    const allRecipients = [...participantEmails, ...teamEmails];

    // Build Gmail compose URL
    const gmailUrl = new URL('https://mail.google.com/mail/');
    gmailUrl.searchParams.set('view', 'cm');
    gmailUrl.searchParams.set('fs', '1');
    if (allRecipients.length > 0) {
      gmailUrl.searchParams.set('to', allRecipients.join(','));
    }
    gmailUrl.searchParams.set('su', subject);
    gmailUrl.searchParams.set('body', body);

    setIsExportMenuOpen(false);
    window.open(gmailUrl.toString(), '_blank', 'noopener,noreferrer');
    toast.success('Gmail ouvert', 'La fenêtre de composition Gmail a été ouverte avec le rapport IA.');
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

  const handleAddExistingTag = async (tagId: string) => {
    if (!meeting) return;
    const newTagIds = [...(meeting.tags || []).map(t => t.id), tagId];
    try {
      await api.patch(`/meetings/${meeting.id}`, { tagIds: newTagIds });
      const addedTag = allTags.find(t => t.id === tagId);
      if (addedTag) setMeeting({ ...meeting, tags: [...(meeting.tags || []), addedTag] });
      setIsTagMenuOpen(false);
    } catch (err) { console.error(err); }
  };

  const handleCreateAndAddTag = async () => {
    if (!meeting || !newTagName.trim()) return;
    try {
      const res = await api.post('/tags', { name: newTagName.trim() });
      const newTag = res.data;
      setAllTags([...allTags, newTag]);
      const newTagIds = [...(meeting.tags || []).map(t => t.id), newTag.id];
      await api.patch(`/meetings/${meeting.id}`, { tagIds: newTagIds });
      setMeeting({ ...meeting, tags: [...(meeting.tags || []), newTag] });
      setNewTagName('');
      setIsTagMenuOpen(false);
    } catch (err: any) {
      if (err.response?.status === 409) {
        toast.error('Erreur', 'Ce tag existe déjà');
      } else {
        console.error(err);
      }
    }
  };

  const handleRemoveTag = async (tagId: string) => {
    if (!meeting) return;
    const newTagIds = (meeting.tags || []).filter(t => t.id !== tagId).map(t => t.id);
    try {
      await api.patch(`/meetings/${meeting.id}`, { tagIds: newTagIds });
      setMeeting({ ...meeting, tags: (meeting.tags || []).filter(t => t.id !== tagId) });
    } catch (err) { console.error(err); }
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
    if (!noteDraft.trim() && createNoteFiles.length === 0) return;
    setIsSavingNote(true);

    const formData = new FormData();
    formData.append('content', noteDraft.trim());
    createNoteFiles.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const res = await api.post(`/notes/meeting/${id}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setMeetingNotes((prev) => [res.data, ...prev]);
      setNoteDraft('');
      setCreateNoteFiles([]);
      toast.success('Note ajoutée', 'Votre note a bien été enregistrée.');
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible d’enregistrer la note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleSaveNote = async (noteId: string) => {
    const note = meetingNotes.find((n) => n.id === noteId);
    const existingFiles = note?.files || [];
    if (!editingNoteContent.trim() && existingFiles.length === 0 && editingNoteFiles.length === 0) return;
    setIsSavingNote(true);

    const formData = new FormData();
    formData.append('content', editingNoteContent.trim());
    editingNoteFiles.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const res = await api.patch(`/notes/${noteId}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setMeetingNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
      setEditingNoteId(null);
      setEditingNoteContent('');
      setEditingNoteFiles([]);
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

  const handleDeleteNoteFile = async (noteId: string, fileId: string) => {
    if (!window.confirm('Supprimer ce fichier joint ?')) return;

    try {
      const res = await api.delete(`/notes/${noteId}/files/${fileId}`);
      setMeetingNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
      toast.success('Fichier supprimé', 'Le fichier joint a été supprimé.');
    } catch (err) {
      console.error(err);
      toast.error('Erreur', 'Impossible de supprimer le fichier.');
    }
  };

  // Ref pour tracker le statut sans déclencher de re-render du useEffect
  const meetingStatusRef = useRef<string | undefined>(undefined);
  const recordingStatusRef = useRef<string | undefined>(undefined);

  // Mettre à jour les refs quand meeting change
  useEffect(() => {
    meetingStatusRef.current = meeting?.status;
    recordingStatusRef.current = meeting?.recording?.status;
  }, [meeting?.status, meeting?.recording?.status]);

  // Fetch initial de la réunion (une seule fois au montage / changement d'id ou user)
  useEffect(() => {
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
  }, [id, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Polling conditionnel (toutes les 5s) — utilise les refs pour éviter la boucle infinie
  useEffect(() => {
    if (!user || !id) return;

    const interval = setInterval(() => {
      const shouldPoll =
        meetingStatusRef.current === 'in_progress' ||
        recordingStatusRef.current === 'transcribing';

      if (shouldPoll) {
        api.get(`/meetings/${id}`)
          .then(res => setMeeting(res.data))
          .catch(err => console.error('Polling error:', err));
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [id, user]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const hasRecording = !!meeting?.recording;
  const hasChatHistory = !!meeting?.chatHistory;
  useEffect(() => {
    if (meeting && !hasRecording && hasChatHistory) {
      setActiveTab('chat');
    }
  }, [hasRecording, hasChatHistory]); // eslint-disable-line react-hooks/exhaustive-deps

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

  if (isLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin w-8 h-8 text-blue-600" /></div>;
  if (!meeting) return <div className="p-10">Réunion introuvable</div>;

  const isActive = meeting.status === 'scheduled' || meeting.status === 'in_progress';

  let summaryData: any = null;
  try {
    summaryData = meeting.recording?.summary ? JSON.parse(meeting.recording.summary) : null;
  } catch (e) { console.error("Erreur parsing summary", e); }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-page)' }}>
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />

      <header style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-color)', position: 'sticky', top: 0, zIndex: 10 }}>
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="p-2 rounded-full" style={{ color: 'var(--text-muted)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-bold" style={{ color: 'var(--text-main)' }}>{meeting.title}</h1>
                  {meeting.tags?.map(tag => (
                    <span key={tag.id} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: tag.color + '20', color: tag.color }}>
                      <TagIcon className="w-3 h-3" />
                      {tag.name}
                      <button onClick={() => handleRemoveTag(tag.id)} className="ml-1 hover:text-red-500"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                  <div className="relative">
                    <button
                      onClick={() => setIsTagMenuOpen(!isTagMenuOpen)}
                      className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 transition"
                      title="Ajouter un tag"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {isTagMenuOpen && (
                      <div className="absolute top-full left-0 mt-2 w-56 rounded-xl shadow-lg p-2 z-50" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
                        <div className="text-xs font-medium mb-2 px-2 flex justify-between items-center" style={{ color: 'var(--text-muted)' }}>
                          Tags existants
                          <button onClick={() => setIsTagMenuOpen(false)}><X className="w-3 h-3 hover:text-red-500" /></button>
                        </div>
                        <div className="max-h-40 overflow-y-auto">
                          {allTags.filter(t => !meeting.tags?.find(mt => mt.id === t.id)).map(tag => (
                            <button
                              key={tag.id}
                              onClick={() => handleAddExistingTag(tag.id)}
                              className="w-full text-left px-2 py-1.5 text-sm rounded-lg flex items-center gap-2"
                              style={{ color: 'var(--text-main)' }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')}
                              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                            >
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color }} />
                              {tag.name}
                            </button>
                          ))}
                          {allTags.filter(t => !meeting.tags?.find(mt => mt.id === t.id)).length === 0 && (
                            <p className="text-xs px-2 italic" style={{ color: 'var(--text-muted)' }}>Aucun autre tag existant.</p>
                          )}
                        </div>
                        <div className="mt-1" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px' }} />
                        <div className="flex gap-2 px-1">
                          <input
                            type="text"
                            placeholder="Nouveau tag..."
                            className="flex-1 text-sm border rounded px-2 py-1 outline-none focus:border-blue-500"
                            value={newTagName}
                            onChange={(e) => setNewTagName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateAndAddTag()}
                          />
                          <button onClick={handleCreateAndAddTag} className="bg-blue-600 text-white rounded p-1 hover:bg-blue-700">
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-sm mt-2" style={{ color: 'var(--text-muted)' }}>
                  <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /> {new Date(meeting.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  {meeting.recording && (
                    <>
                      <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {formatDuration(meeting.recording.duration)}</span>
                      <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> {getParticipantCount(meeting.recording.speakers)} participants</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 relative">
              {meeting.recording?.summary && (
                <>
                  <button
                    onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
                    disabled={exportingType !== null}
                  >
                    {exportingType ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Exporter / Partager
                  </button>
                  {isExportMenuOpen && (
                    <div className="absolute top-full right-0 mt-2 w-56 rounded-xl shadow-lg p-2 z-50" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
                      <button onClick={() => handleExport('pdf')} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <FileText className="w-4 h-4 text-red-500" /> Télécharger PDF
                      </button>
                      <button onClick={() => handleExport('word')} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <FileText className="w-4 h-4 text-blue-500" /> Télécharger Word
                      </button>
                      <div className="my-1" style={{ borderTop: '1px solid var(--border-color)' }} />
                      <button onClick={handleSendEmailViaGmail} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <Mail className="w-4 h-4 text-red-500" /> Envoyer par email (Gmail)
                      </button>
                      <button onClick={handleSendToSlack} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <span className="text-[#4A154B] font-bold">#</span> Partager sur Slack
                      </button>
                      <button onClick={() => { setIsExportMenuOpen(false); toast.info('Prochainement', 'L\'intégration Notion sera bientôt disponible.'); }} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <span className="font-bold">N</span> Ajouter à Notion
                      </button>
                      <button onClick={() => { setIsExportMenuOpen(false); toast.info('Prochainement', 'L\'intégration Jira sera bientôt disponible.'); }} className="w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2" style={{ color: 'var(--text-main)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card-deep)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <span className="font-bold text-blue-600">J</span> Créer ticket Jira
                      </button>
                    </div>
                  )}
                </>
              )}

              {canDelete && (
                <button
                  onClick={() => setIsDeleteDialogOpen(true)}
                  className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30 transition shadow-sm"
                  title="Supprimer définitivement la réunion"
                  disabled={isDeleting}
                >
                  <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span className="hidden sm:inline">Supprimer</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6">

        {/* Landing Page pour réunion planifiée (status === 'scheduled') */}
        {meeting.status === 'scheduled' && !meeting.recording && (
          <div className="max-w-3xl mx-auto rounded-[32px] p-8 shadow-sm mb-8" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b pb-6 gap-4">
              <div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${meeting.platform === 'jitsi' ? 'bg-purple-100 text-purple-800'
                  : meeting.platform === 'zoom' ? 'bg-blue-100 text-blue-800'
                    : 'bg-indigo-100 text-indigo-800'
                  }`}>
                  <Video className="w-3.5 h-3.5" />
                  {meeting.platform === 'jitsi' ? 'Visioconférence Jitsi (Interne)'
                    : meeting.platform === 'zoom' ? 'Réunion Zoom'
                      : 'Microsoft Teams / Outlook'}
                </span>
                <h2 className="text-2xl font-bold mt-3" style={{ color: 'var(--text-main)' }}>{meeting.title}</h2>
                <p className="text-sm text-slate-500 mt-1">Organisée par <strong>{meeting.organizer?.name || 'Un membre de votre équipe'}</strong></p>
              </div>
              <div className="sm:text-right">
                <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                  Réunion planifiée
                </span>
              </div>
            </div>

            <div className="py-6 space-y-4">
              {meeting.description && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Description</h4>
                  <p className="mt-1 text-sm text-slate-700 whitespace-pre-line">{meeting.description}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 rounded-2xl p-4" style={{ background: 'var(--bg-card-deep)', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Date et heure</h4>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {new Date(meeting.startTime || meeting.createdAt).toLocaleString('fr-FR', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Participants</h4>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {meeting.participants?.length || 0} invité(s)
                  </p>
                </div>
              </div>

              {meeting.participants && meeting.participants.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Liste des invités</h4>
                  <div className="flex flex-wrap gap-2">
                    {meeting.participants.map((p: any) => (
                      <span key={p.id} className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1 rounded-full text-xs font-medium">
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t pt-6 flex flex-col sm:flex-row items-center justify-end gap-3">
              {meeting.platform === 'jitsi' ? (
                <button
                  onClick={handleStartJitsi}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-full shadow-sm transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Démarrer la réunion Jitsi
                </button>
              ) : meeting.platform === 'zoom' ? (
                <>
                  {meeting.jitsiRoomUrl && (
                    <a
                      href={meeting.jitsiRoomUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 text-white font-semibold px-6 py-3 rounded-full shadow-sm transition"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Rejoindre l&apos;appel Zoom
                    </a>
                  )}
                  <span className="text-xs text-slate-400">L&apos;enregistrement sera traité automatiquement après la réunion.</span>
                </>
              ) : (
                <>
                  {meeting.jitsiRoomUrl && (
                    <a
                      href={meeting.jitsiRoomUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-3 rounded-full shadow-sm transition"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Rejoindre sur Microsoft Teams
                    </a>
                  )}
                  <button
                    onClick={handleStartJitsi}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-6 py-3 rounded-full transition"
                  >
                    Démarrer un appel Jitsi interne (secours)
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Iframe Jitsi pour réunion en cours */}
        {((meeting.status === 'in_progress' || isJitsiActive) && meeting.platform === 'jitsi') && !meeting.recording && (
          <div className="mb-8 bg-gray-900 rounded-xl overflow-hidden shadow-lg h-[70vh] relative w-full">
            <JitsiMeeting
              domain={process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.local:8443"}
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
                    api.patch(`/meetings/${meeting.id}/chat`, { chatHistory: updated }).catch(err => console.error("Erreur save chat:", err));
                    return updated;
                  });
                });

                externalApi.addListener('outgoingMessage', (event: any) => {
                  console.log("J'ai envoyé un message :", event);
                  const newMsg = { speaker: user?.name || 'Moi', text: event.message, time: new Date() };
                  setChatMessages(prev => {
                    const updated = [...prev, newMsg];
                    chatMessagesRef.current = updated;
                    api.patch(`/meetings/${meeting.id}/chat`, { chatHistory: updated }).catch(err => console.error("Erreur save chat:", err));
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

        {/* ── Barre de contrôle Sous-Titres Live (sous la vidéo Jitsi, hors iframe) ── */}
        {/* L'affichage des sous-titres est géré via un portail React sur document.body  */}
        {/* → sans conflit avec les boutons Jitsi                                         */}
        {((meeting.status === 'in_progress' || isJitsiActive) && meeting.platform === 'jitsi') && !meeting.recording && (
          <div className="mb-8 mt-3 flex justify-center px-4">
            <LiveSubtitles speakerName={user?.name || 'Vous'} />
          </div>
        )}

        {/* Écran Zoom — Réunion en cours */}
        {(meeting.status === 'in_progress' && meeting.platform === 'zoom') && !meeting.recording && (
          <div className="mb-8 bg-white rounded-3xl p-8 shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 bg-blue-50 rounded-2xl">
                <svg className="w-8 h-8 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M24 12c0 6.627-5.373 12-12 12S0 18.627 0 12 5.373 0 12 0s12 5.373 12 12zm-6.465-4.5H6.75A2.25 2.25 0 0 0 4.5 9.75v5.25a2.25 2.25 0 0 0 2.25 2.25h10.785a2.25 2.25 0 0 0 2.25-2.25V9.75a2.25 2.25 0 0 0-2.25-2.25zm2.715 7.5l-3.75-2.25v-1.5l3.75-2.25v6z" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Réunion Zoom en cours</h2>
                <p className="text-sm text-slate-500 mt-0.5">Rejoignez l&apos;appel via l&apos;application Zoom</p>
              </div>
            </div>

            {meeting.jitsiRoomUrl && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <input
                    readOnly
                    value={meeting.jitsiRoomUrl}
                    className="flex-1 text-xs text-blue-600 bg-transparent outline-none truncate"
                  />
                  <button
                    onClick={() => { navigator.clipboard.writeText(meeting.jitsiRoomUrl); toast.success('Copié !', 'Lien Zoom copié dans le presse-papiers.'); }}
                    className="text-xs bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-lg font-medium transition"
                  >
                    Copier
                  </button>
                </div>
                <a
                  href={meeting.jitsiRoomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 text-white font-semibold px-6 py-3 rounded-2xl text-sm shadow-sm transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Rejoindre l&apos;appel Zoom maintenant
                </a>
                <p className="text-xs text-slate-400 text-center">
                  L&apos;enregistrement local sera automatiquement détecté par le Watcher à la fin de la réunion.
                </p>
                <div className="mt-4 pt-4 border-t border-slate-100 flex justify-center">
                  <LiveSubtitles speakerName={user?.name || 'Vous'} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Écran d'attente pour réunion Teams en cours */}
        {(meeting.status === 'in_progress' && meeting.platform === 'teams') && !meeting.recording && (
          <div className="mb-8 bg-white rounded-3xl p-8 shadow-sm border border-slate-200 max-w-3xl mx-auto">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 bg-indigo-50 rounded-2xl">
                <Video className="w-8 h-8 text-indigo-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Réunion Microsoft Teams</h2>
                <p className="text-sm text-slate-500 mt-0.5">Récupérez la transcription automatiquement via Microsoft Graph</p>
              </div>
            </div>

            {meeting.jitsiRoomUrl && (
              <a
                href={meeting.jitsiRoomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-6 w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-3 rounded-2xl text-sm shadow-sm transition"
              >
                <ExternalLink className="w-4 h-4" />
                Rejoindre l&apos;appel Teams maintenant
              </a>
            )}
            <div className="mt-4 pt-4 border-t border-slate-100 flex justify-center">
              <LiveSubtitles speakerName={user?.name || 'Vous'} />
            </div>
          </div>
        )}

        {/* Zone Teams : Récupération automatique OU upload manuel */}
        {!meeting.recording && (meeting.platform === 'teams' || (meeting.platform === 'jitsi' && (meeting.status === 'in_progress' || isJitsiActive))) && (
          <div className="max-w-3xl mx-auto mb-8 space-y-4">

            {/* Option 1 : Récupération automatique via Graph (Teams uniquement) */}
            {meeting.platform === 'teams' && (
              <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 rounded-[28px] p-6">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 bg-indigo-100 rounded-xl flex-shrink-0">
                    <Sparkles className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-slate-900 mb-1">Récupération automatique (recommandée)</h3>
                    <p className="text-sm text-slate-600 mb-4">
                      Si la transcription automatique est activée dans Teams, notre application peut la récupérer
                      directement via <strong>Microsoft Graph</strong> sans que vous ayez besoin d'exporter de fichier.
                      La réunion doit être terminée et enregistrée sur Teams.
                    </p>
                    <button
                      id="btn-fetch-teams-transcript"
                      onClick={handleFetchTeamsTranscript}
                      disabled={isFetchingTranscript}
                      className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold px-5 py-2.5 rounded-full text-sm shadow-sm transition"
                    >
                      {isFetchingTranscript
                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Récupération en cours...</>
                        : <><Download className="w-4 h-4" /> Récupérer la transcription Teams</>}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Option 2 : Upload manuel */}
            <div className="bg-white rounded-[28px] p-6 shadow-sm border border-slate-200">
              <div className="flex items-start gap-4">
                <div className="p-2.5 bg-slate-100 rounded-xl flex-shrink-0">
                  <Upload className="w-5 h-5 text-slate-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-slate-900 mb-1">
                    {meeting.platform === 'teams' ? 'Upload manuel (alternatif)' : 'Importer l\'enregistrement'}
                  </h3>
                  <p className="text-sm text-slate-500 mb-4">
                    {meeting.platform === 'teams'
                      ? "Si la transcription automatique n'est pas disponible, exportez l'enregistrement depuis Teams et importez-le ici."
                      : "Importez le fichier d'enregistrement pour obtenir la transcription et les résumés automatiques."}
                  </p>
                  <div
                    onClick={() => uploadInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-2xl p-5 text-center cursor-pointer transition bg-slate-50"
                  >
                    <Upload className="w-7 h-7 mx-auto text-slate-400 mb-1.5" />
                    <p className="text-sm text-slate-600 font-medium">
                      {uploadFile ? uploadFile.name : 'Cliquez pour sélectionner un fichier (MP3, MP4, WAV, M4A)'}
                    </p>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept=".mp3,.mp4,.wav,.m4a"
                      className="hidden"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    />
                  </div>
                  {uploadFile && (
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={handleUploadRecording}
                        disabled={isUploading}
                        className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold px-5 py-2.5 rounded-full transition disabled:opacity-50 text-sm shadow-sm"
                      >
                        {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        {isUploading ? 'Importation et analyse...' : "Lancer l'analyse IA"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {meeting.recording && streamUrl && (
          <div className="mb-6 bg-gray-900 rounded-xl overflow-hidden shadow-lg border border-gray-800">
            <div className="p-2 bg-gray-800 flex items-center gap-2 text-white text-xs">
              <Play className="w-4 h-4 text-blue-400" />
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
          <div className="rounded-xl shadow-sm overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>

            <div className="flex overflow-x-auto" style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-card-deep)' }}>
              <button onClick={() => setActiveTab('synthese')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'synthese' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'synthese' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'synthese' ? 'var(--bg-card)' : 'transparent' }}><Sparkles className="w-4 h-4" /> Synthèse</button>
              <button onClick={() => setActiveTab('actions')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'actions' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'actions' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'actions' ? 'var(--bg-card)' : 'transparent' }}><ListChecks className="w-4 h-4" /> Actions</button>
              <button onClick={() => setActiveTab('transcription')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'transcription' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'transcription' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'transcription' ? 'var(--bg-card)' : 'transparent' }}><FileText className="w-4 h-4" /> Transcription</button>
              <button onClick={() => setActiveTab('chat')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'chat' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'chat' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'chat' ? 'var(--bg-card)' : 'transparent' }}><MessageCircle className="w-4 h-4" /> Chat Écrit</button>
              <button onClick={() => setActiveTab('notes')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'notes' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'notes' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'notes' ? 'var(--bg-card)' : 'transparent' }}><StickyNote className="w-4 h-4" /> Notes</button>
              <button onClick={() => setActiveTab('statics')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'statics' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'statics' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'statics' ? 'var(--bg-card)' : 'transparent' }}><Users className="w-4 h-4" /> Statistiques</button>
              <button onClick={() => setActiveTab('assistant')} className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${activeTab === 'assistant' ? 'border-blue-600 text-blue-500' : 'border-transparent'}`} style={{ color: activeTab === 'assistant' ? '#3b82f6' : 'var(--text-muted)', background: activeTab === 'assistant' ? 'var(--bg-card)' : 'transparent' }}><MessageSquare className="w-4 h-4" /> Assistant IA</button>
            </div>

            <div className="p-6 min-h-[400px]">

              {activeTab === 'synthese' && !summaryData && (
                <p className="text-center text-gray-400 py-10">Aucune synthèse disponible pour cette réunion.</p>
              )}

              {activeTab === 'synthese' && summaryData && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-3 p-6 rounded-xl" style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-4">
                      <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: '#3b82f6' }}>
                        <Lightbulb className="w-5 h-5" /> Vue d'ensemble
                      </h3>
                      <button
                        onClick={handleRegenerate}
                        disabled={isRegenerating}
                        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition shadow-sm ${isRegenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                        style={{ background: 'var(--bg-card)', color: '#3b82f6', border: '1px solid rgba(59,130,246,0.3)' }}
                        title="Relancer l'analyse IA (Prend en compte vos corrections)"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                        {isRegenerating ? 'Analyse en cours...' : 'Régénérer la synthèse'}
                      </button>
                    </div>
                    <p className="leading-relaxed" style={{ color: 'var(--text-main)' }}>{summaryData.summary}</p>
                  </div>

                  <div className="bg-white p-6 rounded-xl border shadow-sm">
                    <h3 className="text-md font-bold text-gray-800 mb-3 flex items-center gap-2"><Sparkles className="w-4 h-4 text-yellow-500" /> Points Clés</h3>
                    <ul className="space-y-2">
                      {summaryData.key_points?.map((point: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-gray-600"><span className="text-blue-500 mt-1">•</span>{point}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-xl border shadow-sm">
                    <h3 className="text-md font-bold text-gray-800 mb-3 flex items-center gap-2"><Gavel className="w-4 h-4 text-indigo-500" /> Décisions Prises</h3>
                    {summaryData.decisions?.length > 0 ? (
                      <ul className="space-y-2">
                        {summaryData.decisions.map((decision: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-gray-600"><CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />{decision}</li>
                        ))}
                      </ul>
                    ) : (<p className="text-sm text-gray-400 italic">Aucune décision formelle détectée.</p>)}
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
                            <input type="checkbox" className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500" />
                            <span className="font-medium text-gray-800">{item.task}</span>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            {item.assignee && <span className="flex items-center gap-1 bg-white px-2 py-1 rounded border text-xs"><Users className="w-3 h-3" /> {item.assignee}</span>}
                            {item.deadline && <span className="flex items-center gap-1 text-xs"><Clock className="w-3 h-3" /> {item.deadline}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (<div className="text-center py-10 text-gray-400">Aucune action identifiée.</div>)}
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

                      const totalPages = Math.ceil(filtered.length / segmentsPerPage);
                      const paginatedSegments = filtered.slice((currentPage - 1) * segmentsPerPage, currentPage * segmentsPerPage);

                      const teamUsers = meeting.team?.users || [];
                      const uniqueSpeakers = Array.from(new Set(meeting.recording.segments.map(s => s.speaker)));

                      const mappedSegments = paginatedSegments.map((segment) => (
                        <div
                          key={segment.id}
                          className="group flex gap-3 p-3 rounded-xl transition"
                          style={{
                            border: transcriptionSearch && segment.text.toLowerCase().includes(transcriptionSearch.toLowerCase())
                              ? '1px solid rgba(59,130,246,0.35)'
                              : '1px solid transparent',
                            background: transcriptionSearch && segment.text.toLowerCase().includes(transcriptionSearch.toLowerCase())
                              ? 'rgba(59,130,246,0.08)'
                              : 'transparent',
                          }}
                          onMouseEnter={e => {
                            if (!(transcriptionSearch && segment.text.toLowerCase().includes(transcriptionSearch.toLowerCase()))) {
                              (e.currentTarget as HTMLDivElement).style.background = 'var(--bg-card-deep)';
                              (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-color)';
                            }
                          }}
                          onMouseLeave={e => {
                            if (!(transcriptionSearch && segment.text.toLowerCase().includes(transcriptionSearch.toLowerCase()))) {
                              (e.currentTarget as HTMLDivElement).style.background = 'transparent';
                              (e.currentTarget as HTMLDivElement).style.borderColor = 'transparent';
                            }
                          }}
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
                                      list="team-members"
                                      className="border border-blue-300 rounded px-2 py-0.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none w-32"
                                      value={newSpeakerName}
                                      onChange={(e) => setNewSpeakerName(e.target.value)}
                                      autoFocus
                                    />
                                    <button onClick={() => handleRenameSpeaker(segment.speaker)} className="p-1 hover:bg-blue-50 rounded text-blue-600 transition"><Check className="w-3.5 h-3.5" /></button>
                                    <button onClick={() => setEditingSpeakerName(null)} className="p-1 hover:bg-gray-100 rounded text-gray-400 transition"><X className="w-3.5 h-3.5" /></button>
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
                                  <Play className="w-2 h-2 fill-current" /> Écouter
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
                              <div>
                                <p className="text-sm text-gray-800 leading-relaxed">
                                  {highlightText(segment.text, transcriptionSearch)}
                                </p>
                                {segment.editedBy && (
                                  <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                                    <Edit2 className="w-3 h-3" /> (Modifié par {segment.editedBy})
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ));

                      return (
                        <>
                          <datalist id="team-members">
                            {teamUsers.map(u => (
                              <option key={u.id} value={u.name} />
                            ))}
                            {uniqueSpeakers.map(s => (
                              <option key={s} value={s} />
                            ))}
                          </datalist>

                          {mappedSegments}

                          {totalPages > 1 && (
                            <div className="flex items-center justify-between border-t pt-4 mt-6">
                              <button
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg disabled:opacity-50 hover:bg-gray-50 transition"
                              >
                                Précédent
                              </button>
                              <span className="text-sm text-gray-500 font-medium">
                                Page {currentPage} sur {totalPages}
                              </span>
                              <button
                                disabled={currentPage === totalPages}
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg disabled:opacity-50 hover:bg-gray-50 transition"
                              >
                                Suivant
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()
                  )}
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="space-y-4 max-w-4xl mx-auto">
                  {(() => {
                    let displayedChat: any[] = [];
                    try {
                      if (meeting.chatHistory && meeting.chatHistory !== '[]') {
                        displayedChat = typeof meeting.chatHistory === 'string' ? JSON.parse(meeting.chatHistory) : meeting.chatHistory;
                      }
                    } catch (e) { }

                    // Prioritize live chatMessages if they exist (during active meeting)
                    const finalChat = chatMessages.length > 0 ? chatMessages : displayedChat;

                    if (finalChat.length === 0) {
                      return <p className="text-center text-gray-400 py-10">Aucun message n'a été échangé dans le chat pendant cette réunion.</p>;
                    }

                    return (
                      <div className="flex flex-col gap-4">
                        {finalChat.map((msg, idx) => {
                          const isMe = msg.speaker === user?.name || msg.speaker === 'Moi';
                          return (
                            <div key={idx} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                              <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-sm ${speakerColors[msg.speaker] || speakerColors.default}`}>
                                {getInitials(msg.speaker)}
                              </div>
                              <div className={`flex flex-col max-w-[80%] ${isMe ? 'items-end' : 'items-start'}`}>
                                <span className="text-xs text-gray-500 mb-1">{msg.speaker} • {new Date(msg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                <div className={`p-3 text-sm shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm' : 'bg-gray-100 text-gray-800 rounded-2xl rounded-tl-sm'}`}>
                                  {msg.text}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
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

                    {createNoteFiles.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {createNoteFiles.map((file, idx) => (
                          <div key={idx} className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 shadow-sm">
                            <span className="truncate max-w-[180px]">{file.name}</span>
                            <span className="text-[10px] text-blue-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                            <button
                              type="button"
                              onClick={() => setCreateNoteFiles((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-blue-500 hover:text-blue-700 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <label className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer shadow-sm transition">
                          <Paperclip className="w-4 h-4 text-gray-500" />
                          <span>Joindre des fichiers</span>
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files) {
                                setCreateNoteFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                              }
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <button
                          onClick={() => { setNoteDraft(''); setCreateNoteFiles([]); }}
                          className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                        >Annuler</button>
                        <button
                          onClick={handleCreateNote}
                          disabled={isSavingNote || (!noteDraft.trim() && createNoteFiles.length === 0)}
                          className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Enregistrer la note
                        </button>
                      </div>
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

                              {note.files && note.files.length > 0 && (
                                <div className="space-y-2">
                                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Fichiers joints actuels ({note.files.length}) :</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {note.files.map((file) => (
                                      <div key={file.id} className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-2.5 shadow-xs">
                                        <span className="text-xs font-medium text-gray-700 truncate max-w-[200px]">{file.originalName}</span>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteNoteFile(note.id, file.id)}
                                          className="p-1 hover:bg-red-50 rounded text-red-500 hover:text-red-700 transition"
                                          title="Supprimer ce fichier"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {editingNoteFiles.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {editingNoteFiles.map((file, idx) => (
                                    <div key={idx} className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 shadow-sm">
                                      <span className="truncate max-w-[180px]">{file.name}</span>
                                      <span className="text-[10px] text-blue-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                                      <button
                                        type="button"
                                        onClick={() => setEditingNoteFiles((prev) => prev.filter((_, i) => i !== idx))}
                                        className="text-blue-500 hover:text-blue-700 transition"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
                                <div>
                                  <label className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer shadow-sm transition">
                                    <Paperclip className="w-4 h-4 text-gray-500" />
                                    <span>Ajouter des fichiers</span>
                                    <input
                                      type="file"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        if (e.target.files) {
                                          setEditingNoteFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                                        }
                                      }}
                                    />
                                  </label>
                                </div>

                                <div className="flex flex-wrap gap-3">
                                  <button
                                    onClick={() => { setEditingNoteId(null); setEditingNoteFiles([]); }}
                                    className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                                  >Annuler</button>
                                  <button
                                    onClick={() => handleSaveNote(note.id)}
                                    disabled={isSavingNote || (!editingNoteContent.trim() && (note.files || []).length === 0 && editingNoteFiles.length === 0)}
                                    className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    Enregistrer
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="mt-4 whitespace-pre-line text-gray-800 leading-7">{note.content}</p>

                              {note.files && note.files.length > 0 && (
                                <div className="mt-4 border-t border-gray-200 pt-3">
                                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Pièces jointes ({note.files.length})</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {note.files.map((file) => (
                                      <div key={file.id} className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-3 shadow-xs hover:border-blue-300 transition duration-200">
                                        <div className="flex items-center gap-3 overflow-hidden">
                                          <div className="p-2 bg-blue-50 rounded-lg text-blue-600 flex-shrink-0">
                                            {getFileIcon(file.mimeType)}
                                          </div>
                                          <div className="overflow-hidden">
                                            <p className="text-sm font-semibold text-gray-800 truncate" title={file.originalName}>
                                              {file.originalName}
                                            </p>
                                            <p className="text-xs text-gray-400">
                                              {(file.size / 1024 / 1024).toFixed(2)} MB
                                            </p>
                                          </div>
                                        </div>
                                        <a
                                          href={`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/files/notes/${file.filename}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-500 hover:text-blue-600 transition"
                                          title="Télécharger / Ouvrir"
                                        >
                                          <Download className="w-4 h-4" />
                                        </a>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </>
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

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title="Supprimer cette réunion ?"
        message={`Êtes-vous certain de vouloir supprimer la réunion "${meeting?.title}" ? Cette action supprimera définitivement l'enregistrement audio, la transcription, le résumé IA, les évaluations et toutes les notes associées. Cette opération est irréversible.`}
        confirmLabel={isDeleting ? 'Suppression...' : 'Supprimer définitivement'}
        cancelLabel="Annuler"
        danger={true}
        onConfirm={handleDeleteMeeting}
        onCancel={() => !isDeleting && setIsDeleteDialogOpen(false)}
      />
    </div>
  );
}