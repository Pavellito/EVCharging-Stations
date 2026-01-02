import React, { useEffect, useState } from "react";
import StationCard from "./components/StationCard";
import { AnalyticsModal } from "./components/AnalyticsModal";
import { MapModal } from "./components/MapModal";
import { db } from "./firebase";
import { collection, onSnapshot, doc, setDoc, getDocs, updateDoc } from "firebase/firestore";
import "./App.css";
import { initPush } from "./pushClient";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const App = () => {
  const [stations, setStations] = useState([]);
  const [user, setUser] = useState({ name: "" });
  const [showForm, setShowForm] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [formData, setFormData] = useState({ name: "" });

  useEffect(() => {
    const savedUser = JSON.parse(localStorage.getItem("userCredentials") || "{}");
    if (savedUser?.name) setUser(savedUser); else setShowForm(true);
  }, []);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const cleanName = (formData.name || "").trim();
    if (!cleanName) return alert("Please enter your name");
    const userData = { name: cleanName };
    setUser(userData);
    localStorage.setItem("userCredentials", JSON.stringify(userData));
    setShowForm(false);
    await setDoc(doc(db, "users", cleanName), { name: cleanName, joinedAt: Date.now() });
  };

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "stations"), (snapshot) => {
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setStations(data);
    });
    return () => unsub();
  }, []);

  // Reload page every 60s as requested
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") window.location.reload();
    }, 60000); // 60 seconds auto-refresh
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user?.name) return;
    initPush(["station:public-1", "station:public-2"]).catch(console.error);
  }, [user?.name]);

  const resetAllStations = async () => {
    const password = prompt("Enter admin password to reset all stations:");
    if (password !== "P@shka873006@") return alert("Incorrect password. Reset cancelled.");
    const snapshot = await getDocs(collection(db, "stations"));
    const ops = snapshot.docs.map((docSnap) =>
      updateDoc(doc(db, "stations", docSnap.id), {
        status: "Free", user: "", userEmail: "", timestamp: null, duration: null, booking: null, waitingList: [],
      })
    );
    await Promise.all(ops);
    alert("All stations have been reset to Free.");
  };

  // Modern Tech Background with Dot Matrix
  return (
    <div className="min-h-screen bg-slate-950 text-slate-800 font-sans selection:bg-blue-500/30 relative overflow-x-hidden">
      {/* Abstract Tech Background */}
      <div className="fixed inset-0 z-0 pointer-events-none bg-slate-950">
        {/* Deep Atmospheric Base */}
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-[#0a0f1e] to-[#05080f]"></div>

        {/* Cyber Grid - Floor */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-20"></div>

        {/* Dynamic Energy Orbs */}
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-blue-600/20 rounded-full blur-[120px] mix-blend-screen animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-cyan-500/10 rounded-full blur-[100px] mix-blend-screen"></div>

        {/* Speed Lines / Rays */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[200%] h-full bg-[conic-gradient(from_0deg,transparent_0deg,transparent_150deg,rgba(56,189,248,0.03)_180deg,transparent_210deg,transparent_360deg)] opacity-50"></div>
        </div>
      </div>

      {/* Name Entry Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 animate-in fade-in duration-300">
          <div className="p-8 rounded-3xl shadow-2xl bg-slate-900/90 border border-white/10 w-96 transform transition-all">
            <h2 className="text-2xl font-bold mb-6 text-white text-center">Welcome to EV Charging</h2>
            <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
              <input
                type="text"
                placeholder="Enter your name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="bg-slate-800 border border-slate-700 text-white p-3 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder-slate-500 transition-all"
                required
              />
              <button type="submit" className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white px-4 py-3 rounded-xl font-bold shadow-lg shadow-blue-900/20 transition-all hover:scale-[1.02] active:scale-95">
                Start Charging
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-white/5 shadow-lg shadow-black/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.jpeg" alt="EV Charging" className="h-8 w-8 rounded-lg shadow-md ring-1 ring-white/10" />
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
              EV Charging
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {/* New Pro Features */}
            <button
              onClick={() => setShowAnalytics(true)}
              className="text-xs text-slate-300 hover:text-white font-medium flex items-center gap-1 transition-colors"
            >
              <span className="text-base">📊</span> <span className="hidden sm:inline">Stats</span>
            </button>
            <button
              onClick={() => setShowMap(true)}
              className="text-xs text-slate-300 hover:text-white font-medium flex items-center gap-1 transition-colors"
            >
              <span className="text-base">🗺️</span> <span className="hidden sm:inline">Map</span>
            </button>
            <div className="h-4 w-px bg-white/10 mx-1"></div>

            <button
              onClick={resetAllStations}
              className="text-xs text-red-400 hover:text-red-300 font-medium px-3 py-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
            >
              Reset All
            </button>
            <button
              onClick={() => {
                Notification.requestPermission().then(perm => {
                  if (perm === 'granted') new Notification("Test", { body: "If you see this, notifications work!" });
                  else alert("Notifications not granted");
                });
              }}
              className="text-xs text-blue-400 hover:text-blue-300 font-medium px-3 py-1.5 rounded-lg hover:bg-blue-500/10 transition-colors"
            >
              Test Push
            </button>
          </div>
        </div>
      </header>
      <ToastContainer theme="dark" />

      {/* Main Grid */}
      <main className="max-w-7xl mx-auto p-6 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {stations.map((station) => (
            <div key={station.id} className="h-full">
              <StationCard station={station} user={user} />
            </div>
          ))}
        </div>
      </main>

      {/* Modals */}
      <AnalyticsModal isOpen={showAnalytics} onClose={() => setShowAnalytics(false)} user={user} />
      <MapModal isOpen={showMap} onClose={() => setShowMap(false)} />
    </div>
  );
};

export default App;
