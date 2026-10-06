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

interface MeetingAssistantProps {
  recordingId: string;
}

export default function MeetingAssistant({ recordingId }: MeetingAssistantProps) {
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
        const res = await api.get(`/assistant/history?recordingId=${recordingId}`);
        // History comes in DESC order, we want to display in ASC order
        setChats(res.data.reverse());
      } catch (err) {
        console.error("Failed to fetch history", err);
      } finally {
        setIsFetchingHistory(false);
      }
    };
    if (user && recordingId) fetchHistory();
  }, [user, recordingId]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chats]);

  // Polling for pending chats — using a stable dependency to avoid infinite loop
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
          return hasDiff ? next : prev; // Retourner la même ref si rien n'a changé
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

    try {
      const res = await api.post('/assistant/ask', { 
        question, 
        recordingId // Pass the specific recordingId
      });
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
    <div className="flex flex-col h-[500px] border border-gray-100 rounded-xl bg-white shadow-sm overflow-hidden">
      
      {/* Header */}
      <div className="p-4 border-b border-gray-50 bg-blue-50/30 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-blue-600" />
          <span className="font-bold text-gray-800 text-sm">Assistant de Réunion</span>
        </div>
        <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">MODE CIBLÉ</span>
      </div>

      {/* Messages List */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6"
      >
        {isFetchingHistory ? (
          <div className="flex flex-col items-center justify-center h-full space-y-3 opacity-50">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            <p className="text-[10px] text-gray-500">Chargement de la discussion...</p>
          </div>
        ) : chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-3 opacity-50">
            <MessageSquare className="w-8 h-8 text-gray-300" />
            <p className="text-xs text-gray-500 max-w-[200px]">
              Posez une question sur cette réunion spécifique.
            </p>
          </div>
        ) : (
          chats.map((chat) => (
            <div key={chat.id} className="space-y-3">
              
              {/* User Message */}
              <div className="flex justify-end">
                <div className="bg-blue-600 text-white p-3 rounded-xl rounded-tr-none text-xs max-w-[85%] shadow-sm">
                  {chat.question}
                </div>
              </div>

              {/* AI Response */}
              <div className="flex justify-start">
                <div className="flex gap-2 max-w-[95%] items-start">
                  <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5 border border-blue-200">
                    <Bot className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="bg-gray-50 border border-gray-100 p-3 rounded-xl rounded-tl-none space-y-3 shadow-sm w-full">
                    
                    {chat.status === 'pending' ? (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                        <span className="text-[10px] font-medium">Analyse...</span>
                      </div>
                    ) : chat.status === 'failed' ? (
                      <p className="text-[10px] text-red-500 italic">Erreur.</p>
                    ) : (
                      <>
                        <p className="text-xs text-gray-800 leading-relaxed whitespace-pre-wrap">{chat.answer}</p>
                        
                        {/* Sources Section */}
                        {chat.sources && chat.sources.length > 0 && (
                          <div className="pt-2 border-t border-gray-200 mt-2">
                             <div className="flex flex-wrap gap-1">
                              {chat.sources.slice(0, 3).map((source, idx) => (
                                <div key={idx} className="text-[9px] bg-white border border-gray-100 px-2 py-0.5 rounded text-gray-500">
                                  {source.speaker} à {formatTime(source.startTime)}
                                </div>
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
      <div className="p-3 border-t border-gray-100 bg-gray-50/50">
        <form onSubmit={handleSend} className="relative flex items-center gap-2">
          <input 
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Question sur cette réunion..."
            disabled={isLoading}
            className="flex-1 bg-white border border-gray-200 rounded-lg py-2 px-3 text-xs shadow-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
          />
          <button 
            type="submit"
            disabled={!input.trim() || isLoading}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white p-2 rounded-lg shadow-sm transition-all"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
