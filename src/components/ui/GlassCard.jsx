import React from 'react';
import { motion } from 'framer-motion';

export const GlassCard = ({ children, className = "" }) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            whileHover={{ y: -5, transition: { duration: 0.2 } }}
            className={`
            relative overflow-hidden
            bg-white/85 backdrop-blur-2xl
            border border-white/90 ring-1 ring-slate-900/[0.04]
            shadow-[0_14px_34px_-12px_rgb(15_32_45_/_0.22)]
            rounded-2xl p-6
            transition-colors duration-300
            ${className}
        `}>
            {/* Highlight along the top edge — catches the light so the card
                reads as a raised pane rather than a flat rectangle. */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none" />
            <div className="absolute -top-16 -left-10 w-52 h-52 bg-emerald-300/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10">
                {children}
            </div>
        </motion.div>
    );
};
