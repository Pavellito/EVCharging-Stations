import React, { useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { collection, onSnapshot, doc, setDoc, getDocs, getDoc, updateDoc, query, where, orderBy, limit } from "firebase/firestore";
import { isDemoMode, demoStations } from "./devFixtures";
import { db } from "./firebase";
import { initPush } from "./pushClient";
import StationCard from "./components/StationCard";
import { AnalyticsModal }   from "./components/AnalyticsModal";
import { MapModal }         from "./components/MapModal";
import { NotificationDrawer } from "./components/NotificationDrawer";
import { ProfileSettings }  from "./components/ProfileSettings";
import { AdminPanel }       from "./components/AdminPanel";
import { InstallPrompt }    from "./components/InstallPrompt";
import { OnboardingTour }   from "./components/OnboardingTour";
import PushDebug            from "./components/PushDebug";
import { useI18n }          from "./i18n";
import { usePullToRefresh } from "./hooks/usePullToRefresh";
import { useNotifications } from "./hooks/useNotifications";
import "./App.css";

const App = () => {
  const { t, lang, setLang } = useI18n();
  const [stations,       setStations]       = useState([]);
  const [user,           setUser]           = useState({ name: "" });
  const [showForm,       setShowForm]       = useState(false);
  const [showAnalytics,  setShowAnalytics]  = useState(false);
  const [showMap,        setShowMap]        = useState(false);
  const [showNotifs,     setShowNotifs]     = useState(false);
  const [showProfile,    setShowProfile]    = useState(false);
  const [showAdmin,      setShowAdmin]      = useState(false);
  const [broadcast,      setBroadcast]      = useState("");
  const [formData,       setFormData]       = useState({ name: "" });
  const [avgSessionMin,  setAvgSessionMin]  = useState(60); // rolling avg for wait predictions

  const refresh = async () => {
    try {
      const snap = await getDocs(collection(db, "stations"));
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch {}
  };
  const { distance: pullDist, refreshing, ready: pullReady, threshold: pullThreshold } = usePullToRefresh(refresh);

  // In-app notifications
  const { notifications, unreadCount, markAllRead, markRead } = useNotifications(user?.name);

  // ── Bootstrap user from localStorage ────────────────────────────────────
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("userCredentials") || "{}");
    if (saved?.name) setUser(saved);
    else setShowForm(true);
  }, []);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const cleanName = (formData.name || "").trim();
    if (!cleanName) return;

    // Case-insensitive lookup to avoid creating duplicates of existing users
    // (e.g. "SALAH", "Salah" and "salah" all resolve to the canonical doc).
    let canonical = cleanName;
    try {
      const snap = await getDocs(collection(db, "users"));
      const match = snap.docs.find((d) => (d.id || "").toLowerCase() === cleanName.toLowerCase());
      if (match) canonical = match.id;
    } catch { /* fall back to cleanName */ }

    const userData = { name: canonical };
    setUser(userData);
    localStorage.setItem("userCredentials", JSON.stringify(userData));
    setShowForm(false);
    await setDoc(doc(db, "users", canonical), { name: canonical, joinedAt: Date.now(), dailyDigest: true }, { merge: true });
    toast.success(t("app.welcomeToast", { name: canonical }));
  };

  // ── Real-time station feed ───────────────────────────────────────────────
  useEffect(() => {
    // Dev-only: ?demo=1 renders fixture stations covering every card state,
    // so UI work does not need a dev server pointed at production Firestore.
    if (isDemoMode()) {
      setStations(demoStations());
      return;
    }
    const unsub = onSnapshot(collection(db, "stations"), (snap) => {
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  // ── Sync avatar from user profile doc ───────────────────────────────────
  useEffect(() => {
    if (!user?.name) return;
    const unsub = onSnapshot(doc(db, "users", user.name), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      setUser((prev) => ({
        ...prev,
        avatarEmoji: d.avatarEmoji || "",
        avatarColor: d.avatarColor || "",
      }));
    });
    return () => unsub();
  }, [user?.name]);

  // ── Real-time broadcast banner feed ─────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "config", "broadcast"), (snap) => {
      setBroadcast(snap.exists() ? (snap.data()?.message || "") : "");
    });
    return () => unsub();
  }, []);

  // ── Client-side cron fallback ───────────────────────────────────────────
  // GitHub Actions scheduled triggers can be skipped during peak load. If
  // someone opens the app within the expected fire window on a workday,
  // poke the function ourselves. The server-side idempotency check
  // (config/cron-state in Firestore) ensures only ONE push goes out per
  // day no matter how many clients trigger it.
  useEffect(() => {
    if (!user?.name) return;

    const hour = parseInt(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem", hour: "numeric", hour12: false }),
      10
    );
    const weekday = new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem", weekday: "short" });
    const isIsraelWorkday = ["Sun", "Mon", "Tue", "Wed", "Thu"].includes(weekday);
    if (!isIsraelWorkday) return;

    // Wider windows than the GH Actions cron — the server-side date-based
    // dedup ensures only ONE push per day no matter how many clients trigger
    // it. So safe to fire whenever someone opens the app in a reasonable
    // morning/afternoon window.
    const targets = [];
    if (hour >= 8  && hour < 12) targets.push("morning-digest");
    if (hour >= 17 && hour < 23) targets.push("daily-reset");
    if (targets.length === 0) return;

    // Random 2–7s delay so concurrent clients don't all stampede the function
    // at the same millisecond. First one wins via the Firestore dedup; the
    // others see "already fired" and no-op.
    const jitter = 2000 + Math.random() * 5000;
    targets.forEach((fn) => {
      setTimeout(() => {
        fetch(`/.netlify/functions/${fn}`, { method: "POST" })
          .then((r) => r.json())
          .then((data) => {
            if (data.skipped) console.log(`[cron-fallback] ${fn}: already fired today`);
            else              console.log(`[cron-fallback] ${fn}: fired`, data);
          })
          .catch(() => { /* silent */ });
      }, jitter);
    });
  }, [user?.name]);

  // ── Fetch rolling avg session duration for wait predictions ─────────────
  useEffect(() => {
    (async () => {
      try {
        const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const q = query(
          collection(db, "sessions"),
          where("startedAt", ">=", since),
          orderBy("startedAt", "desc"),
          limit(500)
        );
        const snap = await getDocs(q);
        let total = 0, count = 0;
        snap.docs.forEach((d) => {
          const m = d.data().durationMinutes;
          if (m && m > 0) { total += m; count++; }
        });
        if (count > 0) setAvgSessionMin(Math.round(total / count));
      } catch (e) { /* keep default */ }
    })();
  }, []);

  // ── Init push notifications ──────────────────────────────────────────────
  // Non-interactive: refreshes the token for users who already granted
  // permission, and records why the rest have none. It must never prompt from
  // here — an auto-prompt cannot succeed in Firefox or Safari (no user
  // gesture) and pushes Chrome into quiet mode after a couple of dismissals,
  // which is how users ended up permanently unable to enable it.
  useEffect(() => {
    if (!user?.name) return;
    initPush({ interactive: false }).catch(console.error);
  }, [user?.name]);

  // ── Derived stats for header ─────────────────────────────────────────────
  const freeCount     = stations.filter((s) => s.status === "Free").length;
  const occupiedCount = stations.filter((s) => s.status === "Occupied").length;

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-slate-800 font-sans selection:bg-emerald-400/30 relative overflow-x-hidden">
      {/* Background.
          The dark EV photo is gone. Cards need contrast to read as objects,
          and dark cards on a dark photo had none — everything merged. This is
          a quiet light ground with two soft colour washes so it is not a flat
          grey slab, and the cards sit clearly on top of it. */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute inset-0 bg-[#F4F6F8]" />
        <div className="absolute -top-40 -left-32 w-[46rem] h-[46rem] rounded-full bg-emerald-300/25 blur-[130px]" />
        <div className="absolute -bottom-52 -right-32 w-[42rem] h-[42rem] rounded-full bg-sky-300/25 blur-[130px]" />
      </div>

      {/* Sonner toasts */}
      <Toaster position="top-right" richColors closeButton />

      {/* ── Name Entry Modal ─────────────────────────────────────────────── */}
      {showForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50">
          <div className="p-8 rounded-3xl shadow-2xl bg-white border border-slate-200 w-96">
            <h2 className="text-2xl font-bold mb-2 text-slate-900 text-center">{t("app.welcome")}</h2>
            <p className="text-slate-500 text-sm text-center mb-6">{t("app.enterName")}</p>
            <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
              <input
                type="text"
                placeholder={t("app.yourName")}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="bg-slate-50 border border-slate-300 text-slate-900 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder-slate-400"
                required
                autoFocus
              />
              <button
                type="submit"
                className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white px-4 py-3 rounded-xl font-bold shadow-lg transition-all hover:scale-[1.02] active:scale-95"
              >
                {t("app.startCharging")}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_1px_3px_rgba(15,32,45,0.06)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo + title */}
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo.jpeg" alt="EV Charging" className="h-8 w-8 rounded-lg ring-1 ring-slate-200 flex-shrink-0" />
            <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-emerald-600 to-sky-600 truncate">
              EV Charging
            </h1>
          </div>

          {/* Station pill counters */}
          <div className="hidden sm:flex items-center gap-2 text-xs font-bold">
            <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
              {t("header.free", { n: freeCount })}
            </span>
            <span className="flex items-center gap-1 bg-sky-50 text-sky-700 px-2.5 py-1 rounded-full border border-sky-200">
              <span className="w-1.5 h-1.5 bg-sky-500 rounded-full animate-pulse" />
              {t("header.inUse", { n: occupiedCount })}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* Map */}
            <button
              onClick={() => setShowMap(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-600 text-sm font-medium"
              title="Parking Map"
            >
              <span>🗺️</span>
              <span className="hidden sm:inline">{t("header.map")}</span>
            </button>

            {/* Stats */}
            <button
              onClick={() => setShowAnalytics(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-600 text-sm font-medium"
              title="My Stats"
            >
              <span>📊</span>
              <span className="hidden sm:inline">{t("header.stats")}</span>
            </button>

            {/* Notification bell */}
            <button
              onClick={() => setShowNotifs((v) => !v)}
              className="relative flex items-center justify-center w-9 h-9 bg-slate-100 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-600"
              title="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-blue-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {/* Profile avatar */}
            <button
              onClick={() => setShowProfile(true)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-md ring-2 ring-white/10 hover:ring-white/30 transition-all flex-shrink-0"
              style={{
                background: user?.avatarColor
                  ? user.avatarColor
                  : "linear-gradient(to bottom right, rgb(59 130 246), rgb(29 78 216))"
              }}
              title="Profile Settings"
            >
              {user?.avatarEmoji || (user?.name ? user.name.charAt(0).toUpperCase() : '?')}
            </button>

            <div className="w-px h-4 bg-white/10 mx-1" />

            {/* Language toggle */}
            <button
              onClick={() => setLang(lang === "en" ? "he" : "en")}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              title={lang === "en" ? "Switch to Hebrew" : "Switch to English"}
            >
              {lang === "en" ? "עב" : "EN"}
            </button>

            {/* Admin */}
            <button
              onClick={() => setShowAdmin(true)}
              className="text-xs text-red-600 hover:text-red-700 font-medium px-2 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              title="Admin panel"
            >
              {t("header.admin")}
            </button>
          </div>
        </div>
      </header>

      {/* ── Pull-to-refresh indicator ────────────────────────────────────── */}
      {(pullDist > 0 || refreshing) && (
        <div
          className="fixed top-16 left-0 right-0 z-30 flex items-center justify-center pointer-events-none transition-opacity"
          style={{ height: Math.min(pullDist, 80), opacity: Math.min(1, pullDist / pullThreshold) }}
        >
          <div className="bg-slate-900 text-white rounded-full px-3 py-1.5 text-xs font-bold shadow-lg flex items-center gap-2">
            <span
              className={refreshing ? "inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" : "inline-block"}
              style={!refreshing ? { transform: `rotate(${Math.min(180, (pullDist / pullThreshold) * 180)}deg)`, transition: "transform 0.1s" } : {}}
            >
              {!refreshing && "↓"}
            </span>
            <span>{refreshing ? t("ptr.refreshing") : pullReady ? t("ptr.release") : t("ptr.pull")}</span>
          </div>
        </div>
      )}

      {/* ── Broadcast banner ─────────────────────────────────────────────── */}
      {broadcast && (
        <div className="relative z-30 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm font-medium px-4 py-2 text-center shadow-md">
          <span className="mr-1">📢</span>{broadcast}
        </div>
      )}

      {/* ── Station Grid ─────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 relative z-10">
        {stations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-slate-500">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-sm font-medium">{t("header.loading")}</p>
          </div>
        ) : (
          // items-start so a quiet card can actually be short. Under the
          // default stretch, every card in a row inherits the tallest one's
          // height and collapsing the quiet ones buys nothing.
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-start">
            {stations.map((station) => (
              <StationCard key={station.id} station={station} user={user} avgSessionMin={avgSessionMin} />
            ))}
          </div>
        )}
      </main>

      {/* ── Modals & Overlays ────────────────────────────────────────────── */}
      <AnalyticsModal
        isOpen={showAnalytics}
        onClose={() => setShowAnalytics(false)}
        user={user}
      />
      <MapModal
        isOpen={showMap}
        onClose={() => setShowMap(false)}
        stations={stations}
      />
      <NotificationDrawer
        isOpen={showNotifs}
        onClose={() => setShowNotifs(false)}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkAllRead={markAllRead}
        onMarkRead={markRead}
      />
      <ProfileSettings
        isOpen={showProfile}
        onClose={() => setShowProfile(false)}
        user={user}
      />
      <AdminPanel isOpen={showAdmin} onClose={() => setShowAdmin(false)} />
      <InstallPrompt />
      <OnboardingTour enabled={!!user?.name && !showForm} />
      <PushDebug user={user} />
    </div>
  );
};

export default App;
