import React, { useState, useEffect } from 'react';
import { initPush } from '../pushClient';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

const canNotify = () => typeof Notification !== 'undefined';

const PushDebug = ({ user }) => {
    const [token, setToken] = useState(() => {
        try { return localStorage.getItem("fcmToken"); } catch { return null; }
    });
    const [permission, setPermission] = useState(() => canNotify() ? Notification.permission : 'unsupported');
    const [isIOS, setIsIOS] = useState(false);
    const [isStandalone, setIsStandalone] = useState(false);

    useEffect(() => {
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        setIsIOS(ios);
        const standalone = window.matchMedia('(display-mode: standalone)').matches || !!window.navigator.standalone;
        setIsStandalone(standalone);
    }, []);

    useEffect(() => {
        // If permission already granted (e.g. returning user), re-register silently
        // This is safe because it's not requesting NEW permission — just refreshing token
        if (permission === 'granted' && user?.name) {
            initPush().then((t) => { if (t) setToken(t); }).catch(() => {});
        }
    }, [user?.name]);

    const handleEnable = async () => {
        const t = await initPush();
        if (t) setToken(t);
        if (canNotify()) setPermission(Notification.permission);
    };

    // Hide if push not supported on this browser, or already fully set up
    if (permission === 'unsupported') return null;
    if (permission === 'granted' && token) return null;

    return (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 border border-slate-700 p-4 rounded-xl shadow-2xl text-white text-sm">
            <h3 className="font-bold mb-2 flex items-center gap-2">
                🔔 Push Setup
                <span className="text-[10px] bg-slate-700 px-1 rounded">{isIOS ? "iOS" : "Android/PC"}</span>
            </h3>

            <div className="space-y-2">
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
