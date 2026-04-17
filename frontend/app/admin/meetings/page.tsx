'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Link from 'next/link';

interface Meeting {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  organizer?: { name: string };
  team?: { name: string };
}

export default function AdminMeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMeetings();
  }, []);

  const fetchMeetings = async () => {
    try {
      // L'admin a accès à tout via l'API GET /meetings (avec le bon rôle)
      const res = await api.get('/meetings');
      setMeetings(res.data);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  if (loading) return <div className="p-8">Chargement...</div>;

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Retour</Link>
      <h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Toutes les Réunions</h1>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Titre</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organisateur</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Équipe</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {meetings.map((meeting) => (
              <tr key={meeting.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{meeting.title}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{meeting.organizer?.name}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{meeting.team?.name}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <span className={`px-2 py-1 rounded text-xs ${
                    meeting.status === 'processed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {meeting.status}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {new Date(meeting.createdAt).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}