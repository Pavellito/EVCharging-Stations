import React from 'react';

export const GlassCard = ({ children, className = "" }) => {
    return (
        <div className={`
      relative overflow-hidden
      bg-slate-900/40 backdrop-blur-xl 
      border border-white/10 shadow-lg shadow-black/20
      rounded-3xl p-6
      transition-all duration-300 hover:shadow-blue-500/10 hover:border-white/20 hover:-translate-y-1
      ${className}
    `}>
            <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent pointer-events-none" />
            <div className="relative z-10">
                {children}
            </div>
        </div>
    );
};
