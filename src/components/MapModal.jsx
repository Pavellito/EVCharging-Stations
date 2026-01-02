import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GlassCard } from './ui/GlassCard';

export const MapModal = ({ isOpen, onClose }) => {
    if (!isOpen) return null;

    // Dummy pins relative to image %
    const pins = [
        { id: 1, x: 20, y: 40, label: "Station 1", status: "Free" },
        { id: 2, x: 35, y: 40, label: "Station 2", status: "Occupied" },
        { id: 3, x: 65, y: 60, label: "Station 3", status: "Free" },
        { id: 4, x: 80, y: 60, label: "Station 4", status: "Booking" },
    ];

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="w-full max-w-4xl h-[80vh]"
                >
                    <GlassCard className="!bg-white/95 h-full flex flex-col !p-0 overflow-hidden">
                        {/* Header */}
                        <div className="flex justify-between items-center p-6 border-b border-slate-100 bg-white z-10">
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800">Parking Level -2</h2>
                                <p className="text-slate-500 text-sm">Locate your charger</p>
                            </div>
                            <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                                <svg className="w-6 h-6 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {/* Interactive Map Area (CSS Grid Layout) */}
                        <div className="flex-1 relative bg-slate-900 overflow-hidden flex items-center justify-center p-8">
                            {/* Concrete Floor Container */}
                            <div className="relative w-full h-full max-w-4xl bg-[#1e2330] rounded-lg shadow-2xl overflow-hidden border border-slate-700">
                                {/* Floor Texture */}
                                <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/concrete-seamless.png')] opacity-10"></div>

                                {/* MARKINGS: Level Text */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10rem] font-black text-slate-800/30 select-none tracking-tighter">
                                    -2
                                </div>
                                <div className="absolute top-8 left-8">
                                    <div className="text-sm font-bold text-slate-500 uppercase tracking-widest border-b-2 border-slate-600 pb-1">Zone A</div>
                                    <div className="text-4xl font-black text-white/90">LEVEL -2</div>
                                </div>

                                {/* MARKINGS: Parking Lines (CSS Grid) */}
                                <div className="absolute inset-0 p-12 flex justify-between">
                                    {/* Left Row Slots (Empty/Decoration) */}
                                    <div className="flex flex-col gap-2 w-32 border-r-2 border-dashed border-slate-600/50 pr-4">
                                        {[1, 2, 3, 4].map(i => (
                                            <div key={i} className="flex-1 border-2 border-slate-600 rounded-l-md opacity-30 relative">
                                                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500 font-mono">A0{i}</span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Driveway / Arrow */}
                                    <div className="flex-1 flex flex-col items-center justify-center opacity-20">
                                        <div className="w-4 h-32 border-l-4 border-dashed border-white"></div>
                                        <div className="text-6xl text-white font-black mt-4">↑</div>
                                    </div>

                                    {/* Right Row - EV Stations (Active) */}
                                    <div className="flex flex-col gap-4 w-48 border-l-2 border-dashed border-slate-600/50 pl-4 py-8">
                                        {pins.map((pin, i) => (
                                            <div key={pin.id} className="flex-1 relative group">
                                                {/* Parking Spot Box */}
                                                <div className={`
                                                    absolute inset-0 border-2 rounded-r-md transition-all
                                                    ${pin.status === 'Free' ? 'border-emerald-500/50 bg-emerald-500/10' :
                                                        pin.status === 'Occupied' ? 'border-red-500/50 bg-red-500/10' :
                                                            'border-blue-500/50 bg-blue-500/10'}
                                                `}></div>

                                                {/* Connecting Pin (Visual only, replacing absolute positioning props) */}
                                                <div className="absolute left-[-2rem] top-1/2 w-8 h-0.5 bg-slate-600"></div>

                                                {/* Content */}
                                                <div className="absolute inset-0 flex items-center justify-between px-3">
                                                    <span className="text-2xl">⚡</span>
                                                    <div className="text-right">
                                                        <div className="text-xs font-bold text-slate-300">{pin.label}</div>
                                                        <div className={`text-[10px] font-bold uppercase ${pin.status === 'Free' ? 'text-emerald-400' :
                                                                pin.status === 'Occupied' ? 'text-red-400' : 'text-blue-400'
                                                            }`}>
                                                            {pin.status}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </GlassCard>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
