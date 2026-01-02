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
            bg-white/90 backdrop-blur-xl 
            border border-white/50 shadow-xl shadow-black/5
            rounded-3xl p-6
            transition-colors duration-300
            ${className}
        `}>
            {/* Subtle light gradient top-left */}
            <div className="absolute -top-10 -left-10 w-40 h-40 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10">
                {children}
            </div>
        </motion.div>
    );
};
