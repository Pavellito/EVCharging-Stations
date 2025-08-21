import React, { useEffect, useState } from "react";
import StationCard from "./components/StationCard";
import { db, messaging } from "./firebase";
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  getDocs,
  updateDoc,
} from "firebase/firestore";
import { getToken, onMessage } from "firebase/messaging";
import "./App.css";

const App = () => {
  const [isDark, setIsDark] = useState(() => {
    return localStorage.getItem("theme") === "dark";
  });

    const [stations, setStations] = useState([]);
  const [user, setUser] = useState({ name: "" });
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: "" });

  useEffect(() => {
    const savedUser = JSON.parse(localStorage.getItem("userCredentials"));
    if (savedUser?.name) {
      setUser(savedUser);
    } else {
      setShowForm(true);
    }
  }, []);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      alert("Please enter your name");
      return;
    }

    const cleanName = formData.name.trim();
    const userData = { name: cleanName };
    setUser(userData);
    localStorage.setItem("userCredentials", JSON.stringify(userData));
    setShowForm(false);

    const userRef = doc(db, "users", cleanName);
    await setDoc(userRef, {
      name: cleanName,
      joinedAt: Date.now(),
    });
  };

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "stations"), (snapshot) => {
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setStations(data);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        window.location.reload();
      }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const requestNotificationPermission = async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission === "granted") {
          const token = await getToken(messaging);
          console.log("✅ FCM Token:", token);
        } else {
          console.warn("❌ Notifications denied by user");
        }
      } catch (err) {
        console.error("🔥 Error getting FCM token:", err);
      }
    };

    requestNotificationPermission();

    onMessage(messaging, (payload) => {
      const { title, body } = payload.notification;
      alert(`${title}: ${body}`);
    });
  }, []);

  const resetAllStations = async () => {
    const password = prompt("Enter admin password to reset all stations:");
    if (password !== "P@shka873006@") {
      alert("Incorrect password. Reset cancelled.");
      return;
    }

    const snapshot = await getDocs(collection(db, "stations"));
    const resetOps = snapshot.docs.map((docSnap) => {
      const docRef = doc(db, "stations", docSnap.id);
      return updateDoc(docRef, {
        status: "Free",
        user: "",
        userEmail: "",
        timestamp: null,
        duration: null,
        booking: null,
        waitingList: [],
      });
    });
    await Promise.all(resetOps);

    const refreshed = await getDocs(collection(db, "stations"));
    const updatedData = refreshed.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    setStations(updatedData);

    alert("All stations have been reset to Free.");
  };

  const appStyle = {
    backgroundImage: `url(${process.env.PUBLIC_URL + "/background.png"})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundAttachment: "fixed",
    minHeight: "100vh",
    width: "100%",
  };

  return (
    <div style={appStyle}>
            {showForm && (
        <div className="fixed top-0 left-0 w-full h-full bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className=" p-6 rounded-xl shadow-xl w-96">
            <h2 className="text-lg font-bold mb-4">Enter Your Name</h2>
            <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
              <input
                type="text"
                placeholder="Name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="border p-2 rounded"
                required
              />
              <button
                type="submit"
                className="bg-green-600 text-white px-4 py-2 rounded"
              >
                Submit
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="p-6 text-black transition-colors duration-300">
        <div className="text-center mb-4">
          <div className="flex justify-center items-center gap-4 mb-2">
            <img
              src="/logo.jpeg"
              alt="EV Charging Logo"
              style={{ height: "48px" }}
            />
            <h1 className="header m-0">EV Charging Stations</h1>
          </div>
          <button
            onClick={resetAllStations}
            className="bg-red-500 text-white px-4 py-2 rounded mt-2 hover:bg-red-600 transition"
          >
            Reset All Stations
          </button>
        </div>

        <div className="grid sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
          {stations.map((station) => (
            <div key={station.id} className="station-card">
              <StationCard station={station} user={user} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default App;
