'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useNotificationsSSE, AppNotification } from '@/lib/useNotificationsSSE';
import api from '@/lib/api';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Settings,
  LogOut,
  FileText,
  StickyNote,
  User,
  Sparkles,
  Bell,
  Puzzle,
  Video,
  BarChart3,
  X,
  CheckCircle,
  Clock,
  FlaskConical,
} from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';

const navItems = [
  { name: 'Tableau de bord',  href: '/dashboard',               icon: LayoutDashboard },
  { name: 'Analytics',        href: '/dashboard/analytics',      icon: BarChart3 },
  { name: 'Évaluation IA',    href: '/dashboard/scoring',        icon: FlaskConical },
  { name: 'Assistant AI',     href: '/dashboard/assistant',      icon: Sparkles },
  { name: 'Réunions',         href: '/dashboard/meetings',       icon: Video },
  { name: 'Calendrier',       href: '/dashboard/calendar',       icon: Calendar },
  { name: 'Notes',            href: '/dashboard/notes',          icon: StickyNote },
  { name: 'Notifications',    href: '/dashboard/notifications',  icon: Bell },
  { name: 'Équipes',          href: '/dashboard/teams',          icon: Users },
  { name: 'Rapports',         href: '/dashboard/reports',        icon: FileText },
  { name: 'Paramètres',       href: '/dashboard/settings',       icon: Settings },
  { name: 'Mon Profil',       href: '/dashboard/profile',        icon: User },
  { name: 'Integrations',     href: '/dashboard/integrations',   icon: Puzzle },
];

// ─── Toast component ──────────────────────────────────────────────────────────
interface ToastProps {
  notification: AppNotification;
  onClose: () => void;
}

function NotificationToast({ notification, onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [onClose]);

  const Icon = notification.type === 'meeting_reminder'  ? Clock
             : notification.type === 'meeting_scheduled' ? Calendar
             : notification.type === 'meeting_transcribed' ? Video
             : CheckCircle;

  const color = notification.type === 'meeting_reminder'    ? '#ef4444'
              : notification.type === 'meeting_scheduled'   ? '#8b5cf6'
              : notification.type === 'meeting_transcribed' ? '#0ea5e9'
              : '#10b981';

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 12,
      background: '#1e293b',
      border: `1px solid ${color}40`,
      borderLeft: `4px solid ${color}`,
      borderRadius: 12,
      padding: '14px 16px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
      animation: 'slideInToast 0.3s ease',
      minWidth: 300, maxWidth: 380,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        background: `${color}20`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={18} color={color} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#f1f5f9', lineHeight: 1.3 }}>
          {notification.title}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#94a3b8', lineHeight: 1.4 }}>
          {notification.message}
        </p>
      </div>
      <button onClick={onClose} style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: '#475569', padding: 2, flexShrink: 0,
        display: 'flex', alignItems: 'center',
      }}>
        <X size={14} />
      </button>
    </div>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, token } = useAuth();
  const isAuthenticated = !!user && !!token;
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<AppNotification[]>([]);

  // ── Chargement initial du compteur de non-lus ─────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    api.get('/notifications')
      .then(res => {
        const unread = res.data.filter((n: AppNotification) => !n.isRead).length;
        setUnreadCount(unread);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  // ── Callback SSE : nouvelle notification reçue ────────────────────────────
  const handleNewNotification = useCallback((notif: AppNotification) => {
    // Incrémenter le badge
    setUnreadCount(prev => prev + 1);

    // Afficher le toast
    setToasts(prev => [...prev, notif]);

    // Son de notification si supporté
    if (typeof window !== 'undefined' && 'Notification' in window &&
        window.Notification.permission === 'granted') {
      new window.Notification(notif.title, {
        body: notif.message,
        icon: '/favicon.ico',
      });
    }
  }, []);

  // ── Connexion SSE (remplace le polling) ───────────────────────────────────
  useNotificationsSSE({
    onNewNotification: handleNewNotification,
    enabled: isAuthenticated,
  });

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <>
      <style>{`
        @keyframes slideInToast {
          from { opacity: 0; transform: translateX(100%); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>

      {/* ── Toast container ── */}
      <div style={{
        position: 'fixed', bottom: 24, right: 24,
        display: 'flex', flexDirection: 'column', gap: 10,
        zIndex: 9999,
      }}>
        {toasts.map(t => (
          <NotificationToast
            key={t.id}
            notification={t}
            onClose={() => removeToast(t.id)}
          />
        ))}
      </div>

      <div className="flex h-screen bg-gray-100">
        {/* Sidebar */}
        <aside className="w-64 bg-slate-900 text-white flex flex-col">
          <div className="h-16 flex items-center justify-center border-b border-slate-700">
            <h1 className="text-xl font-bold text-blue-400">MeetMind</h1>
          </div>

          <nav className="flex-1 p-4 space-y-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors duration-200 relative ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-lg'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.name}</span>

                  {/* Badge notifications non lues */}
                  {item.name === 'Notifications' && unreadCount > 0 && (
                    <span className="ml-auto inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white bg-red-600 rounded-full animate-pulse">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User Profile */}
          <div className="p-4 border-t border-slate-700">
            <Link
              href="/dashboard/profile"
              className="flex items-center gap-3 mb-4 px-2 rounded-lg hover:bg-slate-800 transition-colors py-1 no-underline"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-full flex items-center justify-center font-bold text-sm shadow-lg">
                {user?.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-white">{user?.name}</p>
                <p className="text-xs text-slate-400 truncate">{user?.role}</p>
              </div>
              <User className="w-4 h-4 text-slate-500 flex-shrink-0" />
            </Link>
            <button
              onClick={() => logout()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 hover:bg-red-600 rounded-lg text-sm transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </>
  );
}
