'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Loader2, Users, Clock, BarChart2 } from 'lucide-react';

interface Stats {
  totalDuration: number;
  speakers: { speaker: string; duration: number; percentage: number }[];
  speakerCount: number;
}

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];

export default function MeetingStats({ meetingId }: { meetingId: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get(`/meetings/${meetingId}/stats`)
      .then(res => setStats(res.data))
      .catch(e => {
        console.error("Erreur stats", e);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, [meetingId]);

  if (loading) return (
    <div className="bg-white p-6 rounded-xl shadow-sm border flex items-center justify-center h-48">
      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
    </div>
  );
  
  if (error || !stats || stats.speakerCount === 0) return null; 

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
      <h3 className="text-lg font-bold text-gray-800 mb-6 flex items-center gap-2">
        <BarChart2 className="w-5 h-5 text-blue-600" />
        Statistiques de la réunion
      </h3>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Graphique */}
        <div className="lg:col-span-2 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={stats.speakers}
                dataKey="percentage"
                nameKey="speaker"
                cx="50%"
                cy="50%"
                outerRadius={100}
                fill="#8884d8"
                // Affichage du nom et du % sur le graphique
                label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
              >
                {stats.speakers.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip 
                 // Correction de l'affichage dans l'infobulle
                 formatter={(value, name) => [`${value}%`, name]}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Panneau de droite */}
        <div className="space-y-4">
          <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-blue-600" />
              <div>
                <p className="text-xs text-blue-500">Durée Totale</p>
                <p className="text-xl font-bold text-blue-800">
                  {Math.floor(stats.totalDuration / 60)} min {stats.totalDuration % 60} s
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 bg-green-50 rounded-lg border border-green-100">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-green-600" />
              <div>
                <p className="text-xs text-green-500">Participants détectés</p>
                <p className="text-xl font-bold text-green-800">{stats.speakerCount}</p>
              </div>
            </div>
          </div>

          {/* Liste détaillée */}
          <div className="pt-2">
            <h4 className="text-sm font-medium text-gray-500 mb-2">Détails par participant</h4>
            <ul className="space-y-2 text-sm">
              {stats.speakers.map((s, i) => (
                <li key={i} className="flex justify-between items-center text-gray-700 bg-gray-50 p-2 rounded">
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i] }}></span>
                    <span className="font-medium">{s.speaker}</span>
                  </span>
                  <div className="text-right">
                     <span className="text-gray-500 mr-2">
                        {Math.floor(s.duration / 60)}:{String(s.duration % 60).padStart(2, '0')}
                     </span>
                     <span className="font-bold text-gray-800">
                        ({s.percentage}%)
                     </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

      </div>
    </div>
  );
}