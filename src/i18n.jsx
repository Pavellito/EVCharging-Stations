import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

const DICTS = {
  en: {
    "app.title":            "EV Charging",
    "app.welcome":          "Welcome to EV Charging",
    "app.enterName":        "Enter your name to get started",
    "app.yourName":         "Your name",
    "app.startCharging":    "Start Charging",
    "app.welcomeToast":     "Welcome, {name}! 👋",
    "header.free":          "{n} Free",
    "header.inUse":         "{n} In Use",
    "header.map":           "Map",
    "header.stats":         "Stats",
    "header.notifications": "Notifications",
    "header.admin":         "Admin",
    "header.loading":       "Loading stations…",
    "status.Free":          "Free",
    "status.Occupied":      "Occupied",
    "status.Booking":       "Booking",
    "status.Maintenance":   "Maintenance",
    "card.waitlist":        "Waitlist",
    "card.noOneWaiting":    "No one waiting",
    "card.join":            "+ Join",
    "card.leave":           "Leave",
    "card.confirmTurn":     "Confirm Turn",
    "card.startCharging":   "Start Charging",
    "card.startMyTurn":     "Start My Turn",
    "card.reservedFor":     "Reserved for {name}",
    "card.confirmed":       "Confirmed — starting soon",
    "card.awaitingConfirm": "Awaiting confirmation",
    "card.available":       "Available for immediate use",
    "card.yourTurn":        "Your turn — go ahead!",
    "card.remaining":       "remaining",
    "card.releaseCable":    "Release Cable",
    "card.timeExceeded":    "Time Exceeded!",
    "card.bookTime":        "Book Time",
    "card.cancel":          "Cancel",
    "card.stopCharging":    "Stop Charging",
    "card.extend15":        "+15 min",
    "card.extend30":        "+30 min",
    "card.extend60":        "+1 h",
    "card.waitEstimate":    "~{n} wait",
    "card.bookedBy":        "Booked by {user}",
    "card.until":           "Until {time}",
    "lang.label":           "Language",
  },
  he: {
    "app.title":            "EV Charging",
    "app.welcome":          "ברוכים הבאים ל-EV Charging",
    "app.enterName":        "הזן את שמך כדי להתחיל",
    "app.yourName":         "שמך",
    "app.startCharging":    "התחל טעינה",
    "app.welcomeToast":     "ברוך הבא, {name}! 👋",
    "header.free":          "{n} פנויות",
    "header.inUse":         "{n} בשימוש",
    "header.map":           "מפה",
    "header.stats":         "סטטיסטיקה",
    "header.notifications": "התראות",
    "header.admin":         "ניהול",
    "header.loading":       "טוען עמדות…",
    "status.Free":          "פנויה",
    "status.Occupied":      "תפוסה",
    "status.Booking":       "מוזמנת",
    "status.Maintenance":   "בתחזוקה",
    "card.waitlist":        "רשימת המתנה",
    "card.noOneWaiting":    "אין ממתינים",
    "card.join":            "+ הצטרף",
    "card.leave":           "עזוב",
    "card.confirmTurn":     "אישור התור",
    "card.startCharging":   "התחל טעינה",
    "card.startMyTurn":     "התור שלי",
    "card.reservedFor":     "שמור עבור {name}",
    "card.confirmed":       "מאושר — מתחיל בקרוב",
    "card.awaitingConfirm": "ממתין לאישור",
    "card.available":       "זמינה לשימוש",
    "card.yourTurn":        "התור שלך — קדימה!",
    "card.remaining":       "נותרו",
    "card.releaseCable":    "שחרר את הכבל",
    "card.timeExceeded":    "הזמן עבר!",
    "card.bookTime":        "הזמן זמן",
    "card.cancel":          "ביטול",
    "card.stopCharging":    "סיים טעינה",
    "card.extend15":        "+15 דק",
    "card.extend30":        "+30 דק",
    "card.extend60":        "+1 שעה",
    "card.waitEstimate":    "~{n} המתנה",
    "card.bookedBy":        "הוזמנה ע״י {user}",
    "card.until":           "עד {time}",
    "lang.label":           "שפה",
  },
};

const I18nContext = createContext({ lang: "en", t: (k) => k, setLang: () => {} });

export const I18nProvider = ({ children }) => {
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem("lang") || "en"; } catch { return "en"; }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir  = lang === "he" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = useCallback((l) => {
    setLangState(l);
    try { localStorage.setItem("lang", l); } catch {}
  }, []);

  const t = useCallback((key, vars) => {
    const dict = DICTS[lang] || DICTS.en;
    let str = dict[key] ?? DICTS.en[key] ?? key;
    if (vars) for (const k in vars) str = str.replace(`{${k}}`, vars[k]);
    return str;
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
