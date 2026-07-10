'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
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
} from 'lucide-react';
import { useEffect, useState } from 'react';

const navItems = [
  { name: 'Tableau de bord', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
  { name: 'Assistant AI', href: '/dashboard/assistant', icon: Sparkles },
  { name: 'Réunions', href: '/dashboard/meetings', icon: Video },
  { name: 'Calendrier', href: '/dashboard/calendar', icon: Calendar },
  { name: 'Notes', href: '/dashboard/notes', icon: StickyNote },
  { name: 'Notifications', href: '/dashboard/notifications', icon: Bell },
  { name: 'Équipes', href: '/dashboard/teams', icon: Users },
  { name: 'Rapports', href: '/dashboard/reports', icon: FileText },
  { name: 'Paramètres', href: '/dashboard/settings', icon: Settings },
  { name: 'Mon Profil', href: '/dashboard/profile', icon: User },
  { name: 'Integrations', href: '/dashboard/integrations', icon: Puzzle },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, logout, token } = useAuth();
  const isAuthenticated = !!user && !!token;
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationPollingInterval, setNotificationPollingInterval] = useState<NodeJS.Timeout | null>(null);

  // Fonction pour récupérer les notifications
  const fetchUnreadNotifications = async () => {
    try {
      const authToken = localStorage.getItem('token');
      if (!authToken) return;

      const response = await fetch('http://localhost:3000/notifications', {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const notifications = await response.json();
        const unread = notifications.filter((n: any) => !n.isRead).length;
        setUnreadCount(unread);

        // Afficher une notification toast pour les nouvelles notifications non lues
        const lastUnreadCount = parseInt(localStorage.getItem('lastUnreadCount') || '0');
        if (unread > lastUnreadCount) {
          // Une nouvelle notification est arrivée
          const newNotifications = notifications.filter((n: any) => !n.isRead).slice(0, unread - lastUnreadCount);
          newNotifications.forEach((notif: any) => {
            // Afficher une toast notification (optionnel)
            console.log('📬 Nouvelle notification:', notif.title);
          });
        }
        localStorage.setItem('lastUnreadCount', unread.toString());
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  // Configurer le polling des notifications
  useEffect(() => {
    if (!isAuthenticated) return;

    // Récupérer immédiatement
    fetchUnreadNotifications();

    // Configurer le polling toutes les 30 secondes
    const interval = setInterval(() => {
      fetchUnreadNotifications();
    }, 30000);

    setNotificationPollingInterval(interval);

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isAuthenticated]);

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white flex flex-col">
        <div className="h-16 flex items-center justify-center border-b border-slate-700">
          <h1 className="text-xl font-bold text-blue-400">MeetingAI</h1>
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
                {/* Badge pour les notifications non lues */}
                {item.name === 'Notifications' && unreadCount > 0 && (
                  <span className="ml-auto inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white transform bg-red-600 rounded-full animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Profile Section */}
        <div className="p-4 border-t border-slate-700">
          <Link href="/dashboard/profile" className="flex items-center gap-3 mb-4 px-2 rounded-lg hover:bg-slate-800 transition-colors py-1 no-underline">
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
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 hover:bg-red-600 rounded-lg text-sm transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Déconnexionnn
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
