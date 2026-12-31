import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GlassCard } from './ui/GlassCard';

// ── Station layout on the parking floor ───────────────────────────────────
// Adjust x/y/label to match your actual parking level -2 layout.
// id must match the station document IDs in Firestore. Numbered stations are
// matched by their number (any ID ending in 26 is 'station26').
const STATION_LAYOUT = [
  { id: 'station26',             x: 68,  y: 22, label: '26'     },
  { id: 'station27',             x: 68,  y: 40, label: '27'     },
  { id: 'dudi-station',          x: 68,  y: 58, label: 'Dudi'   },
  { id: 'emanuel-station',       x: 68,  y: 74, label: 'Emanuel'},
  { id: 'shadi-station',         x: 20,  y: 40, label: 'Shadi'  },
  { id: 'yaniv-braver-station',  x: 20,  y: 60, label: 'Yaniv'  },
];

const STATUS_COLOR = {
  Free:        '#10b981',
  Occupied:    '#ef4444',
  Booking:     '#3b82f6',
  Maintenance: '#94a3b8',
};

const StatusLegend = () => (
  <div className="flex items-center gap-4 flex-wrap">
    {Object.entries(STATUS_COLOR).map(([status, color]) => (
      <div key={status} className="flex items-center gap-1.5">
        <span className="w-3 h-3 rounded-full inline-block" style={{ background: color }} />
        <span className="text-xs text-slate-500 font-medium">{status}</span>
      </div>
    ))}
  </div>
);

// Module scope: see the note in NotificationDrawer.
const Wrap = ({ inline, children }) =>
  inline ? (
    <div className="w-full max-w-3xl">{children}</div>
  ) : (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-3xl"
      >
        {children}
      </motion.div>
    </div>
  );

export const MapModal = ({ isOpen, onClose, stations = [], inline = false }) => {
  if (!isOpen) return null;

  // Build lookup maps: normalised id → status & user
  const statusMap = {};
  const userMap   = {};
  stations.forEach((s) => {
    const norm = s.id.toLowerCase().replace(/[\s-]+/g, '');
    statusMap[s.id] = s.status;
    statusMap[norm]  = s.status;
    userMap[s.id]    = s.user;
    userMap[norm]     = s.user;
    const number = norm.match(/\d+$/)?.[0];
    if (number) {
      statusMap[`station${number}`] = s.status;
      userMap[`station${number}`]   = s.user;
    }
    if (s.name) {
      const nameNorm = s.name.toLowerCase().replace(/[\s-]+/g, '');
      statusMap[nameNorm] = s.status;
      userMap[nameNorm]    = s.user;
    }
  });

  return (
    <AnimatePresence>
      <Wrap inline={inline}>
          <GlassCard className="!bg-white/98 !p-0 overflow-hidden">
            {/* Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-bold text-slate-800">Parking Level −2</h2>
                <p className="text-slate-500 text-sm mt-0.5">Live station status</p>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <svg className="w-5 h-5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* SVG Floor Plan */}
            <div className="bg-[#111827] p-6 relative">
              <svg
                viewBox="0 0 100 100"
                className="w-full max-h-[55vh]"
                style={{ fontFamily: 'system-ui, sans-serif' }}
              >
                {/* Floor markings */}
                <rect x="0" y="0" width="100" height="100" fill="#111827" />

                {/* Watermark level text */}
                <text x="50" y="58" textAnchor="middle" fontSize="38" fontWeight="900"
                  fill="#1e2a3a" opacity="0.6" letterSpacing="-2">−2</text>

                {/* Drive lane */}
                <rect x="40" y="5" width="18" height="90" fill="#1a2332" rx="2" />
                <line x1="49" y1="5" x2="49" y2="95" stroke="#374151" strokeWidth="0.5" strokeDasharray="3 2" />

                {/* Left wing — parking bays */}
                {[15, 30, 45, 60, 75].map((y, i) => (
                  <rect key={`left-${i}`} x="5" y={y} width="32" height="12" rx="1"
                    fill="#1e2d40" stroke="#2d4258" strokeWidth="0.4" />
                ))}

                {/* Right wing — EV station bays */}
                {[10, 25, 40, 55, 70, 85].map((y, i) => (
                  <rect key={`right-${i}`} x="61" y={y} width="34" height="12" rx="1"
                    fill="#1e2d40" stroke="#2d4258" strokeWidth="0.4" />
                ))}

                {/* Entry/Exit arrows */}
                <text x="49" y="5" textAnchor="middle" fontSize="4" fill="#4b5563" fontWeight="600">▲ EXIT</text>
                <text x="49" y="98" textAnchor="middle" fontSize="4" fill="#4b5563" fontWeight="600">▼ ENTRY</text>

                {/* Zone labels */}
                <text x="22" y="10" textAnchor="middle" fontSize="3.5" fill="#4b5563" fontWeight="700" letterSpacing="0.5">ZONE A</text>
                <text x="78" y="8" textAnchor="middle" fontSize="3.5" fill="#4b5563" fontWeight="700" letterSpacing="0.5">EV ZONE</text>

                {/* Live station pins */}
                {STATION_LAYOUT.map((pin) => {
                  const normalKey = pin.id.toLowerCase().replace(/[\s-]+/g, '');
                  const status    = statusMap[pin.id] || statusMap[normalKey] || 'Maintenance';
                  const stUser    = userMap[pin.id]   || userMap[normalKey]   || '';
                  const color     = STATUS_COLOR[status] || STATUS_COLOR.Maintenance;

                  return (
                    <g key={pin.id}>
                      {/* Glow ring */}
                      <circle cx={pin.x} cy={pin.y} r="5.5" fill={color} opacity="0.15" />
                      {/* Pin circle */}
                      <circle cx={pin.x} cy={pin.y} r="4" fill={color} />
                      {/* Lightning bolt icon */}
                      <text x={pin.x} y={pin.y + 1.5} textAnchor="middle" fontSize="4" fill="white" fontWeight="700">⚡</text>
                      {/* Label */}
                      <text x={pin.x} y={pin.y + 8} textAnchor="middle" fontSize="2.8"
                        fill="#94a3b8" fontWeight="600">{pin.label}</text>
                      {/* Status text */}
                      <text x={pin.x} y={pin.y + 11} textAnchor="middle" fontSize="2.4"
                        fill={color} fontWeight="700" opacity="0.9">
                        {status === 'Occupied' && stUser ? stUser : status}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Legend */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
              <StatusLegend />
            </div>
          </GlassCard>
      </Wrap>
    </AnimatePresence>
  );
};
