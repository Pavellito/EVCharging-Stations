import React, { useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { collection, onSnapshot, doc, setDoc, getDocs, getDoc, updateDoc, query, where, orderBy, limit } from "firebase/firestore";
import { isDemoMode, demoStations, demoNotifications } from "./devFixtures";
import { db } from "./firebase";
import { initPush } from "./pushClient";
import StationCard from "./components/StationCard";
import { MapModal }         from "./components/MapModal";
import { ProfileSettings }  from "./components/ProfileSettings";
import { AdminPanel }       from "./components/AdminPanel";
import { InstallPrompt }    from "./components/InstallPrompt";
import { OnboardingTour }   from "./components/OnboardingTour";
import ReachPrompt          from "./components/ReachPrompt";
import { TabBar, TABS }     from "./components/TabBar";
import { OverdueBanner }    from "./components/OverdueBanner";
import { MySession }        from "./components/MySession";
import { YourTurn }         from "./components/YourTurn";
import { Inbox, InboxWithActions } from "./components/Inbox";
import { Me }                from "./components/Me";
import { Home }              from "./components/Home";
import { Stats }             from "./components/Stats";
import { useI18n }          from "./i18n";
import { usePullToRefresh } from "./hooks/usePullToRefresh";
import { useNotifications } from "./hooks/useNotifications";
import { useMyPlace }      from "./hooks/useMyPlace";
import "./App.css";

const App = () => {
  const { t, lang, setLang } = useI18n();
  const [stations,       setStations]       = useState([]);
  const [user,           setUser]           = useState({ name: "" });
  const [showForm,       setShowForm]       = useState(false);
  // Stats is a screen reached from Me, not an overlay — same pattern as
  // MySession owning Now. The old AnalyticsModal is gone.
  const [showStats,      setShowStats]      = useState(false);
  const [tab,            setTab]            = useState(TABS.NOW);
  const [showAdmin,      setShowAdmin]      = useState(false);
  const [showProfile,    setShowProfile]    = useState(false);
  const [autoStartId,    setAutoStartId]    = useState(null);
  const [broadcast,      setBroadcast]      = useState("");
  const [formData,       setFormData]       = useState({ name: "", email: "" });
  const [avgSessionMin,  setAvgSessionMin]  = useState(60); // rolling avg for wait predictions

  const refresh = async () => {
    try {
      const snap = await getDocs(collection(db, "stations"));
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch {}
  };
  const { distance: pullDist, refreshing, ready: pullReady, threshold: pullThreshold } = usePullToRefresh(refresh);

  // In-app notifications. In ?demo=1 the Firestore feed is unreachable, so
  // fall back to fixtures — otherwise the Inbox is untestable.
  const live = useNotifications(user?.name);
  const demoNotifs = isDemoMode() ? demoNotifications() : null;
  const notifications = demoNotifs ?? live.notifications;
  const unreadCount   = demoNotifs ? demoNotifs.filter((n) => !n.readAt).length : live.unreadCount;
  const { markAllRead, markRead, clearAll } = live;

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

    // The email is what makes a Teams DM possible, and a Teams DM is the only
    // channel that reaches someone without asking the browser for permission
    // first. Asked for here because it never was: every user document in prod
    // carries a name and a joinedAt and nothing else, so the DM route — the one
    // that competes with the WhatsApp group — was empty.
    const email = (formData.email || "").trim();
    await setDoc(doc(db, "users", canonical), {
      name: canonical, joinedAt: Date.now(), dailyDigest: true,
      ...(email ? { email } : {}),
    }, { merge: true });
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
        email:       d.email || "",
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
  // The station where it is currently this user's turn: they are first in
  // line, have been notified, have not confirmed, and the 5-minute window has
  // not run out. Same predicate the auto-expire transaction uses, so the
  // screen cannot outlive the slot it is offering.
  const myTurnStation = stations.find((s) => {
    const head = Array.isArray(s.waitingList) ? s.waitingList[0] : null;
    return head && head.name === user?.name && head.notifiedAt && !head.confirmed &&
           Date.now() - head.notifiedAt < 300_000;
  }) || null;

  // The signed-in user's own live session, overdue or not.
  const myStation = stations.find(
    (s) => s.status === "Occupied" && s.user === user?.name && s.timestamp
  ) || null;

  // The signed-in user's own overdue session, if any. Drives both the red Now
  // tab and the persistent banner, so they can never disagree.
  const myOverdueStation = stations.find(
    (s) => s.status === "Occupied" && s.user === user?.name &&
           s.timestamp && s.duration &&
           Date.now() - s.timestamp > s.duration * 60_000
  ) || null;
  const hasMyOverdueSession = !!myOverdueStation;

  // Where the user sits in any queue, across all six stations, so the home
  // screen renders one answer instead of six cards.
  const myPlace = useMyPlace(stations, user?.name, avgSessionMin);

  /**
   * Start a session from Home. Rather than duplicating the start path — which
   * carries the confirmed-turn and active-booking guards, the car lookup and the
   * waitlist pop — this hands off to the station's own card on Chargers and asks
   * it to open its duration picker. One implementation of starting a session.
   */
  const startAt = (station) => {
    setAutoStartId(station.id);
    setTab(TABS.CHARGERS);
  };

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
              {/* Not required: someone who just wants to plug in should not be
                  held at a form. Home chases whoever skips it. */}
              <div className="flex flex-col gap-1.5">
                <input
                  type="email"
                  placeholder={t("app.yourEmail")}
                  value={formData.email || ""}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="bg-slate-50 border border-slate-300 text-slate-900 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder-slate-400"
                />
                <p className="text-[11px] font-medium text-slate-500 leading-relaxed px-1">
                  {t("app.emailWhy")}
                </p>
              </div>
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

      {myTurnStation && <YourTurn station={myTurnStation} user={user} />}

      {myOverdueStation && (
        <OverdueBanner station={myOverdueStation} user={user} />
      )}

      {/* ── Screen title row ─────────────────────────────────────────────────
          The handoff drops the sticky header: no eight-control bar, each
          screen owns its own title. Map and admin moved into Chargers and Me;
          the bell, avatar, language toggle and counter pills are absorbed by
          the tab bar and the Me screen. */}
      {/* Now is the exception: both of its screens carry their own heading —
          Home's "Your turn ≈ 15:35" and MySession's station name — so the
          generic title would be a second, weaker one above them. The free /
          in-use pills go with it: the timeline's lanes already say which
          chargers are busy, and two summaries of the same thing is the noise
          this redesign exists to remove. */}
      {tab !== TABS.NOW && (
        <header className="relative z-30 px-4 sm:px-6 lg:px-8 pt-5 pb-1 max-w-7xl mx-auto w-full">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-slate-900">
            {t(`screen.${tab}`)}
          </h1>
        </header>
      )}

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

      {/* ── Screens ──────────────────────────────────────────────────────────
          pb-24 keeps content clear of the fixed 72px tab bar. Now still shows
          the station grid; it becomes the queue-focused home (direction 1b)
          in a later step. */}
      {/* pb-* must come after the responsive p-* or lg:p-8 wins the cascade
          and leaves only 32px — less than the 73px tab bar, so the last card
          sits underneath it. Hence the explicit per-breakpoint bottom pad. */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 !pb-28 relative z-10">
        {/* Chargers owns the full station list now that Now is the timeline —
            the six cards keep every per-station control (start, join, book,
            detail) that the home screen deliberately does not carry. */}
        {tab === TABS.CHARGERS && (
          <div className="flex flex-col gap-5">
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
                  <StationCard
                    key={station.id}
                    station={station}
                    user={user}
                    avgSessionMin={avgSessionMin}
                    autoStart={autoStartId === station.id}
                    onAutoStartConsumed={() => setAutoStartId(null)}
                  />
                ))}
              </div>
            )}
            <MapModal isOpen inline stations={stations} onClose={() => setTab(TABS.NOW)} />
          </div>
        )}

        {tab === TABS.INBOX && (() => {
          const inboxProps = {
            notifications, unreadCount,
            onMarkAllRead: markAllRead,
            onMarkRead: markRead,
            onClearAll: clearAll,
          };
          // Only wire the release/snooze actions when there is a session they
          // could actually act on.
          return myOverdueStation
            ? <InboxWithActions station={myOverdueStation} user={user} {...inboxProps} />
            : <Inbox {...inboxProps} />;
        })()}

        {tab === TABS.ME && showStats && (
          <Stats user={user} onBack={() => setShowStats(false)} />
        )}

        {tab === TABS.ME && !showStats && (
          <Me
            user={user}
            lang={lang}
            setLang={setLang}
            onOpenProfile={() => setShowProfile(true)}
            onOpenStats={() => setShowStats(true)}
            onOpenAdmin={() => setShowAdmin(true)}
          />
        )}

        {/* Now: your own session if you have one, otherwise the 1b timeline.
            "View all" goes to Chargers rather than swapping the grid in under
            the same tab title, which is what browsingAll used to do. */}
        {tab === TABS.NOW && myStation && (
          <div className="flex flex-col gap-3">
            <MySession station={myStation} user={user} onBack={() => setTab(TABS.CHARGERS)} />
            <button
              onClick={() => setTab(TABS.CHARGERS)}
              className="self-start text-xs font-bold text-sky-600 hover:text-sky-700 px-1 py-2"
            >
              {t("session.viewAll")}
            </button>
          </div>
        )}

        {tab === TABS.NOW && !myStation && (
          stations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-32 text-slate-500">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
              <p className="text-sm font-medium">{t("header.loading")}</p>
            </div>
          ) : (
            <Home
              stations={stations}
              user={user}
              avgSessionMin={avgSessionMin}
              myPlace={myPlace}
              onSeeAll={() => setTab(TABS.CHARGERS)}
              onStartAt={startAt}
            />
          )
        )}
      </main>

      <TabBar
        active={tab}
        onChange={setTab}
        unreadCount={unreadCount}
        overdue={hasMyOverdueSession}
      />

      {/* ── Modals & Overlays ────────────────────────────────────────────── */}
      {/* Map and notifications are now tab content, not overlays — see the
          Chargers / Inbox branches above. Profile, stats and admin are reached
          from Me and stay modal: the profile form is long, and both stats and
          admin are trips away from the tab you were on, not part of it. */}
      <ProfileSettings
        isOpen={showProfile}
        onClose={() => setShowProfile(false)}
        user={user}
      />
      <AdminPanel isOpen={showAdmin} onClose={() => setShowAdmin(false)} />
      <InstallPrompt />
      <OnboardingTour enabled={!!user?.name && !showForm} />
      <ReachPrompt user={user} />
    </div>
  );
};

export default App;
