'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import Link from 'next/link';
import { Search, StickyNote, Edit3, Trash2, ArrowRight } from 'lucide-react';

interface Note {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  meeting: {
    id: string;
    title: string;
  };
}

export default function NotesPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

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
        note.content.toLowerCase().includes(normalizedSearch) ||
        note.meeting.title.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [notes, searchTerm]);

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
    if (!editingContent.trim()) return;
    setIsSaving(true);

    try {
      const res = await api.patch(`/notes/${noteId}`, { content: editingContent });
      setNotes((prev) => prev.map((note) => (note.id === noteId ? res.data : note)));
      setEditingNoteId(null);
      setEditingContent('');
    } catch (error) {
      console.error('Erreur mise à jour note', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    if (!window.confirm('Supprimer cette note ?')) return;
    try {
      await api.delete(`/notes/${noteId}`);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
    } catch (error) {
      console.error('Erreur suppression note', error);
    }
  };

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-3 rounded-full bg-blue-100 text-blue-700 px-4 py-2 text-sm font-semibold">
            <StickyNote className="w-4 h-4" /> Mes notes
          </div>
          <h1 className="mt-4 text-3xl font-bold text-gray-900">Notes de réunion</h1>
          <p className="text-gray-500 mt-1 max-w-2xl">
            Retrouvez ici toutes vos notes personnelles organisées par réunion. Modifiez, supprimez ou retrouvez rapidement une note prise en direct.
          </p>
        </div>

        <div className="w-full md:w-auto">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher une note ou une réunion..."
              className="w-full pl-11 pr-4 py-3 rounded-2xl border border-gray-200 bg-white text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6">
        {isLoading ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">Chargement des notes...</div>
        ) : Object.keys(groupedByMeeting).length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
            Aucune note pour le moment. Prenez une note depuis une réunion active ou ouverte.
          </div>
        ) : (
          Object.values(groupedByMeeting).map((group) => (
            <section key={group.meeting.id} className="rounded-3xl border border-gray-200 bg-white shadow-sm p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">{group.meeting.title}</h2>
                  <p className="text-sm text-gray-500">{group.notes.length} note{group.notes.length > 1 ? 's' : ''}</p>
                </div>
                <Link href={`/meeting/${group.meeting.id}`} className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition">
                  Revoir la réunion <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="space-y-4">
                {group.notes.map((note) => (
                  <div key={note.id} className="rounded-3xl border border-gray-100 bg-gray-50 p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm text-gray-500">Ajoutée le {new Date(note.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        <p className="text-xs text-gray-400">Dernière modification le {new Date(note.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleStartEdit(note)}
                          className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-semibold text-blue-600 border border-blue-100 hover:bg-blue-50 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>
                        <button
                          onClick={() => handleDelete(note.id)}
                          className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-semibold text-red-600 border border-red-100 hover:bg-red-50 transition"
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
                          className="w-full min-h-[120px] rounded-3xl border border-gray-200 bg-white p-4 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                        />
                        <div className="flex flex-wrap gap-3 justify-end">
                          <button
                            onClick={() => setEditingNoteId(null)}
                            className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                          >
                            Annuler
                          </button>
                          <button
                            onClick={() => handleSaveEdit(note.id)}
                            disabled={isSaving}
                            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Enregistrer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 text-gray-800 whitespace-pre-line leading-7">{note.content}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
