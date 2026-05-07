'use client';

import { useState, useEffect, useRef } from 'react';
import { 
  Send, Bot, User, Loader2, Sparkles, 
  History, Calendar, ExternalLink, MessageSquare,
  Search, Trash2, Info
} from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';

interface Source {
  recordingId: string;
  speaker: string;
  startTime: number;
  endTime: number;
}

interface Chat {
  id: string;
  question: string;
  answer: string | null;
  status: 'pending' | 'completed' | 'failed';
  sources: Source[] | null;
  createdAt: string;
}

export default function AssistantPage() {
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingHistory, setIsFetchingHistory] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load history
  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await api.get('/assistant/history');
        // On inverse pour avoir l'ordre chronologique (plus vieux en haut)
        setChats(res.data.reverse());
      } catch (err) {
        console.error("Failed to fetch history", err);
      } finally {
        setIsFetchingHistory(false);
      }
    };
    if (user) fetchHistory();
  }, [user]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chats]);

  // Polling for pending chats
  useEffect(() => {
    const pendingChats = chats.filter(c => c.status === 'pending');
    if (pendingChats.length === 0) return;

    const interval = setInterval(async () => {
      try {
        const results = await Promise.all(
          pendingChats.map(c => api.get(`/assistant/${c.id}`))
        );
        
        setChats(prev => prev.map(chat => {
          const updated = results.find(r => r.data.id === chat.id);
          return updated ? updated.data : chat;
        }));
      } catch (err) {
        console.error("Polling error", err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [chats]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const question = input.trim();
    setInput('');
    setIsLoading(true);

    try {
      const res = await api.post('/assistant/ask', { question });
      setChats(prev => [...prev, res.data]);
    } catch (err) {
      console.error("Failed to ask", err);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] max-w-5xl mx-auto">
      
      {/* Header */}
      <div className="flex items-center justify-between mb-6 px-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-600" />
            Assistant Intelligent
          </h1>
          <p className="text-sm text-gray-500">Posez des questions sur vos réunions passées</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-blue-50 text-blue-600 px-3 py-1 rounded-full font-medium border border-blue-100">
            Propulsé par RAG + Llama 3
          </span>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 overflow-hidden flex flex-col bg-white rounded-2xl shadow-sm border border-gray-100 mb-4">
        
        {/* Messages List */}
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-6 space-y-8"
        >
          {isFetchingHistory ? (
            <div className="flex flex-col items-center justify-center h-full space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm text-gray-400">Chargement de votre historique...</p>
            </div>
          ) : chats.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto space-y-4">
              <div className="p-4 bg-blue-50 rounded-full">
                <Bot className="w-12 h-12 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-800">Commencez une conversation</h3>
                <p className="text-sm text-gray-500 mt-2">
                  Essayez de demander : "Quelles ont été les décisions prises lors de la réunion avec le Client Alpha ?"
                </p>
              </div>
            </div>
          ) : (
            chats.map((chat) => (
              <div key={chat.id} className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                
                {/* User Message */}
                <div className="flex justify-end">
                  <div className="flex gap-3 max-w-[80%] items-start">
                    <div className="bg-blue-600 text-white p-4 rounded-2xl rounded-tr-none shadow-md">
                      <p className="text-sm leading-relaxed">{chat.question}</p>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-1">
                      <User className="w-5 h-5 text-gray-600" />
                    </div>
                  </div>
                </div>

                {/* AI Response */}
                <div className="flex justify-start">
                  <div className="flex gap-3 max-w-[90%] items-start">
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-1 border border-blue-200 shadow-sm">
                      <Bot className="w-5 h-5 text-blue-600" />
                    </div>
                    <div className="bg-gray-50 border border-gray-100 p-5 rounded-2xl rounded-tl-none space-y-4 shadow-sm w-full">
                      
                      {chat.status === 'pending' ? (
                        <div className="flex items-center gap-3 text-gray-500 py-2">
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                          <span className="text-sm font-medium animate-pulse">L'IA analyse vos réunions...</span>
                        </div>
                      ) : chat.status === 'failed' ? (
                        <p className="text-sm text-red-500 italic">Désolé, une erreur est survenue lors de la génération de la réponse.</p>
                      ) : (
                        <>
                          <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{chat.answer}</p>
                          
                          {/* Sources Section */}
                          {chat.sources && chat.sources.length > 0 && (
                            <div className="pt-4 border-t border-gray-200 mt-4">
                              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Info className="w-3 h-3" /> Sources consultées
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {chat.sources.slice(0, 4).map((source, idx) => (
                                  <Link 
                                    key={idx}
                                    href={`/meeting/${source.recordingId}`}
                                    className="flex items-center gap-3 p-2 bg-white rounded-lg border border-gray-100 hover:border-blue-300 hover:shadow-sm transition group"
                                  >
                                    <div className="p-1.5 bg-gray-50 rounded group-hover:bg-blue-50">
                                      <Calendar className="w-3 h-3 text-gray-400 group-hover:text-blue-600" />
                                    </div>
                                    <div className="flex-1 overflow-hidden">
                                      <p className="text-[11px] font-bold text-gray-700 truncate">{source.speaker}</p>
                                      <p className="text-[10px] text-gray-400">À {formatTime(source.startTime)}</p>
                                    </div>
                                    <ExternalLink className="w-3 h-3 text-gray-300 group-hover:text-blue-400" />
                                  </Link>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Input Form */}
        <div className="p-4 border-t border-gray-100 bg-gray-50/50">
          <form onSubmit={handleSend} className="relative flex items-center">
            <input 
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez votre question ici..."
              disabled={isLoading}
              className="w-full bg-white border border-gray-200 rounded-xl py-4 pl-6 pr-24 shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all disabled:opacity-50"
            />
            <div className="absolute right-2 flex items-center gap-2">
               <button 
                type="submit"
                disabled={!input.trim() || isLoading}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white p-2.5 rounded-lg shadow-md transition-all flex items-center justify-center"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
          </form>
          <div className="mt-2 flex items-center justify-center gap-4">
             <p className="text-[10px] text-gray-400 text-center">
              L'IA utilise les données de vos réunions pour générer des réponses. Vérifiez les informations importantes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
