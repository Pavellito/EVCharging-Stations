import React, { useEffect, useMemo, useState } from "react";

/**
 * EVChargeUI.jsx — EV-styled visual components (no business logic)
 * Exports:
 *  - DesignTokens, EVBackground, HeaderBar
 *  - StatusChip, Countdown, WaitlistRing
 *  - StationCard (visual shell)
 *  - default: EVChargeUIDemo (for /?ui-preview=1)
 */

function cn(...parts) { return parts.filter(Boolean).join(" "); }

export function DesignTokens({ brandHsl = "214 100% 47%", radius = "1rem" }) {
  return (
    <style>{`
      :root {
        --brand: ${brandHsl};
        --bg: 0 0% 100%;
        --fg: 224 10% 10%;
        --muted: 220 9% 46%;
        --card: 0 0% 100%;
        --card-border: 0 0% 90%;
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

function Dot({ className }) {
  return <span className={cn("inline-block h-2.5 w-2.5 rounded-full", className)} />;
}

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

export function StatusChip({ status = "free", label }) {
  const map = {
    free:        { bg: "bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300", dot: "bg-emerald-500 animate-pulse", text: label || "Free",       icon: null },
    occupied:    { bg: "bg-amber-600/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",       dot: "bg-amber-500",                    text: label || "Occupied", icon: <IconClock className="opacity-90" /> },
    maintenance: { bg: "bg-zinc-600/15 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300",           dot: "bg-zinc-400",                     text: label || "Maintenance", icon: <IconWrench className="opacity-90" /> },
    booking:     { bg: "bg-sky-600/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",               dot: "bg-sky-500",                       text: label || "Booked",    icon: <IconCalendar className="opacity-90" /> },
  };
  const s = map[status] || map.free;
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium border", s.bg, "border-black/5")}>
      <Dot className={s.dot} />
      {s.icon}
      <span>{s.text}</span>
    </span>
  );
}

function formatRemaining(sec) {
  if (sec == null) return "";
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

export function Countdown({ initialSeconds = 0, onDone, className, ariaLabel }) {
  const [sec, setSec] = useState(Math.max(0, Math.floor(initialSeconds)));
  useEffect(() => { setSec(Math.max(0, Math.floor(initialSeconds))); }, [initialSeconds]);
  useEffect(() => { if (sec <= 0) return; const id = setInterval(() => setSec(v => v <= 1 ? 0 : v - 1), 1000); return () => clearInterval(id); }, [sec]);
  useEffect(() => { if (sec === 0 && typeof onDone === "function") onDone(); }, [sec, onDone]);
  return <span aria-live="polite" aria-label={ariaLabel} className={cn("tabular-nums", className)}>{formatRemaining(sec)}</span>;
}

export function WaitlistRing({ initialSeconds = 0, totalSeconds, className, size = 40, onDone }) {
  const [sec, setSec] = useState(Math.max(0, Math.floor(initialSeconds)));
  const total = Math.max(totalSeconds || initialSeconds || 1, 1);
  const pct = Math.max(0, Math.min(1, sec / total));
  useEffect(() => setSec(Math.max(0, Math.floor(initialSeconds))), [initialSeconds]);
  useEffect(() => { if (sec <= 0) return; const id = setInterval(() => setSec(v => v <= 1 ? 0 : v - 1), 1000); return () => clearInterval(id); }, [sec]);
  useEffect(() => { if (sec === 0 && onDone) onDone(); }, [sec, onDone]);
  const style = { width: size, height: size, backgroundImage: `conic-gradient(hsl(var(--brand)) ${pct * 360}deg, hsl(var(--muted)) 0)` };
  return (
    <div className={cn("relative inline-grid place-items-center rounded-full", className)} style={style}>
      <div className="absolute rounded-full" style={{ width: size - 8, height: size - 8, backgroundColor: "hsl(var(--card))" }} />
      <span className="relative text-xs font-semibold tabular-nums" style={{ color: "hsl(var(--fg))" }}>{Math.ceil(sec/60)}m</span>
    </div>
  );
}

function Button({ variant = "primary", className, children, ...rest }) {
  const base = "px-4 py-2 rounded-xl font-medium transition active:scale-[.98]";
  const styles = {
    primary: "bg-[hsl(var(--brand))] text-white shadow hover:opacity-90",
    outline: "border border-[hsl(var(--card-border))] bg-transparent hover:bg-[hsl(var(--muted-bg))]",
    ghost: "text-[hsl(var(--fg))] hover:bg-[hsl(var(--muted-bg))]",
    danger: "bg-red-600 text-white hover:opacity-90",
  };
  return <button className={cn(base, styles[variant] || styles.primary, className)} {...rest}>{children}</button>;
}

export function StationCard({
  name,
  status = "free",
  nextText,
  lastUpdatedText,
  personName,
  remainingSeconds,
  confirmSeconds,
  onConfirmTurn,
  showImageButton,
  onViewImage,
  primaryLabel,
  onPrimary,
  secondaryActions = [],
  className,
  ariaLive = true,
}) {
  const sChip = useMemo(() => <StatusChip status={status} />, [status]);
  return (
    <div className={cn("rounded-2xl bg-white/80 dark:bg-zinc-900/70 backdrop-blur shadow-sm border border-black/5", className)}>
      <div className="flex items-center justify-between p-4 border-b border-black/5">
        <div className="text-base font-semibold text-[hsl(var(--fg))]">{name}</div>
        <div>{sChip}</div>
      </div>

      <div className="p-4 space-y-2 text-sm">
        {status === "occupied" && (
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <span className="inline-block"><IconClock /></span>
            <span className="font-medium">Remaining</span>
            <Countdown initialSeconds={remainingSeconds || 0} />
            {personName && <span className="text-zinc-500 dark:text-zinc-400">• {personName}</span>}
          </div>
        )}
        {status === "free" && nextText && (
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <span className="inline-block"><IconCheck /></span>
            <span className="font-medium">{nextText}</span>
          </div>
        )}
        {status === "booking" && nextText && (
          <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300">
            <span className="inline-block"><IconCalendar /></span>
            <span className="font-medium">{nextText}</span>
          </div>
        )}
        {lastUpdatedText && (
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{lastUpdatedText}</div>
        )}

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

      <div className="p-4 flex flex-wrap gap-2">
        {primaryLabel && (<Button onClick={onPrimary}>{primaryLabel}</Button>)}
        {showImageButton && (<Button variant="outline" onClick={onViewImage}>View Image</Button>)}
        {secondaryActions?.slice(0, 3).map((a, i) => (<Button key={i} variant="outline" onClick={a.onClick}>{a.label}</Button>))}
      </div>

      {ariaLive && (
        <span className="sr-only" aria-live="polite">
          Station {name} status {status} {remainingSeconds ? `with ${formatRemaining(remainingSeconds)} remaining` : ""}
        </span>
      )}
    </div>
  );
}

/** EV-themed background + header **/
export function EVBackground({ children, backgroundUrl, intensity = 0.55, showGrid = true }) {
  return (
    <div className="relative min-h-screen">
      {backgroundUrl && (
        <img src={backgroundUrl} alt="bg" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0" style={{
        background:
          "radial-gradient(1200px 600px at 20% 0%, hsla(213, 100%, 60%, 0.35), transparent)," +
          "radial-gradient(1000px 500px at 80% 100%, hsla(160, 100%, 40%, 0.25), transparent)",
        opacity: intensity,
      }}/>
      {showGrid && (
        <div className="absolute inset-0 opacity-20" style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,.04) 1px, transparent 1px)," +
            "linear-gradient(to bottom, rgba(255,255,255,.04) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}/>
      )}
      <div className="relative">{children}</div>
    </div>
  );
}

export function HeaderBar({ logoUrl = "/logo.jpeg", title = "EV Charging Stations", right }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <div className="rounded-2xl border border-black/5 bg-white/80 dark:bg-zinc-900/70 backdrop-blur shadow-sm">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            {logoUrl && <img src={logoUrl} alt="logo" className="h-10 w-10 rounded" />}
            <h1 className="text-lg font-semibold text-[hsl(var(--fg))]">{title}</h1>
          </div>
          <div className="flex items-center gap-2">{right}</div>
        </div>
      </div>
    </div>
  );
}

/** Demo preview **/
export default function EVChargeUIDemo() {
  const [occupiedLeft, setOccupiedLeft] = useState(90);
  useEffect(() => { const id = setInterval(() => setOccupiedLeft(v => v <= 0 ? 0 : v - 1), 1000); return () => clearInterval(id); }, []);

  return (
    <EVBackground>
      <DesignTokens />
      <HeaderBar />
      <div className="mx-auto max-w-6xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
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
      </div>
    </EVBackground>
  );
}
