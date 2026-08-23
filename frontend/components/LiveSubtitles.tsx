'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Mic, MicOff, Languages, ChevronUp, ChevronDown, Trash2, Volume2, Sparkles, AlertCircle } from 'lucide-react';

interface SubtitleSegment {
  id: string;
  speaker: string;
  text: string;
  timestamp: string;
  isFinal: boolean;
}

interface LiveSubtitlesProps {
  speakerName?: string;
  language?: string;
  onSubtitleGenerated?: (segment: SubtitleSegment) => void;
}

export default function LiveSubtitles({
  speakerName = 'Vous',
  language = 'fr-FR',
  onSubtitleGenerated,
}: LiveSubtitlesProps) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [currentLanguage, setCurrentLanguage] = useState(language);
  const [interimText, setInterimText] = useState('');
  const [recognitionError, setRecognitionError] = useState('');
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const historyEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Vérifier la compatibilité Navigateur avec Web Speech API
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = currentLanguage;

    recognition.onresult = (event: any) => {
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const result = event.results[i];
        const transcriptText = result[0].transcript;

        if (result.isFinal) {
          const newSegment: SubtitleSegment = {
            id: `sub-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            speaker: speakerName,
            text: transcriptText.trim(),
            timestamp: new Date().toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            isFinal: true,
          };

          setSegments((prev) => [...prev.slice(-40), newSegment]); // garder les 40 derniers
          setInterimText('');
          if (onSubtitleGenerated) {
            onSubtitleGenerated(newSegment);
          }
        } else {
          currentInterim += transcriptText;
        }
      }

      if (currentInterim) {
        setInterimText(currentInterim);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'network') {
        setRecognitionError('Le service de reconnaissance vocale est indisponible. Vérifiez votre connexion.');
        isListeningRef.current = false;
        setIsListening(false);
      } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setRecognitionError('L’accès au microphone ou au service vocal a été refusé.');
        isListeningRef.current = false;
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      // Redémarrage automatique si toujours en mode d'écoute active
      if (isListeningRef.current && recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch (e) {
          /* ignore duplicate start */
        }
      }
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        isListeningRef.current = false;
        try {
          recognitionRef.current.stop();
        } catch (e) {
          /* ignore */
        }
      }
    };
  }, [currentLanguage, speakerName]);

  useEffect(() => {
    if (showHistory && historyEndRef.current) {
      historyEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [segments, showHistory]);

  const toggleListening = () => {
    if (!recognitionRef.current) return;

    if (isListening) {
      isListeningRef.current = false;
      recognitionRef.current.stop();
      setIsListening(false);
      setInterimText('');
    } else {
      try {
        setRecognitionError('');
        isListeningRef.current = true;
        recognitionRef.current.start();
        setIsListening(true);
      } catch (e) {
        isListeningRef.current = false;
        console.error('Error starting recognition:', e);
      }
    }
  };

  const clearSubtitles = () => {
    setSegments([]);
    setInterimText('');
  };

  const latestSegment = segments[segments.length - 1];

  if (!isSupported) {
    return (
      <div className="flex items-center gap-2 bg-amber-900/40 border border-amber-500/30 text-amber-200 px-3 py-1.5 rounded-lg text-xs">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
        <span>Web Speech API non supportée sur ce navigateur (utilisez Chrome/Edge/Safari).</span>
      </div>
    );
  }

  return (
    <div className="relative w-full flex flex-col items-center">
      {/* ── Control Bar ────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 bg-gray-900/90 backdrop-blur-md border border-gray-700/60 px-4 py-2 rounded-full shadow-2xl z-30 text-white text-xs mb-3">
        {/* Toggle Live Subtitles */}
        <button
          onClick={toggleListening}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full font-medium transition-all duration-200 ${
            isListening
              ? 'bg-red-600/90 hover:bg-red-700 text-white shadow-lg shadow-red-600/30 animate-pulse'
              : 'bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600'
          }`}
          title={isListening ? 'Désactiver les sous-titres live' : 'Activer les sous-titres live'}
        >
          {isListening ? (
            <>
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <Mic className="w-3.5 h-3.5" />
              <span>Sous-titres LIVE</span>
            </>
          ) : (
            <>
              <MicOff className="w-3.5 h-3.5 text-gray-400" />
              <span>Activer Sous-Titres</span>
            </>
          )}
        </button>

        {/* Language Selector */}
        <div className="flex items-center gap-1.5 bg-gray-800/80 px-2.5 py-1 rounded-full border border-gray-700">
          <Languages className="w-3 h-3 text-blue-400" />
          <select
            value={currentLanguage}
            onChange={(e) => setCurrentLanguage(e.target.value)}
            className="bg-transparent text-gray-200 outline-none cursor-pointer text-xs"
          >
            <option value="fr-FR" className="bg-gray-900 text-white">🇫🇷 Français</option>
            <option value="en-US" className="bg-gray-900 text-white">🇺🇸 English</option>
            <option value="ar-SA" className="bg-gray-900 text-white">🇹🇳 العربية</option>
          </select>
        </div>

        {/* History & Clear buttons */}
        <div className="flex items-center gap-2">
          {segments.length > 0 && (
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="flex items-center gap-1 text-gray-300 hover:text-white px-2 py-1 rounded hover:bg-gray-800 transition"
              title="Historique de la transcription"
            >
              <Sparkles className="w-3 h-3 text-purple-400" />
              <span>{segments.length}</span>
              {showHistory ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          )}

          <button
            onClick={clearSubtitles}
            className="p-1 text-gray-400 hover:text-red-400 transition"
            title="Effacer les sous-titres"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {recognitionError && (
        <p className="mt-2 text-center text-xs text-amber-300" role="status">
          {recognitionError}
        </p>
      )}

      {/* ── Subtitle Overlay Box (Streaming Movie Subtitle Style) ─────── */}
      {(isListening || latestSegment || interimText) && !showHistory && (
        <div className="w-full max-w-3xl px-4 py-3 bg-black/80 backdrop-blur-md border border-white/10 rounded-2xl shadow-2xl text-center transition-all duration-300 transform">
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] uppercase font-bold px-2 py-0.5 rounded-full tracking-wider shadow">
              <Volume2 className="w-2.5 h-2.5" />
              {latestSegment?.speaker || speakerName}
            </span>
            {isListening && (
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
            )}
          </div>

          <p className="text-base sm:text-lg font-medium text-white tracking-wide leading-relaxed drop-shadow-md">
            {interimText ? (
              <span className="text-blue-200 italic">{interimText}</span>
            ) : latestSegment ? (
              <span>{latestSegment.text}</span>
            ) : (
              <span className="text-gray-400 italic text-sm">
                En attente de parole... Parlez dans votre micro.
              </span>
            )}
          </p>
        </div>
      )}

      {/* ── Full Live Transcript Drawer ────────────────────────────────── */}
      {showHistory && (
        <div className="w-full max-w-3xl bg-gray-900/95 backdrop-blur-xl border border-gray-700/80 rounded-2xl shadow-2xl p-4 max-h-64 overflow-y-auto space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-2">
            <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              Historique Sous-Titres Live
            </span>
            <button
              onClick={() => setShowHistory(false)}
              className="text-xs text-gray-400 hover:text-white"
            >
              Fermer
            </button>
          </div>

          {segments.length === 0 ? (
            <p className="text-xs text-gray-500 italic text-center py-4">
              Aucun sous-titre enregistré pour le moment.
            </p>
          ) : (
            segments.map((seg) => (
              <div key={seg.id} className="flex flex-col text-left space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-blue-400 bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-800/40">
                    {seg.speaker}
                  </span>
                  <span className="text-[10px] text-gray-500">{seg.timestamp}</span>
                </div>
                <p className="text-xs text-gray-200 pl-1">{seg.text}</p>
              </div>
            ))
          )}

          {interimText && (
            <div className="flex flex-col text-left space-y-0.5 opacity-70">
              <span className="text-[10px] font-bold text-indigo-400">{speakerName} (en cours...)</span>
              <p className="text-xs text-blue-200 italic">{interimText}</p>
            </div>
          )}

          <div ref={historyEndRef} />
        </div>
      )}
    </div>
  );
}
