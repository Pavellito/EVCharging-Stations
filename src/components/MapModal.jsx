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

                        {/* Interactive Map Area */}
                        <div className="flex-1 relative bg-slate-900 overflow-hidden group cursor-grab active:cursor-grabbing">
                            {/* Placeholder for the generated map image */}
                            <div className="absolute inset-0 flex items-center justify-center text-slate-600">
                                <img
                                    src="/assets/parking_map_level_2.png"
                                    className="w-full h-full object-cover opacity-90"
                                    alt="Parking Map Level -2"
                                    onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.innerText = "Map Loading..." }}
                                />
                            </div>

                            {/* Level Indicator */}
                            <div className="absolute top-4 left-4 bg-white/90 backdrop-blur px-4 py-2 rounded-lg border border-white shadow-lg">
                                <span className="block text-xs text-slate-500 uppercase font-bold tracking-wider">Zone</span>
                                <span className="block text-2xl font-black text-slate-800">LEVEL -2</span>
                            </div>

                            {/* Pins */}
                            {pins.map(pin => (
                                <motion.div
                                    key={pin.id}
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ delay: 0.2 + pin.id * 0.1, type: "spring" }}
                                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                                    whileHover={{ scale: 1.1 }}
                                >
                                    <div className={`
                                       w-8 h-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center
                                       ${pin.status === 'Free' ? 'bg-emerald-500' : pin.status === 'Occupied' ? 'bg-red-500' : 'bg-blue-500'}
                                   `}>
                                        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                        </svg>
                                    </div>
                                    {/* Label always visible now */}
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 bg-white px-2 py-1 rounded shadow-md text-xs font-bold text-slate-700 whitespace-nowrap opacity-100">
                                        {pin.label}
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </GlassCard>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
