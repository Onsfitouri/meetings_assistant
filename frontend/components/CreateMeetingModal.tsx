'use client';

import { useState, useRef, useEffect } from 'react';
import { X, Video, Upload, Link as LinkIcon, Loader2, ExternalLink, CalendarDays, RefreshCw } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast, ToastContainer } from '@/components/ui/Toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (meeting: any) => void;
}

export default function CreateMeetingModal({ isOpen, onClose, onSuccess }: Props) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'jitsi' | 'zoom' | 'zoom-calendar' | 'upload' | 'link'>('jitsi');
  const [zoomMeetingUrl, setZoomMeetingUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Form states
  const [title, setTitle] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  
  // Scheduling states
  const [isScheduled, setIsScheduled] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [duration, setDuration] = useState(60);
  const [description, setDescription] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (isOpen) {
      api.get('/users/team')
        .then(res => setParticipants(res.data.filter((p: any) => p.id !== user?.id)))
        .catch(err => console.error("Erreur chargement équipe", err));
    }
  }, [isOpen, user]);

  const toggleParticipant = (id: string) => {
    setSelectedParticipants(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  if (!isOpen) return null;

  const handleCreateJitsi = async () => {
    if (!title) {
      toast.warning('Titre requis', 'Veuillez saisir un titre avant de démarrer la réunion.');
      return;
    }
    if (isScheduled && !startTime) {
      toast.warning('Date requise', 'Veuillez sélectionner une date et une heure pour la réunion.');
      return;
    }

    setIsLoading(true);
    try {
      const payload: any = { 
        title, 
        platform: 'jitsi',
        participantIds: selectedParticipants,
        description
      };

      if (isScheduled && startTime) {
        payload.startTime = new Date(startTime).toISOString();
        payload.endTime = new Date(new Date(startTime).getTime() + duration * 60 * 1000).toISOString();
        payload.status = 'scheduled';
      } else {
        payload.status = 'in_progress';
      }

      const res = await api.post('/meetings', payload);
      onSuccess(res.data);
    } catch (e) {
      console.error(e);
      toast.error('Échec de création', 'Impossible de créer la réunion Jitsi. Vérifiez que le serveur est accessible.');
    } finally { setIsLoading(false); }
  };

  const handleCreateZoom = async () => {
    if (!title) {
      toast.warning('Titre requis', 'Veuillez saisir un titre avant de démarrer la réunion Zoom.');
      return;
    }
    if (isScheduled && !startTime) {
      toast.warning('Date requise', 'Veuillez sélectionner une date et une heure pour la réunion.');
      return;
    }

    setIsLoading(true);
    try {
      const payload: any = {
        title,
        description,
        participantIds: selectedParticipants,
        duration,
      };
      if (isScheduled && startTime) {
        payload.startTime = new Date(startTime).toISOString();
      }

      const res = await api.post('/integrations/zoom/create', payload);
      setZoomMeetingUrl(res.data.zoomData.join_url);
      onSuccess(res.data.meeting);
    } catch (e: any) {
      console.error(e);
      const msg = e?.response?.data?.message || "Vérifiez vos clés Zoom S2S dans le fichier .env du backend.";
      toast.error('Échec Zoom', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncZoomCalendar = async () => {
    setIsLoading(true);
    try {
      const res = await api.post('/integrations/zoom/sync');
      const { created, updated, totalFetched } = res.data;
      toast.success(
        'Synchronisation réussie',
        `${created} réunion(s) importée(s), ${updated} réunion(s) mise(s) à jour (${totalFetched} réunions trouvées).`
      );
      onSuccess(res.data);
    } catch (e: any) {
      console.error(e);
      const msg = e?.response?.data?.message || "Impossible de synchroniser le calendrier Zoom.";
      toast.error('Échec Sync', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinViaLink = async () => {
    if (!meetingLink) {
      toast.warning('Lien requis', 'Veuillez coller le lien de la réunion avant de continuer.');
      return;
    }
    try {
        const url = new URL(meetingLink);
        const roomName = url.pathname.substring(1);
        if (!roomName) throw new Error("Format d'URL invalide");
        setIsLoading(true);
        const res = await api.post('/meetings', { 
            title: `Réunion externe: ${roomName}`, 
            jitsiRoomName: roomName,
            platform: 'jitsi',
            status: 'in_progress'
        });
        onSuccess(res.data);
    } catch (e) {
        toast.error('Lien invalide', 'Le format du lien est invalide ou non supporté. Exemple : https://meet.local:8443/ma-salle');
    } finally { setIsLoading(false); }
  };

  const handleFileUpload = async () => {
    if (!title) {
      toast.warning('Titre requis', 'Veuillez saisir un titre pour identifier cet enregistrement.');
      return;
    }
    if (!file) {
      toast.warning('Fichier requis', 'Veuillez sélectionner un fichier audio ou vidéo à analyser.');
      return;
    }
    setIsLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title);
    selectedParticipants.forEach(id => formData.append('participantIds[]', id));
    try {
        const res = await api.post('/meetings/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        onSuccess(res.data);
    } catch (e) {
        console.error(e);
        toast.error('Échec de l\'import', 'Une erreur est survenue lors de l\'importation du fichier. Vérifiez le format (MP3, MP4, WAV) et réessayez.');
    } finally {
        setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-800">Nouvelle Réunion</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full">
            <X className="w-5 h-5"/>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b overflow-x-auto">
            <button onClick={() => setActiveTab('jitsi')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 whitespace-nowrap px-3 ${activeTab === 'jitsi' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>
                <Video className="w-4 h-4"/> Jitsi
            </button>
            <button onClick={() => { setActiveTab('zoom'); setZoomMeetingUrl(null); }} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 whitespace-nowrap px-3 ${activeTab === 'zoom' ? 'border-blue-500 text-blue-500' : 'border-transparent text-gray-500'}`}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12c0 6.627-5.373 12-12 12S0 18.627 0 12 5.373 0 12 0s12 5.373 12 12zm-6.465-4.5H6.75A2.25 2.25 0 0 0 4.5 9.75v5.25a2.25 2.25 0 0 0 2.25 2.25h10.785a2.25 2.25 0 0 0 2.25-2.25V9.75a2.25 2.25 0 0 0-2.25-2.25zm2.715 7.5l-3.75-2.25v-1.5l3.75-2.25v6z"/></svg>
                Zoom
            </button>
            <button onClick={() => { setActiveTab('zoom-calendar'); }} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 whitespace-nowrap px-3 ${activeTab === 'zoom-calendar' ? 'border-blue-500 text-blue-500' : 'border-transparent text-gray-500'}`}>
                <CalendarDays className="w-4 h-4"/> Calendrier Zoom
            </button>
            <button onClick={() => setActiveTab('upload')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 whitespace-nowrap px-3 ${activeTab === 'upload' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>
                <Upload className="w-4 h-4"/> Importer
            </button>
            <button onClick={() => setActiveTab('link')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 whitespace-nowrap px-3 ${activeTab === 'link' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>
                <LinkIcon className="w-4 h-4"/> Via Lien
            </button>
        </div>

        {/* Content */}
        <div className="p-6 min-h-[250px]">
            
            {/* TAB: Jitsi */}
            {activeTab === 'jitsi' && (
                <div className="space-y-4">
                    <p className="text-sm text-gray-500">Créez une réunion instantanée ou planifiez-la pour plus tard.</p>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Titre de la réunion</label>
                        <input 
                            type="text" 
                            value={title} 
                            onChange={(e) => setTitle(e.target.value)} 
                            placeholder="Ex: Revue de Sprint #14"
                            className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>

                    <div className="flex items-center gap-2 py-1">
                        <input 
                            type="checkbox" 
                            id="isScheduled" 
                            checked={isScheduled} 
                            onChange={(e) => setIsScheduled(e.target.checked)}
                            className="w-4 h-4 text-blue-600 rounded border-gray-300"
                        />
                        <label htmlFor="isScheduled" className="text-sm font-medium text-gray-700 cursor-pointer">Planifier pour une date future</label>
                    </div>

                    {isScheduled && (
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Date et heure de début</label>
                                <input 
                                    type="datetime-local" 
                                    value={startTime}
                                    onChange={(e) => setStartTime(e.target.value)}
                                    className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Durée</label>
                                <select 
                                    value={duration} 
                                    onChange={(e) => setDuration(Number(e.target.value))}
                                    className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
                                >
                                    <option value={15}>15 minutes</option>
                                    <option value={30}>30 minutes</option>
                                    <option value={45}>45 minutes</option>
                                    <option value={60}>1 heure</option>
                                    <option value={90}>1h 30m</option>
                                    <option value={120}>2 heures</option>
                                </select>
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Description (optionnelle)</label>
                        <textarea 
                            value={description} 
                            onChange={(e) => setDescription(e.target.value)} 
                            placeholder="Sujet de la réunion, ordre du jour, etc."
                            rows={3}
                            className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 outline-none text-sm resize-none"
                        />
                    </div>

                    {/* Participant Selection */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Inviter des participants</label>
                        <div className="max-h-36 overflow-y-auto border rounded-lg p-2 space-y-2 bg-gray-50">
                            {participants.length > 0 ? (
                                participants.map(p => (
                                    <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-white rounded border border-transparent hover:border-gray-200 cursor-pointer transition">
                                        <input 
                                            type="checkbox" 
                                            checked={selectedParticipants.includes(p.id)}
                                            onChange={() => toggleParticipant(p.id)}
                                            className="w-4 h-4 text-blue-600 rounded border-gray-300"
                                        />
                                        <div>
                                            <p className="text-sm font-medium text-gray-800">{p.name}</p>
                                            <p className="text-[11px] text-gray-500">{p.jobTitle || 'Membre'}</p>
                                        </div>
                                    </label>
                                ))
                            ) : (
                                <p className="text-xs text-gray-400 text-center py-4">Aucun autre membre dans votre équipe.</p>
                            )}
                        </div>
                    </div>
                    <button onClick={handleCreateJitsi} disabled={isLoading} className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2">
                        {isLoading ? <Loader2 className="animate-spin w-4 h-4"/> : isScheduled ? 'Planifier la réunion' : 'Démarrer la réunion'}
                    </button>
                </div>
            )}

            {/* TAB: Zoom */}
            {activeTab === 'zoom' && (
                <div className="space-y-4">
                    {zoomMeetingUrl ? (
                        <div className="text-center space-y-4 py-4">
                            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
                                <svg className="w-8 h-8 text-blue-500" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12c0 6.627-5.373 12-12 12S0 18.627 0 12 5.373 0 12 0s12 5.373 12 12zm-6.465-4.5H6.75A2.25 2.25 0 0 0 4.5 9.75v5.25a2.25 2.25 0 0 0 2.25 2.25h10.785a2.25 2.25 0 0 0 2.25-2.25V9.75a2.25 2.25 0 0 0-2.25-2.25zm2.715 7.5l-3.75-2.25v-1.5l3.75-2.25v6z"/></svg>
                            </div>
                            <p className="text-green-600 font-semibold text-lg">✅ Réunion Zoom créée !</p>
                            <p className="text-sm text-gray-500">Partagez ce lien avec vos participants :</p>
                            <div className="flex items-center gap-2 bg-gray-50 border rounded-lg p-3">
                                <input readOnly value={zoomMeetingUrl} className="flex-1 text-xs text-blue-600 bg-transparent outline-none truncate" />
                                <button
                                    onClick={() => { navigator.clipboard.writeText(zoomMeetingUrl); toast.success('Copié !', 'Lien Zoom copié dans le presse-papiers.'); }}
                                    className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700"
                                >Copier</button>
                            </div>
                            <a href={zoomMeetingUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full py-2.5 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600">
                                <ExternalLink className="w-4 h-4"/> Ouvrir dans Zoom
                            </a>
                        </div>
                    ) : (
                        <>
                            <p className="text-sm text-gray-500">Créez une réunion Zoom via votre compte connecté (S2S OAuth).</p>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Titre de la réunion</label>
                                <input
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Ex: Demo Client — Acme Corp"
                                    className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-400 outline-none"
                                />
                            </div>

                            <div className="flex items-center gap-2 py-1">
                                <input
                                    type="checkbox"
                                    id="zoomIsScheduled"
                                    checked={isScheduled}
                                    onChange={(e) => setIsScheduled(e.target.checked)}
                                    className="w-4 h-4 text-blue-500 rounded border-gray-300"
                                />
                                <label htmlFor="zoomIsScheduled" className="text-sm font-medium text-gray-700 cursor-pointer">Planifier pour une date future</label>
                            </div>

                            {isScheduled && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Date et heure</label>
                                        <input
                                            type="datetime-local"
                                            value={startTime}
                                            onChange={(e) => setStartTime(e.target.value)}
                                            className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-400 outline-none text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Durée</label>
                                        <select
                                            value={duration}
                                            onChange={(e) => setDuration(Number(e.target.value))}
                                            className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-400 outline-none text-sm bg-white"
                                        >
                                            <option value={15}>15 minutes</option>
                                            <option value={30}>30 minutes</option>
                                            <option value={45}>45 minutes</option>
                                            <option value={60}>1 heure</option>
                                            <option value={90}>1h 30m</option>
                                            <option value={120}>2 heures</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Description (optionnelle)</label>
                                <textarea
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Agenda, informations utiles..."
                                    rows={2}
                                    className="w-full border rounded-lg p-2.5 focus:ring-2 focus:ring-blue-400 outline-none text-sm resize-none"
                                />
                            </div>

                            {/* Participant Selection */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Inviter des participants</label>
                                <div className="max-h-36 overflow-y-auto border rounded-lg p-2 space-y-2 bg-gray-50">
                                    {participants.length > 0 ? (
                                        participants.map(p => (
                                            <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-white rounded border border-transparent hover:border-gray-200 cursor-pointer transition">
                                                <input 
                                                    type="checkbox" 
                                                    checked={selectedParticipants.includes(p.id)}
                                                    onChange={() => toggleParticipant(p.id)}
                                                    className="w-4 h-4 text-blue-500 rounded border-gray-300"
                                                />
                                                <div>
                                                    <p className="text-sm font-medium text-gray-800">{p.name}</p>
                                                    <p className="text-[11px] text-gray-500">{p.jobTitle || 'Membre'}</p>
                                                </div>
                                            </label>
                                        ))
                                    ) : (
                                        <p className="text-xs text-gray-400 text-center py-4">Aucun autre membre dans votre équipe.</p>
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={handleCreateZoom}
                                disabled={isLoading}
                                className="w-full py-2.5 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {isLoading ? <Loader2 className="animate-spin w-4 h-4"/> : isScheduled ? '📅 Planifier sur Zoom' : '🎥 Démarrer sur Zoom'}
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* TAB: Zoom Calendar */}
            {activeTab === 'zoom-calendar' && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
                    <p className="text-sm text-gray-500">Synchronisez votre calendrier Zoom pour importer vos réunions planifiées automatiquement.</p>
                    <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100 flex items-start gap-3">
                        <CalendarDays className="w-5 h-5 text-blue-500 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-blue-900">Synchronisation automatique</p>
                            <p className="text-xs text-blue-700">Cette action va chercher toutes les réunions planifiées associées à votre compte Zoom S2S et les ajouter à votre liste de réunions.</p>
                        </div>
                    </div>
                    <button
                        onClick={handleSyncZoomCalendar}
                        disabled={isLoading}
                        className="w-full py-2.5 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 disabled:opacity-50 flex items-center justify-center gap-2 transition"
                    >
                        {isLoading ? <Loader2 className="animate-spin w-4 h-4"/> : <RefreshCw className="w-4 h-4"/>}
                        {isLoading ? 'Synchronisation en cours...' : 'Synchroniser les réunions Zoom'}
                    </button>
                </div>
            )}

            {/* TAB: Upload */}
            {activeTab === 'upload' && (
                <div className="space-y-4">
                    <p className="text-sm text-gray-500">Importez un fichier audio ou vidéo depuis votre ordinateur pour l'analyser.</p>
                    <div className="border-2 border-dashed rounded-lg p-6 text-center hover:border-blue-400 transition cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                        <Upload className="w-8 h-8 mx-auto text-gray-400 mb-2"/>
                        <p className="text-sm text-gray-600">{file ? file.name : "Cliquez pour sélectionner un fichier (MP3, MP4, WAV)"}</p>
                        <input ref={fileInputRef} type="file" accept=".mp3,.mp4,.wav,.m4a" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Titre</label>
                        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full border rounded-lg p-2.5" placeholder="Ex: Enregistrement Client XYZ"/>
                    </div>
                    <button onClick={handleFileUpload} disabled={isLoading || !file} className="w-full py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2">
                        {isLoading ? <Loader2 className="animate-spin w-4 h-4"/> : 'Analyser le fichier'}
                    </button>
                </div>
            )}

            {/* TAB: Link */}
            {activeTab === 'link' && (
                <div className="space-y-4">
                    <p className="text-sm text-gray-500">Rejoignez une réunion existante via son lien URL (Jitsi pour l'instant).</p>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Lien de la réunion</label>
                        <input 
                            type="url" 
                            value={meetingLink} 
                            onChange={(e) => setMeetingLink(e.target.value)} 
                            placeholder="https://meet.local:8443/ma-reunion"
                            className="w-full border rounded-lg p-2.5"
                        />
                    </div>
                    <button onClick={handleJoinViaLink} disabled={isLoading} className="w-full py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2">
                        {isLoading ? <Loader2 className="animate-spin w-4 h-4"/> : 'Rejoindre la réunion'}
                    </button>
                </div>
            )}
        </div>
      </div>
    </div>
  );
}