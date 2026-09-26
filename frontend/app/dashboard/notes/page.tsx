'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import Link from 'next/link';
import { Search, StickyNote, Edit3, Trash2, ArrowRight, Paperclip, File, FileImage, FileArchive, Download, X, FileText, PlusCircle, Loader2 } from 'lucide-react';
import CreateNoteModal from '@/components/CreateNoteModal';
import { useToast, ToastContainer } from '@/components/ui/Toast';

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
  meeting: {
    id: string;
    title: string;
  };
  files?: NoteFile[];
}

const getFileIcon = (mimeType: string) => {
  if (!mimeType) return <File className="w-4 h-4 text-slate-400" />;
  if (mimeType.startsWith('image/')) {
    return <FileImage className="w-4 h-4 text-blue-400" />;
  }
  if (mimeType === 'application/pdf') {
    return <FileText className="w-4 h-4 text-red-400" />;
  }
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('rar') || mimeType.includes('7z')) {
    return <FileArchive className="w-4 h-4 text-yellow-400" />;
  }
  return <File className="w-4 h-4 text-slate-400" />;
};

export default function NotesPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingNoteFiles, setEditingNoteFiles] = useState<File[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!user) return;

    const fetchNotes = async () => {
      setIsLoading(true);
      try {
        const res = await api.get('/notes');
        setNotes(res.data);
      } catch (error) {
        console.error('Erreur chargement des notes', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNotes();
  }, [user]);

  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      const normalizedSearch = searchTerm.trim().toLowerCase();
      if (!normalizedSearch) return true;
      return (
        (note.content?.toLowerCase() || '').includes(normalizedSearch) ||
        (note.meeting?.title?.toLowerCase() || '').includes(normalizedSearch)
      );
    });
  }, [notes, searchTerm]);

  const handleNoteCreated = (newNote: Note) => {
    setNotes((prev) => [newNote, ...prev]);
  };

  const groupedByMeeting = useMemo(() => {
    return filteredNotes.reduce((groups: Record<string, { meeting: Note['meeting']; notes: Note[] }>, note) => {
      if (!groups[note.meeting.id]) {
        groups[note.meeting.id] = { meeting: note.meeting, notes: [] };
      }
      groups[note.meeting.id].notes.push(note);
      return groups;
    }, {});
  }, [filteredNotes]);

  const handleStartEdit = (note: Note) => {
    setEditingNoteId(note.id);
    setEditingContent(note.content);
  };

  const handleSaveEdit = async (noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    const existingFiles = note?.files || [];
    if (!editingContent.trim() && existingFiles.length === 0 && editingNoteFiles.length === 0) return;
    setIsSaving(true);

    const formData = new FormData();
    formData.append('content', editingContent.trim());
    editingNoteFiles.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const res = await api.patch(`/notes/${noteId}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
      setEditingNoteId(null);
      setEditingContent('');
      setEditingNoteFiles([]);
      toast.success('Note mise à jour', 'Vos modifications ont été enregistrées.');
    } catch (error) {
      console.error('Erreur mise à jour note', error);
      toast.error('Erreur', 'Impossible de mettre à jour la note.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    if (!window.confirm('Supprimer cette note ?')) return;
    try {
      await api.delete(`/notes/${noteId}`);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
      toast.success('Note supprimée', 'La note a été supprimée avec succès.');
    } catch (error) {
      console.error('Erreur suppression note', error);
      toast.error('Erreur', 'Impossible de supprimer la note.');
    }
  };

  const handleDeleteNoteFile = async (noteId: string, fileId: string) => {
    if (!window.confirm('Supprimer ce fichier joint ?')) return;

    try {
      const res = await api.delete(`/notes/${noteId}/files/${fileId}`);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
      toast.success('Fichier supprimé', 'Le fichier joint a été supprimé.');
    } catch (error) {
      console.error('Erreur suppression fichier joint', error);
      toast.error('Erreur', 'Impossible de supprimer le fichier joint.');
    }
  };

  return (
    <div style={{ padding: '32px', background: 'var(--bg-page)', minHeight: '100vh' }}>
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-3 rounded-full px-4 py-2 text-sm font-semibold"
            style={{ background: 'rgba(59,130,246,0.15)', color: '#60a5fa' }}>
            <StickyNote className="w-4 h-4" /> Mes notes
          </div>
          <h1 className="mt-4 text-3xl font-bold" style={{ color: 'var(--text-main)' }}>Notes de réunion</h1>
          <p className="mt-1 max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
            Retrouvez ici toutes vos notes personnelles organisées par réunion. Modifiez, supprimez ou retrouvez rapidement une note prise en direct.
          </p>
        </div>

        <div className="w-full md:w-auto flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5" style={{ color: 'var(--text-secondary)' }} />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher une note ou une réunion..."
              style={{
                background: '#e1e6f0',
                border: '1px solid #1e3a5f',
                color: '#f1f5f9',
              }}
              className="w-full pl-11 pr-10 py-3 rounded-2xl text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-30 transition placeholder-slate-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 transition"
                style={{ color: '#94a3b8' }}
                type="button"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="w-full sm:w-auto px-5 py-3 bg-blue-600 text-white font-bold rounded-2xl shadow-sm hover:bg-blue-700 transition flex items-center justify-center gap-2 whitespace-nowrap"
            type="button"
          >
            <PlusCircle className="w-5 h-5" />
            Nouvelle note
          </button>
        </div>
      </div>

      <div className="grid gap-6">
        {isLoading ? (
          <div className="rounded-3xl p-10 text-center flex items-center justify-center gap-2"
            style={{ border: '1px dashed var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
            Chargement des notes...
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-3xl p-10 text-center"
            style={{ border: '1px dashed var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
            Aucune note pour le moment. Prenez une note depuis une réunion active ou ouverte, ou créez-en une directement.
          </div>
        ) : Object.keys(groupedByMeeting).length === 0 ? (
          <div className="rounded-3xl p-10 text-center"
            style={{ border: '1px dashed var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
            <Search className="w-8 h-8 mx-auto mb-2 opacity-60" style={{ color: 'var(--text-muted)' }} />
            Aucun résultat ne correspond à votre recherche.
            <button
              onClick={() => setSearchTerm('')}
              className="mt-3 block mx-auto text-sm text-blue-400 font-semibold hover:underline"
              type="button"
            >
              Réinitialiser la recherche
            </button>
          </div>
        ) : (
          Object.values(groupedByMeeting).map((group) => (
            <section key={group.meeting.id} className="rounded-3xl p-6"
              style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-semibold" style={{ color: 'var(--text-main)' }}>{group.meeting.title}</h2>
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{group.notes.length} note{group.notes.length > 1 ? 's' : ''}</p>
                </div>
                <Link href={`/meeting/${group.meeting.id}`}
                  className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition"
                  style={{ border: '1px solid rgba(59,130,246,0.3)', background: 'rgba(59,130,246,0.1)', color: '#60a5fa' }}>
                  Revoir la réunion <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="space-y-4">
                {group.notes.map((note) => (
                  <div key={note.id} className="rounded-3xl p-4"
                    style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card-deep)' }}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Ajoutée le {new Date(note.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        <p className="text-xs" style={{ color: 'var(--text-sub)' }}>Dernière modification le {new Date(note.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleStartEdit(note)}
                          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold transition"
                          style={{ background: 'rgba(59,130,246,0.1)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.3)' }}
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>
                        <button
                          onClick={() => handleDelete(note.id)}
                          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold transition"
                          style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Supprimer
                        </button>
                      </div>
                    </div>

                    {editingNoteId === note.id ? (
                      <div className="mt-4 space-y-3">
                        <textarea
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          style={{
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-main)',
                          }}
                          className="w-full min-h-[120px] rounded-3xl p-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-30"
                        />

                        {note.files && note.files.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: '#94a3b8' }}>Fichiers joints actuels ({note.files.length}) :</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {note.files.map((file) => (
                                <div key={file.id} className="flex items-center justify-between rounded-xl p-2.5"
                                  style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
                                  <span className="text-xs font-medium truncate max-w-[200px]" style={{ color: 'var(--text-main)' }}>{file.originalName}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteNoteFile(note.id, file.id)}
                                    className="p-1 rounded transition"
                                    style={{ color: '#f87171' }}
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
                              <div key={idx} className="inline-flex items-center gap-2 rounded-full text-xs font-semibold px-3 py-1.5"
                                style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)', color: '#60a5fa' }}>
                                <span className="truncate max-w-[180px]">{file.name}</span>
                                <span className="text-[10px]" style={{ color: '#94a3b8' }}>({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteFiles((prev) => prev.filter((_, i) => i !== idx))}
                                  className="transition"
                                  style={{ color: '#60a5fa' }}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
                          <div>
                            <label className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium cursor-pointer transition"
                              style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-muted)' }}>
                              <Paperclip className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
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
                              className="rounded-full px-4 py-2 text-sm font-medium transition"
                              style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-muted)' }}
                            >
                              Annuler
                            </button>
                            <button
                              onClick={() => handleSaveEdit(note.id)}
                              disabled={isSaving || (!editingContent.trim() && (note.files || []).length === 0 && editingNoteFiles.length === 0)}
                              className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Enregistrer
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="mt-4 whitespace-pre-line leading-7" style={{ color: 'var(--text-main)' }}>{note.content}</p>

                        {note.files && note.files.length > 0 && (
                          <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
                            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>Pièces jointes ({note.files.length})</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {note.files.map((file) => (
                                <div key={file.id} className="flex items-center justify-between rounded-xl p-3 transition duration-200"
                                  style={{ border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
                                  <div className="flex items-center gap-3 overflow-hidden">
                                    <div className="p-2 rounded-lg flex-shrink-0"
                                      style={{ background: 'rgba(59,130,246,0.15)', color: '#60a5fa' }}>
                                      {getFileIcon(file.mimeType)}
                                    </div>
                                    <div className="overflow-hidden">
                                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-main)' }} title={file.originalName}>
                                        {file.originalName}
                                      </p>
                                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                        {(file.size / 1024 / 1024).toFixed(2)} MB
                                      </p>
                                    </div>
                                  </div>
                                  <a
                                    href={`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/files/notes/${file.filename}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg transition"
                                    style={{ color: '#94a3b8' }}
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
            </section>
          ))
        )}
      </div>
      <CreateNoteModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} onSuccess={handleNoteCreated} />
      <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />
    </div>
  );
}
