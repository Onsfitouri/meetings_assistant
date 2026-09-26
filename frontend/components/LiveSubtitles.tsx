'use client';

import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Mic, MicOff, Languages, Sparkles, Volume2, AlertCircle, X, ChevronUp, ChevronDown,
} from 'lucide-react';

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

// Nombre de segments finaux à conserver dans l'overlay (rolling window)
const ROLLING_WINDOW = 1;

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
  const [isMounted, setIsMounted] = useState(false);

  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const historyEndRef = useRef<HTMLDivElement>(null);

  // Client-only guard pour createPortal
  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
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

          setSegments((prev) => [...prev.slice(-30), newSegment]);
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
        setRecognitionError('Reconnaissance vocale indisponible (erreur réseau).');
        isListeningRef.current = false;
        setIsListening(false);
      } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setRecognitionError('Accès au microphone refusé.');
        isListeningRef.current = false;
        setIsListening(false);
      }
    };

    recognition.onend = () => {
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


  // Les N derniers segments finaux pour l'overlay rolling-window
  const rollingSegments = segments.slice(-ROLLING_WINDOW);
  const hasContent = isListening || rollingSegments.length > 0 || interimText;

  // Garde uniquement les N derniers mots d'un texte (style sous-titres TV)
  const lastWords = (text: string, n = 8) => {
    const words = text.trim().split(/\s+/);
    return words.length <= n ? text : words.slice(-n).join(' ');
  };

  if (!isSupported) {
    return (
      <div className="flex items-center gap-2 bg-amber-900/40 border border-amber-500/30 text-amber-200 px-3 py-1.5 rounded-lg text-xs">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
        <span>Web Speech API non supportée (utilisez Chrome / Edge / Safari).</span>
      </div>
    );
  }

  /* ── Barre de contrôle (toujours inline, au-dessus de la vidéo) ─── */
  const ControlBar = (
    <div className="flex items-center justify-center gap-2 flex-wrap">
      {/* Bouton ON/OFF */}
      <button
        onClick={toggleListening}
        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 shadow-lg ${
          isListening
            ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/40'
            : 'bg-gray-800/90 hover:bg-gray-700 text-gray-200 border border-gray-600'
        }`}
        title={isListening ? 'Désactiver les sous-titres' : 'Activer les sous-titres live'}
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

      {/* Langue */}
      <div className="flex items-center gap-1 bg-gray-800/90 px-2.5 py-1.5 rounded-full border border-gray-700 text-xs">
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

      {/* Historique */}
      {segments.length > 0 && (
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="flex items-center gap-1 text-gray-300 hover:text-white px-2.5 py-1.5 rounded-full bg-gray-800/90 border border-gray-700 text-xs transition"
          title="Voir l'historique"
        >
          <Sparkles className="w-3 h-3 text-purple-400" />
          <span>{segments.length}</span>
          {showHistory ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>
      )}
    </div>
  );

  /* ── Overlay sous-titres (portail → attaché à document.body pour le fullscreen) ── */
  const SubtitleOverlay = isMounted && hasContent && !showHistory
    ? createPortal(
        <div
          style={{
            position: 'fixed',
            bottom: '90px',          // au-dessus des contrôles Jitsi (≈72px)
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 2147483647,       // z-index max pour passer au-dessus de l'iframe Jitsi
            width: 'min(700px, 90vw)',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              background: 'rgba(0,0,0,0.78)',
              backdropFilter: 'blur(8px)',
              borderRadius: '12px',
              padding: '10px 18px',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
              textAlign: 'center',
            }}
          >
            {/* Indicateur locuteur */}
            <div style={{ marginBottom: '6px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '4px',
                background: 'linear-gradient(to right, #2563eb, #4f46e5)',
                color: 'white', fontSize: '10px', fontWeight: 700,
                padding: '2px 8px', borderRadius: '999px', letterSpacing: '0.05em',
                textTransform: 'uppercase',
              }}>
                <Volume2 style={{ width: 10, height: 10 }} />
                {speakerName}
              </span>
              {isListening && (
                <span style={{
                  display: 'inline-block', width: 6, height: 6, borderRadius: '50%',
                  background: '#ef4444', animation: 'ping 1s cubic-bezier(0,0,0.2,1) infinite',
                }} />
              )}
            </div>

            {/* Segments finaux (rolling window) */}
            {rollingSegments.map((seg, i) => (
              <p
                key={seg.id}
                style={{
                  margin: '2px 0',
                  fontSize: i === rollingSegments.length - 1 ? '17px' : '13px',
                  fontWeight: i === rollingSegments.length - 1 ? 600 : 400,
                  color: i === rollingSegments.length - 1 ? '#ffffff' : 'rgba(255,255,255,0.45)',
                  lineHeight: 1.4,
                  transition: 'all 0.3s ease',
                }}
              >
                {lastWords(seg.text)}
              </p>
            ))}

            {/* Texte en cours (interim) — italique + couleur distincte */}
            {interimText && (
              <p style={{
                margin: '2px 0',
                fontSize: '17px',
                fontWeight: 500,
                color: '#93c5fd',
                fontStyle: 'italic',
                lineHeight: 1.4,
              }}>
                {lastWords(interimText)}
              </p>
            )}

            {/* Message d'attente si rien à afficher */}
            {!interimText && rollingSegments.length === 0 && isListening && (
              <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.4)', fontStyle: 'italic' }}>
                En attente de parole...
              </p>
            )}
          </div>
        </div>,
        document.body
      )
    : null;

  /* ── Historique déroulant (inline, sous la barre de contrôle) ────── */
  const HistoryPanel = showHistory && (
    <div
      className="mt-3 w-full max-w-2xl mx-auto bg-gray-900/95 backdrop-blur-xl border border-gray-700/80 rounded-2xl shadow-2xl p-4 max-h-56 overflow-y-auto space-y-2.5"
      style={{ zIndex: 50 }}
    >
      <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-1">
        <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-blue-400" />
          Historique ({segments.length} segments)
        </span>
        <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-white transition">
          <X className="w-4 h-4" />
        </button>
      </div>

      {segments.length === 0 ? (
        <p className="text-xs text-gray-500 italic text-center py-3">Aucun sous-titre enregistré.</p>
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
  );

  return (
    <div className="relative w-full flex flex-col items-center">
      {/* Barre de contrôle compacte */}
      {ControlBar}

      {/* Erreur de reconnaissance */}
      {recognitionError && (
        <p className="mt-2 text-center text-xs text-amber-300" role="alert">
          {recognitionError}
        </p>
      )}

      {/* Overlay sous-titres via portail (fonctionne en plein écran) */}
      {SubtitleOverlay}

      {/* Historique inline */}
      {HistoryPanel}
    </div>
  );
}
