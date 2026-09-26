'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCircle, Trash2, Calendar, Video, CheckSquare, FileText, Users, Zap } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNotificationsSSE, AppNotification as SSENotification } from '@/lib/useNotificationsSSE';
import api from '@/lib/api';

type Notification = SSENotification;


export default function NotificationsPage() {
  const { user, token } = useAuth();
  const router = useRouter();
  const isAuthenticated = !!user && !!token;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveCount, setLiveCount] = useState(0); // nouvelles notifs arrivées en temps réel

  // Récupérer les notifications existantes au chargement
  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/notifications');
      setNotifications(res.data);
      setError(null);
    } catch (err) {
      console.error('Error fetching notifications:', err);
      setError('Impossible de charger les notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) fetchNotifications();
  }, [isAuthenticated, fetchNotifications]);

  // SSE : ajouter les nouvelles notifications en tête de liste en temps réel
  const handleNewNotification = useCallback((notif: Notification) => {
    setNotifications(prev => [notif, ...prev]);
    setLiveCount(c => c + 1);
  }, []);

  useNotificationsSSE({
    onNewNotification: handleNewNotification,
    enabled: isAuthenticated,
  });


  // Calculer les KPIs
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const todayCount = notifications.filter((n) => {
    const notifDate = new Date(n.createdAt).toDateString();
    const today = new Date().toDateString();
    return notifDate === today;
  }).length;
  const totalCount = notifications.length;

  // Marquer une notification comme lue et rediriger si nécessaire
  const handleNotificationClick = async (notification: Notification) => {
    try {
      await api.patch(`/notifications/${notification.id}/read`, {});
      setNotifications((prev) =>
        prev.map((n) => n.id === notification.id ? { ...n, isRead: true } : n)
      );
      if (notification.link) router.push(notification.link);
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Marquer toutes les notifications comme lues
  const handleMarkAllAsRead = async () => {
    try {
      await api.post('/notifications/read-all', {});
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setLiveCount(0);
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  // Obtenir l'icône et la couleur en fonction du type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'meeting_transcribed':
        return <Video className="w-5 h-5 text-blue-400" />;
      case 'action_assigned':
        return <CheckSquare className="w-5 h-5 text-green-400" />;
      case 'meeting_scheduled':
        return <Calendar className="w-5 h-5 text-purple-400" />;
      case 'note_shared':
        return <FileText className="w-5 h-5 text-amber-400" />;
      case 'team_member_joined':
        return <Users className="w-5 h-5 text-indigo-400" />;
      case 'meeting_reminder':
        return <Bell className="w-5 h-5 text-red-400" />;
      default:
        return <Bell className="w-5 h-5 text-slate-400" />;
    }
  };

  // Formater le temps relatif
  const getTimeAgo = (date: string) => {
    const now = new Date();
    const notifDate = new Date(date);
    const diff = now.getTime() - notifDate.getTime();

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'À l\'instant';
    if (minutes < 60) return `Il y a ${minutes} minute${minutes > 1 ? 's' : ''}`;
    if (hours < 24) return `Il y a ${hours} heure${hours > 1 ? 's' : ''}`;
    if (days < 7) return `Il y a ${days} jour${days > 1 ? 's' : ''}`;

    return notifDate.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-8"
        style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-color)' }}>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-100" style={{ color: 'var(--text-main)' }}>
            Notifications
          </h1>
          {liveCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-green-900 text-green-300">
              <Zap size={11} />
              {liveCount} nouvelle{liveCount > 1 ? 's' : ''} en direct
            </span>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8" style={{ background: 'var(--bg-page)' }}>
        {/* KPIs Row */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          {/* Non lues */}
          <div className="rounded-lg p-6 flex items-center gap-4"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(59,130,246,0.15)' }}>
              <Bell className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-400" style={{ color: 'var(--text-secondary)' }}>
                Non lues
              </p>
              <p className="text-3xl font-bold text-slate-100" style={{ color: 'var(--text-main)' }}>
                {unreadCount}
              </p>
            </div>
          </div>

          {/* Aujourd'hui */}
          <div className="rounded-lg p-6 flex items-center gap-4"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(34,197,94,0.15)' }}>
              <Calendar className="w-6 h-6 text-green-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-400" style={{ color: 'var(--text-secondary)' }}>
                Aujourd'hui
              </p>
              <p className="text-3xl font-bold text-slate-100" style={{ color: 'var(--text-main)' }}>
                {todayCount}
              </p>
            </div>
          </div>

          {/* Total */}
          <div className="rounded-lg p-6 flex items-center gap-4"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(168,85,247,0.15)' }}>
              <FileText className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-400" style={{ color: 'var(--text-secondary)' }}>
                Total
              </p>
              <p className="text-3xl font-bold text-slate-100" style={{ color: 'var(--text-main)' }}>
                {totalCount}
              </p>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-semibold text-slate-100" style={{ color: 'var(--text-main)' }}>
            Historique des notifications
          </h2>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors duration-200 text-sm font-medium"
            >
              Tout marquer comme lu
            </button>
          )}
        </div>

        {/* Notifications List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          </div>
        ) : error ? (
          <div className="rounded-lg p-4" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
            {error}
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-lg p-12 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <Bell className="w-16 h-16 mx-auto mb-4" style={{ color: 'var(--text-sub)' }} />
            <p className="text-lg text-slate-400" style={{ color: 'var(--text-secondary)' }}>
              Aucune notification pour le moment
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                className="rounded-lg p-4 flex items-start gap-4 cursor-pointer transition-colors duration-200"
                style={
                  notification.isRead
                    ? {
                        background: 'var(--bg-card)',
                        borderTop: '1px solid var(--border-color)',
                        borderRight: '1px solid var(--border-color)',
                        borderBottom: '1px solid var(--border-color)',
                        borderLeft: '1px solid var(--border-color)',
                      }
                    : {
                        background: 'var(--bg-card-deep)',
                        borderTop: '1px solid var(--border-color)',
                        borderRight: '1px solid var(--border-color)',
                        borderBottom: '1px solid var(--border-color)',
                        borderLeft: '4px solid var(--accent)',
                      }
                }
              >
                {/* Icon */}
                <div className="flex-shrink-0 mt-1">
                  {getNotificationIcon(notification.type)}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-semibold ${notification.isRead ? 'text-slate-300' : 'text-slate-100'}`} style={{ color: 'var(--text-main)' }}>
                    {notification.title}
                  </p>
                  <p className="text-sm mt-1 line-clamp-2 text-slate-400" style={{ color: 'var(--text-secondary)' }}>
                    {notification.message}
                  </p>
                </div>

                {/* Time and Status */}
                <div className="flex-shrink-0 text-right">
                  <p className="text-xs text-slate-500" style={{ color: 'var(--text-secondary)' }}>
                    {getTimeAgo(notification.createdAt)}
                  </p>
                  {!notification.isRead && (
                    <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 ml-auto"></div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
