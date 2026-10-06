'use client';

import { useState, useEffect, useRef } from 'react';
import { 
  Send, Bot, User, Loader2, Sparkles, 
  Calendar, ExternalLink, Info, ArrowDown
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
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  // Load history
  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await api.get('/assistant/history');
        const list = Array.isArray(res.data) ? res.data.reverse() : [];
        setChats(list);
      } catch (err) {
        console.error("Failed to fetch history", err);
      } finally {
        setIsFetchingHistory(false);
      }
    };
    if (user) fetchHistory();
  }, [user]);

  // Initial scroll to bottom once history is loaded
  useEffect(() => {
    if (!isFetchingHistory && !hasLoadedInitial && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setHasLoadedInitial(true);
      shouldAutoScrollRef.current = true;
    }
  }, [isFetchingHistory, hasLoadedInitial]);

  // Handle user scroll detection
  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
    shouldAutoScrollRef.current = isNearBottom;
    setShowScrollBottom(!isNearBottom);
  };

  const scrollToBottom = (smooth = true) => {
    if (scrollRef.current) {
      if (smooth) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth'
        });
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
      shouldAutoScrollRef.current = true;
      setShowScrollBottom(false);
    }
  };

  // Scroll to bottom when chats change only if user was already at bottom
  useEffect(() => {
    if (!hasLoadedInitial) return;
    if (shouldAutoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [chats, hasLoadedInitial]);

  // Polling for pending chats — stable dependency to avoid re-creating interval
  const pendingChatIds = chats
    .filter(c => c.status === 'pending')
    .map(c => c.id)
    .join(',');

  useEffect(() => {
    if (!pendingChatIds) return;

    const ids = pendingChatIds.split(',');

    const interval = setInterval(async () => {
      try {
        const results = await Promise.all(
          ids.map(chatId => api.get(`/assistant/${chatId}`))
        );
        
        setChats(prev => {
          let hasDiff = false;
          const next = prev.map(chat => {
            const updated = results.find(r => r.data.id === chat.id);
            if (updated && (chat.status !== updated.data.status || chat.answer !== updated.data.answer)) {
              hasDiff = true;
              return updated.data;
            }
            return chat;
          });
          return hasDiff ? next : prev;
        });
      } catch (err) {
        console.error("Polling error", err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [pendingChatIds]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const question = input.trim();
    setInput('');
    setIsLoading(true);
    shouldAutoScrollRef.current = true;
    setShowScrollBottom(false);

    try {
      const res = await api.post('/assistant/ask', { question });
      setChats(prev => [...prev, res.data]);
      setTimeout(() => scrollToBottom(true), 50);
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
    <div className="flex flex-col h-[calc(100vh-24px)] w-full max-w-7xl mx-auto p-4 sm:p-6" style={{ minHeight: 0 }}>
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 px-2 shrink-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2.5" style={{ color: 'var(--text-main)' }}>
            <Sparkles className="w-6 h-6 sm:w-7 sm:h-7 text-blue-500" />
            Assistant Intelligent
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Posez des questions sur vos réunions passées, décisions et plans d'action
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span 
            className="text-xs px-3.5 py-1.5 rounded-full font-semibold flex items-center gap-2 shadow-sm transition"
            style={{ 
              background: 'rgba(59,130,246,0.12)', 
              color: '#60a5fa', 
              border: '1px solid rgba(59,130,246,0.25)' 
            }}
          >
            <Bot className="w-3.5 h-3.5 text-blue-400" />
            Propulsé par RAG + Mistral AI
          </span>
        </div>
      </div>

      {/* Main Chat Area */}
      <div 
        className="flex-1 min-h-0 flex flex-col rounded-3xl relative overflow-hidden shadow-xl" 
        style={{ 
          background: 'var(--bg-card)', 
          border: '1px solid var(--border-color)',
        }}
      >
        
        {/* Messages List */}
        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6"
        >
          {isFetchingHistory ? (
            <div className="flex flex-col items-center justify-center h-full space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Chargement de votre historique...</p>
            </div>
          ) : chats.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto space-y-4">
              <div className="p-4 bg-blue-500/10 rounded-full border border-blue-500/20">
                <Bot className="w-12 h-12 text-blue-400" />
              </div>
              <div>
                <h3 className="text-lg font-bold" style={{ color: 'var(--text-main)' }}>Commencez une conversation</h3>
                <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
                  Essayez de demander : "Quelles ont été les décisions prises lors de la dernière réunion ?"
                </p>
              </div>
            </div>
          ) : (
            chats.map((chat) => (
              <div key={chat.id} className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                
                {/* User Message */}
                <div className="flex justify-end">
                  <div className="flex gap-3 max-w-[85%] sm:max-w-[75%] items-start">
                    <div className="bg-blue-600 text-white p-4 sm:p-5 rounded-3xl rounded-tr-none shadow-md">
                      <p className="text-sm sm:text-base leading-relaxed">{chat.question}</p>
                    </div>
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-1" style={{ background: '#334155' }}>
                      <User className="w-4 h-4 text-slate-300" />
                    </div>
                  </div>
                </div>

                {/* AI Response */}
                <div className="flex justify-start">
                  <div className="flex gap-3.5 max-w-[95%] sm:max-w-[90%] items-start">
                    <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0 mt-1 border border-blue-500/30 shadow-sm">
                      <Bot className="w-4 h-4 text-blue-400" />
                    </div>
                    <div 
                      className="p-5 sm:p-6 rounded-3xl rounded-tl-none space-y-4 w-full" 
                      style={{ 
                        background: 'var(--bg-card-deep)', 
                        border: '1px solid var(--border-color)', 
                        boxShadow: '0 2px 12px rgba(0,0,0,0.1)' 
                      }}
                    >
                      
                      {chat.status === 'pending' ? (
                        <div className="flex items-center gap-3 py-2" style={{ color: 'var(--text-secondary)' }}>
                          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                          <span className="text-sm font-medium animate-pulse">L'IA analyse vos réunions avec le contexte RAG...</span>
                        </div>
                      ) : chat.status === 'failed' ? (
                        <p className="text-sm text-red-400 italic">Désolé, une erreur est survenue lors de la génération de la réponse.</p>
                      ) : (
                        <>
                          <div className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-main)' }}>
                            {chat.answer}
                          </div>
                          
                          {/* Sources Section */}
                          {chat.sources && chat.sources.length > 0 && (
                            <div className="pt-4 mt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
                              <p className="text-[11px] font-bold uppercase tracking-wider mb-3 flex items-center gap-2" style={{ color: 'var(--text-sub)' }}>
                                <Info className="w-3.5 h-3.5 text-blue-400" /> Sources consultées
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {chat.sources.slice(0, 6).map((source, idx) => (
                                  <Link 
                                    key={idx}
                                    href={`/meeting/${source.recordingId}`}
                                    className="flex items-center gap-3 p-2.5 rounded-xl transition group hover:shadow-md hover:border-blue-500/40"
                                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}
                                  >
                                    <div className="p-2 rounded-lg" style={{ background: 'var(--bg-input)' }}>
                                      <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--text-sub)' }} />
                                    </div>
                                    <div className="flex-1 overflow-hidden">
                                      <p className="text-[11px] font-bold truncate group-hover:text-blue-400 transition-colors" style={{ color: 'var(--text-main)' }}>
                                        {source.speaker}
                                      </p>
                                      <p className="text-[10px]" style={{ color: 'var(--text-sub)' }}>À {formatTime(source.startTime)}</p>
                                    </div>
                                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 transition-colors" />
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

        {/* Floating Scroll to Bottom Button */}
        {showScrollBottom && (
          <button
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-24 right-6 z-10 flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold shadow-xl transition-all hover:scale-105 active:scale-95"
            style={{
              background: 'var(--bg-card-deep)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)',
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
            }}
          >
            <ArrowDown className="w-3.5 h-3.5 text-blue-400 animate-bounce" />
            Revenir en bas
          </button>
        )}

        {/* Input Form */}
        <div className="p-4 sm:p-5 shrink-0" style={{ borderTop: '1px solid var(--border-color)', background: 'var(--bg-card-deep)' }}>
          <form onSubmit={handleSend} className="relative flex items-center">
            <input 
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez votre question ici..."
              disabled={isLoading}
              className="w-full rounded-2xl py-4 pl-6 pr-24 outline-none transition-all disabled:opacity-50 focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-main)', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
            />
            <div className="absolute right-2.5 flex items-center gap-2">
               <button 
                type="submit"
                disabled={!input.trim() || isLoading}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white p-3 rounded-xl shadow-md transition-all flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                title="Envoyer la question"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
          </form>
          <div className="mt-2.5 flex items-center justify-center gap-4">
             <p className="text-[11px] text-center" style={{ color: 'var(--text-sub)' }}>
              L'IA utilise les données de vos réunions pour générer des réponses. Vérifiez les informations importantes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

