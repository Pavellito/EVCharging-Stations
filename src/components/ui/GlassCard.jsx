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
            bg-[#0C121C]/[0.72] backdrop-blur-2xl
            border border-white/[0.09] shadow-2xl shadow-black/50
            rounded-2xl p-6
            transition-colors duration-300
            ${className}
        `}>
            {/* Light catching the top edge — reads as a physical pane of glass
                rather than a flat panel, and is what makes the dark card feel
                lit rather than merely dim. */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
            <div className="absolute -top-16 -left-10 w-52 h-52 bg-cyan-400/[0.07] rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10">
                {children}
            </div>
        </motion.div>
    );
};
