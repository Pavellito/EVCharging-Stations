import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { GlassCard } from './ui/GlassCard';
import { useI18n } from '../i18n';

const DAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LABELS_HE = ['ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳', 'א׳'];

/** Returns ISO weekday index 0=Mon … 6=Sun */
const weekdayIndex = (ts) => {
  const d = new Date(ts);
  return (d.getDay() + 6) % 7;
};

export const AnalyticsModal = ({ isOpen, onClose, user }) => {
  const { t, lang } = useI18n();
  const DAY_LABELS = lang === 'he' ? DAY_LABELS_HE : DAY_LABELS_EN;
  const [sessions,    setSessions]    = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [heatmap,     setHeatmap]     = useState(null); // 7×24 array
  const [globalAvg,   setGlobalAvg]   = useState(0);
  const [loading,     setLoading]     = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);

    const fetchData = async () => {
      try {
        // My sessions (last 90 days)
        const since   = Date.now() - 90 * 24 * 60 * 60 * 1000;
        const myQ     = query(
          collection(db, 'sessions'),
          where('userName', '==', user?.name || ''),
          where('startedAt', '>=', since),
          orderBy('startedAt', 'desc'),
          limit(200)
        );
        const mySnap  = await getDocs(myQ);
        const mySess  = mySnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setSessions(mySess);

        // Leaderboard — all users (last 30 days)
        const lbQ   = query(
          collection(db, 'sessions'),
          where('startedAt', '>=', Date.now() - 30 * 24 * 60 * 60 * 1000),
          orderBy('startedAt', 'desc'),
          limit(500)
        );
        const lbSnap = await getDocs(lbQ);
        const counts = {};
        lbSnap.docs.forEach((d) => {
          const n = d.data().userName;
          counts[n] = (counts[n] || 0) + 1;
        });
        const sorted = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, total]) => ({ name, total }));
        setLeaderboard(sorted);

        // Heatmap (last 60 days) — 7 days × 24 hours grid
        const hmSince = Date.now() - 60 * 24 * 60 * 60 * 1000;
        const hmQ = query(
          collection(db, 'sessions'),
          where('startedAt', '>=', hmSince),
          orderBy('startedAt', 'desc'),
          limit(1000)
        );
        const hmSnap = await getDocs(hmQ);
        const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
        let totalMin = 0; let totalCount = 0;
        hmSnap.docs.forEach((d) => {
          const data = d.data();
          if (!data.startedAt) return;
          const date = new Date(data.startedAt);
          const dow  = (date.getDay() + 6) % 7; // Mon=0
          const hr   = date.getHours();
          grid[dow][hr]++;
          if (data.durationMinutes) { totalMin += data.durationMinutes; totalCount++; }
        });
        setHeatmap(grid);
        setGlobalAvg(totalCount > 0 ? Math.round(totalMin / totalCount) : 0);
      } catch (e) {
        console.error('Analytics fetch error:', e);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isOpen, user?.name]);

  if (!isOpen) return null;

  // ── Derived stats ─────────────────────────────────────────────────────────
  const totalSessions  = sessions.length;
  const totalMinutes   = sessions.reduce((s, r) => s + (r.durationMinutes || 0), 0);
  const avgMinutes     = totalSessions > 0 ? Math.round(totalMinutes / totalSessions) : 0;

  const stationCounts  = {};
  sessions.forEach((s) => { stationCounts[s.stationName] = (stationCounts[s.stationName] || 0) + 1; });
  const topStation     = Object.entries(stationCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  // Weekly bar chart (last 7 days)
  const dayCounts = Array(7).fill(0);
  const weekAgo   = Date.now() - 7 * 24 * 60 * 60 * 1000;
  sessions
    .filter((s) => s.startedAt >= weekAgo)
    .forEach((s) => { dayCounts[weekdayIndex(s.startedAt)]++; });
  const maxDay  = Math.max(...dayCounts, 1);
  const barData = dayCounts.map((c) => Math.round((c / maxDay) * 100));

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-lg"
        >
          <GlassCard className="!bg-white/95 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">{t('analytics.title')}</h2>
                <p className="text-slate-500 text-sm">{t('analytics.sub', { name: user?.name || 'Guest' })}</p>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <svg className="w-5 h-5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {/* Stats grid */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                  {[
                    { label: t('analytics.sessions'),   value: totalSessions, icon: '⚡' },
                    { label: t('analytics.avgTime'),    value: `${avgMinutes}m`, icon: '⏱' },
                    { label: t('analytics.topStation'), value: topStation.split(' ')[0], icon: '📍' },
                  ].map((s) => (
                    <div key={s.label} className="bg-slate-50 rounded-2xl p-4 text-center border border-slate-100">
                      <div className="text-2xl mb-1">{s.icon}</div>
                      <div className="text-xl font-black text-slate-800">{s.value}</div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Weekly usage chart */}
                <div className="bg-slate-900 rounded-2xl p-5 text-white mb-6">
                  <h3 className="text-xs font-semibold text-slate-400 mb-4 uppercase tracking-wider">{t('analytics.thisWeek')}</h3>
                  <div className="flex items-end justify-between h-24 gap-2">
                    {barData.map((h, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <div className="w-full bg-blue-500/20 rounded-t-md relative" style={{ height: '96px' }}>
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${Math.max(h, 4)}%` }}
                            transition={{ delay: i * 0.06, duration: 0.4 }}
                            className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-blue-600 to-cyan-400 rounded-t-md"
                          />
                        </div>
                        <span className="text-[9px] text-slate-500 font-mono">{DAY_LABELS[i]}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Global heatmap (last 60 days) */}
                {heatmap && (() => {
                  const flat = heatmap.flat();
                  const max  = Math.max(...flat, 1);
                  // Find peak hour for headline
                  let peakDow = 0, peakHr = 0, peakVal = 0;
                  for (let d = 0; d < 7; d++) for (let h = 0; h < 24; h++) {
                    if (heatmap[d][h] > peakVal) { peakVal = heatmap[d][h]; peakDow = d; peakHr = h; }
                  }
                  return (
                    <div className="bg-slate-50 rounded-2xl p-4 mb-6 border border-slate-100">
                      <div className="flex justify-between items-baseline mb-3">
                        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t('analytics.heatmap')}</h3>
                        <span className="text-[10px] text-slate-400">{t('analytics.last60', { n: globalAvg })}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="text-[9px] border-separate" style={{ borderSpacing: 1 }}>
                          <thead>
                            <tr>
                              <th></th>
                              {Array.from({ length: 24 }, (_, h) => (
                                <th key={h} className={`text-slate-400 font-mono w-4 ${h % 3 === 0 ? '' : 'opacity-0'}`}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {heatmap.map((row, d) => (
                              <tr key={d}>
                                <td className="text-slate-500 font-mono pr-1 text-right">{DAY_LABELS[d]}</td>
                                {row.map((v, h) => {
                                  const intensity = v / max;
                                  const bg = v === 0
                                    ? 'rgb(241 245 249)'
                                    : `rgba(37, 99, 235, ${Math.max(0.15, intensity)})`;
                                  return (
                                    <td
                                      key={h}
                                      title={`${DAY_LABELS[d]} ${h}:00 — ${t('analytics.sessionsCount', { n: v })}`}
                                      style={{ backgroundColor: bg, width: 14, height: 14 }}
                                      className="rounded-sm"
                                    />
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {peakVal > 0 && (
                        <p className="text-[10px] text-slate-500 mt-2">
                          {t('analytics.busiest')} <span className="font-bold text-slate-700">{DAY_LABELS[peakDow]} {peakHr}:00–{peakHr + 1}:00</span> ({t('analytics.sessionsCount', { n: peakVal })})
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Leaderboard */}
                {leaderboard.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                      {t('analytics.leaderboard')}
                    </h3>
                    <div className="space-y-2">
                      {leaderboard.map((entry, i) => (
                        <div key={entry.name} className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors">
                          <span className="text-lg font-black text-slate-300 w-6 text-center">
                            {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm font-bold truncate ${entry.name === user?.name ? 'text-blue-600' : 'text-slate-700'}`}>
                              {entry.name} {entry.name === user?.name ? t('analytics.you') : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full"
                                style={{ width: `${(entry.total / leaderboard[0].total) * 100}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-slate-500 w-8 text-right">{entry.total}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Empty state */}
                {totalSessions === 0 && (
                  <div className="text-center py-8 text-slate-400">
                    <div className="text-4xl mb-3">🔌</div>
                    <p className="font-medium">{t('analytics.empty')}</p>
                    <p className="text-sm mt-1">{t('analytics.emptyHint')}</p>
                  </div>
                )}
              </>
            )}
          </GlassCard>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
