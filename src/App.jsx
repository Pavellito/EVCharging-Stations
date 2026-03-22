import React, { useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { collection, onSnapshot, doc, setDoc, getDocs, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { initPush } from "./pushClient";
import StationCard from "./components/StationCard";
import { AnalyticsModal }   from "./components/AnalyticsModal";
import { MapModal }         from "./components/MapModal";
import { NotificationDrawer } from "./components/NotificationDrawer";
import { ProfileSettings }  from "./components/ProfileSettings";
import PushDebug            from "./components/PushDebug";
import { useNotifications } from "./hooks/useNotifications";
import "./App.css";

const App = () => {
  const [stations,       setStations]       = useState([]);
  const [user,           setUser]           = useState({ name: "" });
  const [showForm,       setShowForm]       = useState(false);
  const [showAnalytics,  setShowAnalytics]  = useState(false);
  const [showMap,        setShowMap]        = useState(false);
  const [showNotifs,     setShowNotifs]     = useState(false);
  const [showProfile,    setShowProfile]    = useState(false);
  const [formData,       setFormData]       = useState({ name: "" });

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
    const userData = { name: cleanName };
    setUser(userData);
    localStorage.setItem("userCredentials", JSON.stringify(userData));
    setShowForm(false);
    await setDoc(doc(db, "users", cleanName), { name: cleanName, joinedAt: Date.now() }, { merge: true });
    toast.success(`Welcome, ${cleanName}! 👋`);
  };

  // ── Real-time station feed ───────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "stations"), (snap) => {
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  // ── Init push notifications ──────────────────────────────────────────────
  useEffect(() => {
    if (!user?.name) return;
    initPush().catch(console.error);
  }, [user?.name]);

  // ── Admin reset ──────────────────────────────────────────────────────────
  const resetAllStations = async () => {
    const password = prompt("Enter admin password:");
    if (password !== import.meta.env.VITE_ADMIN_PASSWORD) {
      toast.error("Incorrect password.");
      return;
    }
    const snapshot = await getDocs(collection(db, "stations"));
    await Promise.all(
      snapshot.docs.map((docSnap) =>
        updateDoc(doc(db, "stations", docSnap.id), {
          status: "Free", user: "", timestamp: null, duration: null,
          booking: null, waitingList: [], comingSoonNotified: false,
        })
      )
    );
    toast.success("All stations reset to Free.");
  };

  // ── Derived stats for header ─────────────────────────────────────────────
  const freeCount     = stations.filter((s) => s.status === "Free").length;
  const occupiedCount = stations.filter((s) => s.status === "Occupied").length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-800 font-sans selection:bg-blue-500/30 relative overflow-x-hidden">
      {/* Background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img src="/assets/final_ev_bg.jpg" className="w-full h-full object-cover opacity-90" alt="" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-blue-950/30 mix-blend-multiply" />
      </div>

      {/* Sonner toasts */}
      <Toaster position="top-right" richColors closeButton />

      {/* ── Name Entry Modal ─────────────────────────────────────────────── */}
      {showForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50">
          <div className="p-8 rounded-3xl shadow-2xl bg-slate-900/90 border border-white/10 w-96">
            <h2 className="text-2xl font-bold mb-2 text-white text-center">Welcome to EV Charging</h2>
            <p className="text-slate-400 text-sm text-center mb-6">Enter your name to get started</p>
            <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
              <input
                type="text"
                placeholder="Your name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="bg-slate-800 border border-slate-700 text-white p-3 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder-slate-500"
                required
                autoFocus
              />
              <button
                type="submit"
                className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white px-4 py-3 rounded-xl font-bold shadow-lg transition-all hover:scale-[1.02] active:scale-95"
              >
                Start Charging
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-white/5 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo + title */}
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo.jpeg" alt="EV Charging" className="h-8 w-8 rounded-lg ring-1 ring-white/10 flex-shrink-0" />
            <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400 truncate">
              EV Charging
            </h1>
          </div>

          {/* Station pill counters */}
          <div className="hidden sm:flex items-center gap-2 text-xs font-bold">
            <span className="flex items-center gap-1 bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded-full border border-emerald-500/20">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
              {freeCount} Free
            </span>
            <span className="flex items-center gap-1 bg-red-500/10 text-red-400 px-2 py-1 rounded-full border border-red-500/20">
              <span className="w-1.5 h-1.5 bg-red-400 rounded-full animate-pulse" />
              {occupiedCount} In Use
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* Map */}
            <button
              onClick={() => setShowMap(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-300 text-sm font-medium"
              title="Parking Map"
            >
              <span>🗺️</span>
              <span className="hidden sm:inline">Map</span>
            </button>

            {/* Stats */}
            <button
              onClick={() => setShowAnalytics(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-300 text-sm font-medium"
              title="My Stats"
            >
              <span>📊</span>
              <span className="hidden sm:inline">Stats</span>
            </button>

            {/* Notification bell */}
            <button
              onClick={() => setShowNotifs((v) => !v)}
              className="relative flex items-center justify-center w-9 h-9 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg border border-slate-700/50 transition-all text-slate-300"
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
              className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-sm shadow-md ring-2 ring-white/10 hover:ring-white/30 transition-all flex-shrink-0"
              title="Profile Settings"
            >
              {user?.name ? user.name.charAt(0).toUpperCase() : '?'}
            </button>

            <div className="w-px h-4 bg-white/10 mx-1" />

            {/* Admin reset */}
            <button
              onClick={resetAllStations}
              className="text-xs text-red-400 hover:text-red-300 font-medium px-2 py-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* ── Station Grid ─────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 relative z-10">
        {stations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-slate-500">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-sm font-medium">Loading stations…</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {stations.map((station) => (
              <StationCard key={station.id} station={station} user={user} />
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
      <PushDebug user={user} />
    </div>
  );
};

export default App;
