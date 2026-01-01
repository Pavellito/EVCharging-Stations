import React, { useEffect, useState } from "react";
import StationCard from "./components/StationCard";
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

  // Reload page occasionally (if you want to keep this legacy logic)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") window.location.reload();
    }, 300000); // Changed to 5min to be less annoying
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

  // Modern Gradient Background
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-blue-50 to-white text-gray-800 font-sans">

      {/* Name Entry Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in">
          <div className="p-8 rounded-3xl shadow-2xl bg-white w-96 transform transition-all">
            <h2 className="text-2xl font-bold mb-6 text-gray-900">Welcome to EV Charging</h2>
            <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
              <input
                type="text"
                placeholder="Enter your name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="border border-gray-300 p-3 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                required
              />
              <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-3 rounded-xl font-bold shadow-lg transition-transform active:scale-95">
                Start Charging
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.jpeg" alt="EV Charging" className="h-8 w-8 rounded-md" />
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600">
              EV Charging
            </h1>
          </div>
          <button
            onClick={resetAllStations}
            className="text-xs text-red-500 hover:text-red-700 font-medium px-3 py-1 rounded-lg hover:bg-red-50 transition-colors"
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
            className="ml-2 text-xs text-blue-500 hover:text-blue-700 font-medium px-3 py-1 rounded-lg hover:bg-blue-50 transition-colors"
          >
            Test Push
          </button>
        </div>
      </header>
      <ToastContainer />

      {/* Main Grid */}
      <main className="max-w-7xl mx-auto p-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
          {stations.map((station) => (
            <div key={station.id} className="h-full">
              <StationCard station={station} user={user} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default App;
