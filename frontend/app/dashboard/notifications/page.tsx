'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCircle, Trash2, Calendar, Video, CheckSquare, FileText, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'meeting_transcribed' | 'action_assigned' | 'meeting_scheduled' | 'note_shared' | 'team_member_joined' | 'meeting_reminder';
  isRead: boolean;
  link?: string;
  createdAt: string;
}

export default function NotificationsPage() {
  const { user, token } = useAuth();
  const router = useRouter();
  const isAuthenticated = !!user && !!token;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Récupérer les notifications
  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const authToken = localStorage.getItem('token');
      const response = await fetch('http://localhost:3000/notifications', {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch notifications');
      }

      const data = await response.json();
      setNotifications(data);
      setError(null);
    } catch (err) {
      console.error('Error fetching notifications:', err);
      setError('Impossible de charger les notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications();
    }
  }, [isAuthenticated]);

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
      const authToken = localStorage.getItem('token');
      await fetch(`http://localhost:3000/notifications/${notification.id}/read`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      });

      // Mettre à jour localement
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, isRead: true } : n
        )
      );

      // Rediriger si un lien existe (utiliser Next.js router au lieu de window.location.href)
      if (notification.link) {
        router.push(notification.link);
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Marquer toutes les notifications comme lues
  const handleMarkAllAsRead = async () => {
    try {
      const authToken = localStorage.getItem('token');
      await fetch('http://localhost:3000/notifications/read-all', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      });

      // Mettre à jour localement
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true }))
      );
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  // Obtenir l'icône et la couleur en fonction du type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'meeting_transcribed':
        return <Video className="w-5 h-5 text-blue-500" />;
      case 'action_assigned':
        return <CheckSquare className="w-5 h-5 text-green-500" />;
      case 'meeting_scheduled':
        return <Calendar className="w-5 h-5 text-purple-500" />;
      case 'note_shared':
        return <FileText className="w-5 h-5 text-amber-500" />;
      case 'team_member_joined':
        return <Users className="w-5 h-5 text-indigo-500" />;
      case 'meeting_reminder':
        return <Bell className="w-5 h-5 text-red-500" />;
      default:
        return <Bell className="w-5 h-5 text-gray-500" />;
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
      <div className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-8">
        <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto bg-gray-50 p-8">
        {/* KPIs Row */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          {/* Non lues */}
          <div className="bg-white rounded-lg shadow p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <Bell className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-gray-600 text-sm font-medium">Non lues</p>
              <p className="text-3xl font-bold text-gray-900">{unreadCount}</p>
            </div>
          </div>

          {/* Aujourd'hui */}
          <div className="bg-white rounded-lg shadow p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-gray-600 text-sm font-medium">Aujourd'hui</p>
              <p className="text-3xl font-bold text-gray-900">{todayCount}</p>
            </div>
          </div>

          {/* Total */}
          <div className="bg-white rounded-lg shadow p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
              <FileText className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-gray-600 text-sm font-medium">Total</p>
              <p className="text-3xl font-bold text-gray-900">{totalCount}</p>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Historique des notifications</h2>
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
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
            {error}
          </div>
        ) : notifications.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <Bell className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg">Aucune notification pour le moment</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                className={`bg-white rounded-lg shadow p-4 flex items-start gap-4 cursor-pointer transition-colors duration-200 ${
                  notification.isRead
                    ? 'hover:bg-gray-50'
                    : 'border-l-4 border-blue-600 bg-blue-50 hover:bg-blue-100'
                }`}
              >
                {/* Icon */}
                <div className="flex-shrink-0 mt-1">
                  {getNotificationIcon(notification.type)}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-semibold ${notification.isRead ? 'text-gray-700' : 'text-gray-900'}`}>
                    {notification.title}
                  </p>
                  <p className="text-sm text-gray-600 mt-1 line-clamp-2">{notification.message}</p>
                </div>

                {/* Time and Status */}
                <div className="flex-shrink-0 text-right">
                  <p className="text-xs text-gray-500">{getTimeAgo(notification.createdAt)}</p>
                  {!notification.isRead && (
                    <div className="w-2 h-2 rounded-full bg-blue-600 mt-2 ml-auto"></div>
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
