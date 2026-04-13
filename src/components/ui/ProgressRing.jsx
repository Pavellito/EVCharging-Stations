import React, { useId } from 'react';

export const ProgressRing = ({
    radius = 60,
    stroke = 8,
    progress = 0,
    color = "text-red-500"
}) => {
    const id = useId();
    const normalizedRadius = radius - stroke * 2;
    const circumference = normalizedRadius * 2 * Math.PI;
    const strokeDashoffset = circumference - (progress / 100) * circumference;

    // Color based on progress: blue while charging, green when full
    const isComplete = progress >= 100;
    const gradColors = isComplete
        ? { start: '#10b981', mid: '#34d399', end: '#10b981', tip: '#34d399' }
        : { start: '#3b82f6', mid: '#60a5fa', end: '#3b82f6', tip: '#60a5fa' };

    // Calculate the tip position for the glowing dot
    const angle = (progress / 100) * 2 * Math.PI - Math.PI / 2;
    const tipX = radius + normalizedRadius * Math.cos(angle);
    const tipY = radius + normalizedRadius * Math.sin(angle);

    return (
        <div className="relative flex items-center justify-center" style={{ width: radius * 2, height: radius * 2 }}>
            <svg
                height={radius * 2}
                width={radius * 2}
                className="transform -rotate-90"
                style={{ overflow: 'visible', display: 'block' }}
            >
                <defs>
                    <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={gradColors.start} />
                        <stop offset="50%" stopColor={gradColors.mid} />
                        <stop offset="100%" stopColor={gradColors.end} />
                    </linearGradient>
                    <filter id={`glow-${id}`} x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                    </filter>
                </defs>

                {/* Background ring */}
                <circle
                    stroke="currentColor"
                    fill="transparent"
                    strokeWidth={stroke}
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                    className="text-slate-200"
                />

                {/* Glow layer — outside the ring only, clipped from center */}
                {progress > 0 && (
                    <circle
                        stroke={`url(#grad-${id})`}
                        fill="transparent"
                        strokeWidth={stroke + 2}
                        strokeDasharray={`${circumference} ${circumference}`}
                        style={{ strokeDashoffset, transition: 'stroke-dashoffset 1s cubic-bezier(0.4, 0, 0.2, 1)' }}
                        r={normalizedRadius}
                        cx={radius}
                        cy={radius}
                        filter={`url(#glow-${id})`}
                        opacity={0.3}
                        strokeLinecap="round"
                    />
                )}

                {/* Main gradient arc */}
                <circle
                    stroke={`url(#grad-${id})`}
                    fill="transparent"
                    strokeWidth={stroke}
                    strokeDasharray={`${circumference} ${circumference}`}
                    style={{ strokeDashoffset, transition: 'stroke-dashoffset 1s cubic-bezier(0.4, 0, 0.2, 1)' }}
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                    strokeLinecap="round"
                />

                {/* Glowing dot at the tip */}
                {progress > 1 && (
                    <circle
                        cx={tipX}
                        cy={tipY}
                        r={stroke / 2}
                        fill={gradColors.tip}
                        filter={`url(#glow-${id})`}
                        className="animate-pulse"
                    />
                )}
            </svg>
        </div>
    );
};
