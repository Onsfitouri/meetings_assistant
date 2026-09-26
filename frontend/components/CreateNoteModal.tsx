'use client';

import { useState, useRef, useEffect } from 'react';
import { X, StickyNote, Paperclip, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast, ToastContainer } from '@/components/ui/Toast';

interface Meeting {
  id: string;
  title: string;
  createdAt: string;
  startTime?: string | number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newNote: any) => void;
}

export default function CreateNoteModal({ isOpen, onClose, onSuccess }: Props) {
  const { user } = useAuth();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState('');
  const [content, setContent] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMeetings, setIsLoadingMeetings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (isOpen && user) {
      const fetchMeetings = async () => {
        setIsLoadingMeetings(true);
        try {
          const res = await api.get('/meetings?limit=1000');
          // GET /meetings retourne { data: [], total } depuis la pagination AXE 3
          const list = Array.isArray(res.data) ? res.data : (res.data?.data ?? []);
          const sorted = list.sort((a: Meeting, b: Meeting) =>
            new Date(b.startTime || b.createdAt).getTime() - new Date(a.startTime || a.createdAt).getTime()
          );
          setMeetings(sorted);
          if (sorted.length > 0) {
            setSelectedMeetingId(sorted[0].id);
          }
        } catch (error) {
          console.error('Erreur lors de la récupération des réunions', error);
          toast.error('Erreur', 'Impossible de récupérer la liste des réunions.');
        } finally {
          setIsLoadingMeetings(false);
        }
      };
      fetchMeetings();
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeetingId) {
      toast.warning('Réunion requise', 'Veuillez sélectionner une réunion.');
      return;
    }
    if (!content.trim() && files.length === 0) {
      toast.warning('Contenu requis', 'Veuillez saisir du contenu ou ajouter au moins un fichier.');
      return;
    }

    setIsLoading(true);
    const formData = new FormData();
    formData.append('content', content.trim());
    files.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const res = await api.post(`/notes/meeting/${selectedMeetingId}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      toast.success('Succès', 'La note a été ajoutée avec succès.');
      onSuccess(res.data);
      // Réinitialiser le formulaire
      setContent('');
      setFiles([]);
      onClose();
    } catch (error) {
      console.error('Erreur lors de la création de la note', error);
      toast.error('Erreur', 'Une erreur est survenue lors de la création de la note.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
      <div className="bg-white rounded-3xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 border-b flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2 text-blue-600">
            <StickyNote className="w-5 h-5" />
            <h2 className="text-xl font-bold text-gray-800">Ajouter une note</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition">
            <X className="w-5 h-5"/>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Select Meeting */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Réunion associée</label>
            {isLoadingMeetings ? (
              <div className="flex items-center gap-2 text-sm text-gray-500 py-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                Chargement des réunions...
              </div>
            ) : meetings.length === 0 ? (
              <div className="text-sm text-red-500 py-2">
                Aucune réunion disponible. Vous devez d'abord créer une réunion.
              </div>
            ) : (
              <select
                value={selectedMeetingId}
                onChange={(e) => setSelectedMeetingId(e.target.value)}
                className="w-full border border-gray-200 rounded-xl p-3 focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none text-sm bg-white text-gray-800 transition"
              >
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({new Date(m.startTime || m.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Note Content */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Contenu de la note</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Saisissez votre note ici..."
              rows={4}
              className="w-full border border-gray-200 rounded-2xl p-4 focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none text-sm resize-none text-gray-800 transition"
            />
          </div>

          {/* Attached Files List */}
          {files.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Fichiers à joindre ({files.length}) :</p>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1 bg-gray-50 rounded-xl border border-gray-100">
                {files.map((file, idx) => (
                  <div key={idx} className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 shadow-sm">
                    <span className="truncate max-w-[180px]">{file.name}</span>
                    <span className="text-[10px] text-blue-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="text-blue-500 hover:text-blue-750 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Files Button & Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-gray-100">
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full border border-gray-250 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer shadow-sm transition"
              >
                <Paperclip className="w-4 h-4 text-gray-500" />
                <span>Joindre des fichiers</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-gray-250 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isLoading || meetings.length === 0 || (!content.trim() && files.length === 0)}
                className="rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                Enregistrer
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
