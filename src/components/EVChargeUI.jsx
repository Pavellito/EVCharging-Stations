import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * EVChargeUI.jsx — zero-dependency UI kit for your charging-station app
 * - No external imports besides React.
 * - Tailwind-first: uses only default utilities (no custom plugin required).
 * - Pure presentational components; no data fetching; no breaking side-effects.
 * - Drop-in: copy this file into your project and use components as needed.
 *
 * Exports:
 *  - <DesignTokens/> (optional): injects safe CSS variables for brand/colors.
 *  - <StatusChip status="free|occupied|maintenance|booking" label? />
 *  - <Countdown seconds initialSeconds onDone?>
 *  - <WaitlistRing seconds totalSeconds/initialSeconds onDone?>
 *  - <StationCard {...props}/> (see prop types below)
 *  - <SkeletonCard/>
 *  - default export: <EVChargeUIDemo/> for preview/testing.
 */

/** Small classnames helper */
function cn(...parts) {
  return parts.filter(Boolean).join(" ");
}

/** Optional design tokens injected via <style>. Safe and scoped to :root. */
export function DesignTokens({ brandHsl = "214 100% 47%" /* brand-blue-ish */, radius = "1rem" }) {
  return (
    <style>{`
      :root {
        --brand: ${brandHsl};
        --bg: 0 0% 100%;
        --fg: 224 10% 10%;
        --muted: 220 9% 46%;
        --card: 0 0% 100%;
        --card-border: 0 0% 90%;
        --success: 160 84% 39%;
        --warning: 30 95% 55%;
        --info: 213 94% 68%;
        --muted-bg: 0 0% 96%;
        --radius: ${radius};
      }
      .dark {
        --bg: 222 12% 9%;
        --fg: 0 0% 96%;
        --muted: 220 9% 70%;
        --card: 222 14% 12%;
        --card-border: 222 12% 18%;
        --muted-bg: 222 12% 14%;
      }
    `}</style>
  );
}

/** Primitive: circular dot */
function Dot({ className }) {
  return <span className={cn("inline-block h-2.5 w-2.5 rounded-full", className)} />;
}

/** Icons (inline SVG, no external deps) */
const IconCheck = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cn("h-4 w-4", p.className)}>
    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const IconWrench = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cn("h-4 w-4", p.className)}>
    <path d="M21 2l-6 6 3 3 6-6a5 5 0 01-3 8 5 5 0 01-5-5 5 5 0 008-3zM3 22l6-6" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const IconClock = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cn("h-4 w-4", p.className)}>
    <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const IconCalendar = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cn("h-4 w-4", p.className)}>
    <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>
  </svg>
);

/** StatusChip */
export function StatusChip({ status = "free", label }) {
  const map = {
    free: {
      bg: "bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
      dot: "bg-emerald-500 animate-pulse",
      text: label || "Free",
      icon: null,
    },
    occupied: {
      bg: "bg-amber-600/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
      dot: "bg-amber-500",
      text: label || "Occupied",
      icon: <IconClock className="opacity-90" />,
    },
    maintenance: {
      bg: "bg-zinc-600/15 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300",
      dot: "bg-zinc-400",
      text: label || "Maintenance",
      icon: <IconWrench className="opacity-90" />,
    },
    booking: {
      bg: "bg-sky-600/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
      dot: "bg-sky-500",
      text: label || "Booked",
      icon: <IconCalendar className="opacity-90" />,
    },
  };
  const s = map[status] || map.free;
  return (
    <span className={cn(
      "inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium border",
      s.bg,
      "border-black/5"
    )}>
      <Dot className={s.dot} />
      {s.icon}
      <span>{s.text}</span>
    </span>
  );
}

/** Format seconds → hh:mm:ss or mm:ss */
function formatRemaining(sec) {
  if (sec == null) return "";
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** Countdown (client-side only) */
export function Countdown({ initialSeconds = 0, onDone, className, ariaLabel }) {
  const [sec, setSec] = useState(Math.max(0, Math.floor(initialSeconds)));
  useEffect(() => {
    setSec(Math.max(0, Math.floor(initialSeconds)));
  }, [initialSeconds]);
  useEffect(() => {
    if (sec <= 0) return; 
    const id = setInterval(() => setSec((v) => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(id);
  }, [sec]);
  useEffect(() => {
    if (sec === 0 && typeof onDone === "function") onDone();
  }, [sec, onDone]);
  return (
    <span aria-live="polite" aria-label={ariaLabel} className={cn("tabular-nums", className)}>
      {formatRemaining(sec)}
    </span>
  );
}

/** Waitlist ring using pure CSS conic-gradient */
export function WaitlistRing({ initialSeconds = 0, totalSeconds, className, size = 40, onDone }) {
  const [sec, setSec] = useState(Math.max(0, Math.floor(initialSeconds)));
  const total = Math.max(totalSeconds || initialSeconds || 1, 1);
  const pct = Math.max(0, Math.min(1, sec / total));
  useEffect(() => setSec(Math.max(0, Math.floor(initialSeconds))), [initialSeconds]);
  useEffect(() => {
    if (sec <= 0) return; 
    const id = setInterval(() => setSec((v) => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(id);
  }, [sec]);
  useEffect(() => { if (sec === 0 && onDone) onDone(); }, [sec, onDone]);
  const style = {
    width: size,
    height: size,
    backgroundImage: `conic-gradient(hsl(var(--brand)) ${pct * 360}deg, hsl(var(--muted)) 0)`
  };
  return (
    <div className={cn("relative inline-grid place-items-center rounded-full", className)} style={style}>
      <div className="absolute rounded-full" style={{ width: size - 8, height: size - 8, backgroundColor: "hsl(var(--card))" }} />
      <span className="relative text-xs font-semibold tabular-nums" style={{ color: "hsl(var(--fg))" }}>{Math.ceil(sec/60)}m</span>
    </div>
  );
}

/** Button primitives */
function Button({ variant = "primary", className, children, ...rest }) {
  const base = "px-4 py-2 rounded-xl font-medium transition active:scale-[.98]";
  const styles = {
    primary: "bg-[hsl(var(--brand))] text-white shadow hover:opacity-90",
    outline: "border border-[hsl(var(--card-border))] bg-transparent hover:bg-[hsl(var(--muted-bg))]",
    ghost: "text-[hsl(var(--fg))] hover:bg-[hsl(var(--muted-bg))]",
    danger: "bg-red-600 text-white hover:opacity-90",
  };
  return (
    <button className={cn(base, styles[variant] || styles.primary, className)} {...rest}>
      {children}
    </button>
  );
}

/** StationCard */
export function StationCard({
  name,
  status = "free", // 'free' | 'occupied' | 'maintenance' | 'booking'
  nextText, // e.g., "Available until 14:30"
  lastUpdatedText, // e.g., "Last updated 2m ago"
  personName, // e.g., who is occupying
  remainingSeconds, // for occupied countdown
  confirmSeconds, // for waitlist confirm window (e.g., 300)
  onConfirmTurn, // click to confirm it's user's turn
  showImageButton,
  onViewImage,
  primaryLabel,
  onPrimary,
  secondaryActions = [], // [{label, onClick}]
  className,
  ariaLive = true,
}) {
  const headerStatus = useMemo(() => {
    return <StatusChip status={status} />;
  }, [status]);

  return (
    <div className={cn(
      "rounded-2xl bg-white/80 dark:bg-zinc-900/70 backdrop-blur shadow-sm border border-black/5",
      className
    )}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-black/5">
        <div className="text-base font-semibold text-[hsl(var(--fg))]">{name}</div>
        <div>{headerStatus}</div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-2 text-sm">
        {status === "occupied" && (
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <IconClock />
            <span className="font-medium">Remaining</span>
            <Countdown initialSeconds={remainingSeconds || 0} />
            {personName && <span className="text-zinc-500 dark:text-zinc-400">• {personName}</span>}
          </div>
        )}
        {status === "free" && nextText && (
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <IconCheck />
            <span className="font-medium">{nextText}</span>
          </div>
        )}
        {status === "booking" && nextText && (
          <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300">
            <IconCalendar />
            <span className="font-medium">{nextText}</span>
          </div>
        )}
        {lastUpdatedText && (
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{lastUpdatedText}</div>
        )}

        {/* Waitlist confirm state */}
        {typeof confirmSeconds === "number" && confirmSeconds > 0 && (
          <div className="mt-2 flex items-center justify-between rounded-xl border border-black/5 p-3 bg-[hsl(var(--muted-bg))]">
            <div className="flex items-center gap-3">
              <WaitlistRing initialSeconds={confirmSeconds} totalSeconds={confirmSeconds} />
              <div>
                <div className="font-medium">You’re next. Confirm within <Countdown initialSeconds={confirmSeconds} /></div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">We’ll release it if you don’t confirm.</div>
              </div>
            </div>
            {onConfirmTurn && (
              <Button onClick={onConfirmTurn} className="ml-3 whitespace-nowrap">Confirm</Button>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="p-4 flex flex-wrap gap-2">
        {primaryLabel && (
          <Button onClick={onPrimary}>{primaryLabel}</Button>
        )}
        {showImageButton && (
          <Button variant="outline" onClick={onViewImage}>View Image</Button>
        )}
        {secondaryActions?.slice(0, 3).map((a, i) => (
          <Button key={i} variant="outline" onClick={a.onClick}>{a.label}</Button>
        ))}
      </div>

      {/* Accessibility live area */}
      {ariaLive && (
        <span className="sr-only" aria-live="polite">
          Station {name} status {status} {remainingSeconds ? `with ${formatRemaining(remainingSeconds)} remaining` : ""}
        </span>
      )}
    </div>
  );
}

/** Skeleton card for loading */
export function SkeletonCard() {
  return (
    <div className="rounded-2xl bg-white/80 dark:bg-zinc-900/70 backdrop-blur shadow-sm border border-black/5 overflow-hidden">
      <div className="p-4 border-b border-black/5 flex items-center justify-between">
        <div className="h-4 w-40 bg-black/10 dark:bg-white/10 rounded animate-pulse" />
        <div className="h-7 w-28 bg-black/10 dark:bg-white/10 rounded-full animate-pulse" />
      </div>
      <div className="p-4 space-y-3">
        <div className="h-4 w-56 bg-black/10 dark:bg-white/10 rounded animate-pulse" />
        <div className="h-3 w-40 bg-black/10 dark:bg-white/10 rounded animate-pulse" />
      </div>
      <div className="p-4 flex gap-2">
        <div className="h-10 w-32 bg-black/10 dark:bg-white/10 rounded-xl animate-pulse" />
        <div className="h-10 w-28 bg-black/10 dark:bg-white/10 rounded-xl animate-pulse" />
      </div>
    </div>
  );
}

/** Demo for preview — safe to delete */
export default function EVChargeUIDemo() {
  const [occupiedLeft, setOccupiedLeft] = useState(90);
  useEffect(() => {
    const id = setInterval(() => setOccupiedLeft((v) => (v <= 0 ? 0 : v - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen bg-[hsl(var(--bg))] text-[hsl(var(--fg))] p-6">
      <DesignTokens />

      <div className="mx-auto max-w-6xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <StationCard
          name="Public Station 1"
          status="free"
          nextText="Available until 14:30"
          lastUpdatedText="Last updated 2m ago"
          primaryLabel="Mark Occupied"
          onPrimary={() => alert("Mark Occupied")}
          showImageButton
          onViewImage={() => alert("Open image modal")}
          secondaryActions={[{ label: "Join Waitlist", onClick: () => alert("Join") }]}
        />

        <StationCard
          name="Public Station 2"
          status="occupied"
          personName="John Doe"
          remainingSeconds={occupiedLeft}
          lastUpdatedText="Live"
          primaryLabel="Mark Free"
          onPrimary={() => alert("Mark Free")}
          secondaryActions={[{ label: "Notify Next", onClick: () => alert("Notify") }]}
        />

        <StationCard
          name="Dudi Station"
          status="booking"
          nextText="Available until 16:00"
          confirmSeconds={300}
          onConfirmTurn={() => alert("Confirmed!")}
          primaryLabel="Cancel Booking"
          onPrimary={() => alert("Cancel")}
          secondaryActions={[{ label: "Available Dates", onClick: () => alert("Calendar") }]}
        />

        <StationCard
          name="Emanuel Station"
          status="maintenance"
          nextText="Under review"
          primaryLabel="Notify Admin"
          onPrimary={() => alert("Admin notified")}
        />

        <SkeletonCard />
      </div>
    </div>
  );
}
