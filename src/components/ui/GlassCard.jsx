import React from 'react';

export const GlassCard = ({ children, className = "" }) => {
    return (
        <div className={`
      relative overflow-hidden
      bg-white/70 backdrop-blur-xl 
      border border-white/40 shadow-xl
      rounded-3xl p-6
      transition-all duration-300 hover:shadow-2xl
      ${className}
    `}>
            <div className="absolute inset-0 bg-gradient-to-br from-white/40 to-transparent pointer-events-none" />
            <div className="relative z-10">
                {children}
            </div>
        </div>
    );
};
