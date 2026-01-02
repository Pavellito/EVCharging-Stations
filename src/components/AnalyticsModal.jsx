import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GlassCard } from './ui/GlassCard';

export const AnalyticsModal = ({ isOpen, onClose, user }) => {
    if (!isOpen) return null;

    // Dummy data for visualization
    const stats = [
        { label: "Total Sessions", value: "24", icon: "⚡" },
        { label: "Energy Used", value: "342 kWh", icon: "🔋" },
        { label: "CO₂ Saved", value: "128 kg", icon: "🌱" },
        { label: "Money Saved", value: "$450", icon: "💰" },
    ];

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="w-full max-w-2xl"
                >
                    <GlassCard className="!bg-white/95">
                        <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800">My Charging Activity</h2>
                                <p className="text-slate-500 text-sm">Overview for {user?.name || "Guest"}</p>
                            </div>
                            <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                                <svg className="w-6 h-6 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {/* Stats Grid */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                            {stats.map((stat, i) => (
                                <div key={i} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
                                    <div className="text-2xl mb-2">{stat.icon}</div>
                                    <div className="text-xl font-bold text-slate-800">{stat.value}</div>
                                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">{stat.label}</div>
                                </div>
                            ))}
                        </div>

                        {/* Simple Chart Visualization (CSS Logic) */}
                        <div className="bg-slate-900 rounded-2xl p-6 text-white mb-6 relative overflow-hidden">
                            <h3 className="text-sm font-semibold text-slate-400 mb-4 uppercase">Weekly Usage</h3>
                            <div className="flex items-end justify-between h-32 gap-2">
                                {[40, 65, 30, 80, 50, 90, 60].map((h, i) => (
                                    <div key={i} className="w-full bg-blue-500/20 rounded-t-md relative group">
                                        <motion.div
                                            initial={{ height: 0 }}
                                            animate={{ height: `${h}%` }}
                                            transition={{ delay: i * 0.1, duration: 0.5 }}
                                            className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-blue-600 to-cyan-400 rounded-t-md"
                                        />
                                        <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                                            {h}%
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="flex justify-between text-xs text-slate-500 mt-2 font-mono">
                                <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
                            </div>
                        </div>

                    </GlassCard>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
