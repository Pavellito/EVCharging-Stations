import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, deleteField } from "firebase/firestore";
import { db } from "../firebase";
import { toast } from "sonner";

const TABS = ["Stations", "Broadcast", "Add Station"];

export const AdminPanel = ({ isOpen, onClose }) => {
  const [authed, setAuthed] = useState(false);
  const [pwd, setPwd]       = useState("");
  const [tab, setTab]       = useState("Stations");
  const [stations, setStations] = useState([]);
  const [busy, setBusy]     = useState(false);
  const [broadcastText, setBroadcastText] = useState("");
  const [newStation, setNewStation] = useState({ name: "", id: "" });

  const refresh = async () => {
    const snap = await getDocs(collection(db, "stations"));
    setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || "").localeCompare(b.name || "")));
    // Load broadcast
    try {
      const bcastSnap = await getDocs(collection(db, "config"));
      const b = bcastSnap.docs.find((d) => d.id === "broadcast");
      setBroadcastText(b?.data()?.message || "");
    } catch {}
  };

  useEffect(() => { if (authed) refresh(); }, [authed]);

  if (!isOpen) return null;

  // ── Auth gate ────────────────────────────────────────────────────────────
  if (!authed) {
    return (
      <AnimatePresence>
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-2xl"
          >
            <h2 className="text-xl font-bold text-white mb-2">🔐 Admin Access</h2>
            <p className="text-xs text-slate-400 mb-4">Enter admin password</p>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (pwd === import.meta.env.VITE_ADMIN_PASSWORD) {
                setAuthed(true);
              } else {
                toast.error("Wrong password");
                setPwd("");
              }
            }}>
              <input
                type="password"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                autoFocus
                className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                placeholder="Password"
              />
              <div className="flex gap-2 mt-4">
                <button type="button" onClick={onClose} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium">Cancel</button>
                <button type="submit" className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold">Unlock</button>
              </div>
            </form>
          </motion.div>
        </div>
      </AnimatePresence>
    );
  }

  // ── Actions ──────────────────────────────────────────────────────────────
  const resetStation = async (id) => {
    setBusy(true);
    await updateDoc(doc(db, "stations", id), {
      status: "Free", user: "", timestamp: null, duration: null,
      booking: null, waitingList: [], comingSoonNotified: false, escalationLevel: 0,
    });
    toast.success("Station reset");
    await refresh();
    setBusy(false);
  };

  const resetAll = async () => {
    if (!window.confirm("Reset ALL stations to Free?")) return;
    setBusy(true);
    await Promise.all(stations.map((s) =>
      updateDoc(doc(db, "stations", s.id), {
        status: "Free", user: "", timestamp: null, duration: null,
        booking: null, waitingList: [], comingSoonNotified: false, escalationLevel: 0,
      })
    ));
    toast.success(`Reset ${stations.length} stations`);
    await refresh();
    setBusy(false);
  };

  const toggleMaintenance = async (s) => {
    const isMaint = s.status === "Maintenance";
    await updateDoc(doc(db, "stations", s.id), {
      status: isMaint ? "Free" : "Maintenance",
      user: "", timestamp: null, duration: null,
    });
    toast.success(isMaint ? `${s.name} back online` : `${s.name} marked maintenance`);
    await refresh();
  };

  const removeStation = async (s) => {
    if (!window.confirm(`Delete ${s.name}? This cannot be undone.`)) return;
    await deleteDoc(doc(db, "stations", s.id));
    toast.success(`Deleted ${s.name}`);
    await refresh();
  };

  const addStation = async () => {
    const id   = (newStation.id || "").trim();
    const name = (newStation.name || "").trim();
    if (!id || !name) { toast.error("ID and name required"); return; }
    setBusy(true);
    await setDoc(doc(db, "stations", id), {
      name, status: "Free", user: "", waitingList: [], bookings: [], createdAt: Date.now(),
    });
    toast.success(`Added ${name}`);
    setNewStation({ name: "", id: "" });
    setTab("Stations");
    await refresh();
    setBusy(false);
  };

  const saveBroadcast = async () => {
    const trimmed = broadcastText.trim();
    if (!trimmed) {
      await setDoc(doc(db, "config", "broadcast"), { message: "", updatedAt: Date.now() });
      toast.success("Broadcast cleared");
    } else {
      await setDoc(doc(db, "config", "broadcast"), { message: trimmed, updatedAt: Date.now() });
      toast.success("Broadcast posted to everyone");
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="flex justify-between items-center px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-red-50 to-orange-50">
            <div>
              <h2 className="text-lg font-bold text-slate-800">⚙️ Admin Panel</h2>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{stations.length} stations</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition">
              <svg className="w-5 h-5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-slate-100 bg-slate-50">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${tab === t
                  ? "text-red-600 border-b-2 border-red-600 bg-white"
                  : "text-slate-500 hover:text-slate-700"}`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {tab === "Stations" && (
              <>
                <div className="flex justify-end mb-3">
                  <button onClick={resetAll} disabled={busy}
                    className="text-xs font-bold text-white bg-red-600 hover:bg-red-500 disabled:opacity-50 px-3 py-1.5 rounded-lg">
                    Reset all
                  </button>
                </div>
                <div className="space-y-2">
                  {stations.map((s) => (
                    <div key={s.id} className="flex items-center gap-3 border border-slate-100 rounded-xl p-3 hover:bg-slate-50">
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-800 truncate">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className={`font-bold ${s.status === "Free" ? "text-emerald-600" : s.status === "Occupied" ? "text-red-600" : s.status === "Maintenance" ? "text-amber-600" : "text-blue-600"}`}>
                            {s.status || "—"}
                          </span>
                          {s.user ? ` · ${s.user}` : ""}
                          {Array.isArray(s.waitingList) && s.waitingList.length > 0 ? ` · ${s.waitingList.length} waiting` : ""}
                        </div>
                      </div>
                      <button onClick={() => resetStation(s.id)} className="text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded">Reset</button>
                      <button onClick={() => toggleMaintenance(s)} className={`text-[11px] font-bold px-2 py-1 rounded ${s.status === "Maintenance" ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100" : "text-amber-700 bg-amber-50 hover:bg-amber-100"}`}>
                        {s.status === "Maintenance" ? "Online" : "Maint."}
                      </button>
                      <button onClick={() => removeStation(s)} className="text-[11px] font-bold text-red-600 bg-red-50 hover:bg-red-100 px-2 py-1 rounded">Delete</button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === "Broadcast" && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">Banner message</label>
                <textarea
                  value={broadcastText}
                  onChange={(e) => setBroadcastText(e.target.value)}
                  rows={4}
                  placeholder="e.g. Station 3 cable damaged — please use 2 or 4 today"
                  className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-sm"
                />
                <p className="text-[10px] text-slate-400 mt-1">Shows as a banner at the top of the app for all users. Clear to remove.</p>
                <button onClick={saveBroadcast} className="mt-3 w-full py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold">
                  {broadcastText.trim() ? "Publish broadcast" : "Clear broadcast"}
                </button>
              </div>
            )}

            {tab === "Add Station" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">Station ID (Firestore doc)</label>
                  <input
                    value={newStation.id}
                    onChange={(e) => setNewStation((p) => ({ ...p, id: e.target.value }))}
                    placeholder="e.g. Station28"
                    className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">Display name</label>
                  <input
                    value={newStation.name}
                    onChange={(e) => setNewStation((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Station28"
                    className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                </div>
                <button onClick={addStation} disabled={busy}
                  className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg font-bold">
                  Add station
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
