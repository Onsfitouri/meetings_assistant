'use client';

import { useEffect, useRef, useCallback } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export type NotificationType =
  | 'meeting_transcribed'
  | 'action_assigned'
  | 'meeting_scheduled'
  | 'note_shared'
  | 'team_member_joined'
  | 'meeting_reminder';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  link?: string;
  createdAt: string;
}

interface UseNotificationsSSEOptions {
  /** Appelé à chaque nouvelle notification reçue via SSE */
  onNewNotification: (notification: AppNotification) => void;
  /** Si false, la connexion SSE n'est pas établie */
  enabled?: boolean;
}

/**
 * Hook qui ouvre une connexion SSE sur /notifications/stream
 * et appelle onNewNotification à chaque événement reçu.
 *
 * La connexion se ferme automatiquement au démontage du composant.
 * Elle se reconnecte automatiquement en cas de coupure (comportement natif EventSource).
 */
export function useNotificationsSSE({
  onNewNotification,
  enabled = true,
}: UseNotificationsSSEOptions) {
  const esRef = useRef<EventSource | null>(null);
  const onNewRef = useRef(onNewNotification);

  // Garder la ref à jour sans recréer la connexion
  useEffect(() => {
    onNewRef.current = onNewNotification;
  }, [onNewNotification]);

  useEffect(() => {
    if (!enabled) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    // EventSource standard ne supporte pas les headers Authorization.
    // Solution : passer le token en query param (accepté par le backend via JwtAuthGuard).
    // Le backend doit lire le token depuis la query si l'header n'est pas disponible.
    // Alternative plus simple : utiliser fetch() avec ReadableStream (ci-dessous).
    let abortController: AbortController | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    const connect = async () => {
      if (!isMounted) return;
      abortController = new AbortController();

      try {
        const response = await fetch(`${API_BASE}/notifications/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
            'Cache-Control': 'no-cache',
          },
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE connection failed: ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (isMounted) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line.startsWith('data:')) {
              const raw = line.slice(5).trim();
              if (raw && raw !== ':heartbeat') {
                try {
                  const notification: AppNotification = JSON.parse(raw);
                  onNewRef.current(notification);
                } catch {
                  // Ligne non-JSON (ex: heartbeat commenté), on ignore
                }
              }
            }
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return; // Démontage volontaire
        // Reconnexion automatique dans 3 secondes
        if (isMounted) {
          retryTimeout = setTimeout(connect, 3_000);
        }
      }
    };

    connect();

    return () => {
      isMounted = false;
      abortController?.abort();
      if (retryTimeout) clearTimeout(retryTimeout);
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
}
