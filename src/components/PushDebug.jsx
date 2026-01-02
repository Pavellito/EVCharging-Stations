import React, { useState, useEffect } from 'react';
import { initPush } from '../pushClient';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

const PushDebug = ({ user }) => {
    const [token, setToken] = useState(localStorage.getItem("fcmToken"));
    const [permission, setPermission] = useState(Notification.permission);
    const [isIOS, setIsIOS] = useState(false);
    const [isStandalone, setIsStandalone] = useState(false);
    const [serverToken, setServerToken] = useState(null);

    useEffect(() => {
        // Detect iOS
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        setIsIOS(ios);

        // Detect Standalone (Home Screen)
        const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
        setIsStandalone(standalone);

        // Check verification on mount
        if (user?.name) {
            getDoc(doc(db, "pushTokens", user.name)).then(snap => {
                if (snap.exists()) setServerToken(snap.data().token);
            });
        }
    }, [user]);

    const handleEnable = async () => {
        const t = await initPush();
        if (t) setToken(t);
        setPermission(Notification.permission);
    };

    if (permission === 'granted' && token) return null; // Hide if all good

    return (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 border border-slate-700 p-4 rounded-xl shadow-2xl text-white text-sm">
            <h3 className="font-bold mb-2 flex items-center gap-2">
                🔔 Push Setup
                <span className="text-[10px] bg-slate-700 px-1 rounded">{isIOS ? "iOS" : "Android/PC"}</span>
            </h3>

            <div className="space-y-2">
                {/* iOS Instructions */}
                {isIOS && !isStandalone && (
                    <div className="bg-blue-500/20 p-2 rounded border border-blue-500/30">
                        <p className="font-bold text-blue-300">⚠️ iOS Requirement:</p>
                        <p>1. Tap Share Button (Bottom Center)</p>
                        <p>2. Select "Add to Home Screen"</p>
                        <p>3. Open app from Home Screen to enable notifications.</p>
                    </div>
                )}

                <div className="flex justify-between items-center">
                    <span>Permission:</span>
                    <span className={permission === 'granted' ? 'text-green-400' : 'text-red-400'}>{permission}</span>
                </div>

                <div className="flex justify-between items-center">
                    <span>Token:</span>
                    <span className={token ? 'text-green-400' : 'text-red-400'}>{token ? 'Generated' : 'Missing'}</span>
                </div>

                <button
                    onClick={handleEnable}
                    className="w-full bg-blue-600 hover:bg-blue-500 py-2 rounded font-bold mt-2"
                >
                    Enable Notifications
                </button>
            </div>
        </div>
    );
};

export default PushDebug;
