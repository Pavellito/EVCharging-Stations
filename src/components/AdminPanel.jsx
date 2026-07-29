import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { toast } from "sonner";
import { useI18n } from "../i18n";
import { mergeUsers, groupDuplicates } from "../utils/userMerge";
import { writeInboxItem } from "../utils/inbox";
import { notifyTeams } from "../utils/teams";

const TAB_IDS = ["Stations", "Broadcast", "Add Station", "Users"];

export const AdminPanel = ({ isOpen, onClose }) => {
  const { t } = useI18n();
  const TAB_LABELS = {
    "Stations":    t("admin.tab.stations"),
    "Broadcast":   t("admin.tab.broadcast"),
    "Add Station": t("admin.tab.add"),
    "Users":       t("admin.tab.users"),
  };
  const [authed, setAuthed] = useState(false);
  const [pwd, setPwd]       = useState("");
  const [tab, setTab]       = useState("Stations");
  const [stations, setStations] = useState([]);
  const [busy, setBusy]     = useState(false);
  const [broadcastText, setBroadcastText] = useState("");
  const [newStation, setNewStation] = useState({ name: "", id: "" });
  // Users tab state
  const [users, setUsers] = useState([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [mergePick, setMergePick]   = useState({}); // { [sourceName]: targetName }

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

  const refreshUsers = async () => {
    try {
      const [uSnap, sSnap, tSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "sessions")),
        getDocs(collection(db, "pushTokens")),
      ]);
      const sessionsByUser = {};
      sSnap.docs.forEach((d) => {
        const n = d.data().userName;
        if (!n) return;
        sessionsByUser[n] = (sessionsByUser[n] || 0) + 1;
      });
      const tokensByUser = {};
      tSnap.docs.forEach((d) => {
        const data = d.data();
        const list = Array.isArray(data.tokens) ? data.tokens : data.token ? [data.token] : [];
        tokensByUser[d.id] = list.length;
      });
      // Include any "ghost" users that only exist in sessions or tokens
      const namesFromDocs = new Set(uSnap.docs.map((d) => d.id));
      Object.keys(sessionsByUser).forEach((n) => namesFromDocs.add(n));
      Object.keys(tokensByUser).forEach((n) => namesFromDocs.add(n));

      const userMap = new Map();
      uSnap.docs.forEach((d) => userMap.set(d.id, { name: d.id, ...d.data() }));

      const list = Array.from(namesFromDocs).map((name) => ({
        name,
        ...(userMap.get(name) || {}),
        sessions: sessionsByUser[name] || 0,
        tokenCount: tokensByUser[name] || 0,
        hasProfile: userMap.has(name),
      })).sort((a, b) => b.sessions - a.sessions || (a.name || "").localeCompare(b.name || ""));

      setUsers(list);
      setUsersLoaded(true);
    } catch (e) {
      console.warn("refreshUsers failed:", e);
    }
  };

  useEffect(() => { if (authed && tab === "Users" && !usersLoaded) refreshUsers(); }, [authed, tab, usersLoaded]);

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
            <h2 className="text-xl font-bold text-white mb-2">{t("admin.access")}</h2>
            <p className="text-xs text-slate-400 mb-4">{t("admin.enterPwd")}</p>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (pwd === import.meta.env.VITE_ADMIN_PASSWORD) {
                setAuthed(true);
              } else {
                toast.error(t("admin.wrongPwd"));
                setPwd("");
              }
            }}>
              <input
                type="password"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                autoFocus
                className="w-full bg-slate-800 border border-slate-700 text-white p-3 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                placeholder={t("admin.password")}
              />
              <div className="flex gap-2 mt-4">
                <button type="button" onClick={onClose} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium">{t("admin.cancel")}</button>
                <button type="submit" className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold">{t("admin.unlock")}</button>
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
    toast.success(t("admin.stationReset"));
    await refresh();
    setBusy(false);
  };

  const resetAll = async () => {
    if (!window.confirm(t("admin.resetAllConfirm"))) return;
    setBusy(true);
    await Promise.all(stations.map((s) =>
      updateDoc(doc(db, "stations", s.id), {
        status: "Free", user: "", timestamp: null, duration: null,
        booking: null, waitingList: [], comingSoonNotified: false, escalationLevel: 0,
      })
    ));
    toast.success(t("admin.resetCount", { n: stations.length }));
    await refresh();
    setBusy(false);
  };

  const toggleMaintenance = async (s) => {
    const isMaint = s.status === "Maintenance";
    await updateDoc(doc(db, "stations", s.id), {
      status: isMaint ? "Free" : "Maintenance",
      user: "", timestamp: null, duration: null,
    });
    toast.success(isMaint ? t("admin.maintOff", { name: s.name }) : t("admin.maintOn", { name: s.name }));
    await refresh();
  };

  const removeStation = async (s) => {
    if (!window.confirm(t("admin.deleteConfirm", { name: s.name }))) return;
    await deleteDoc(doc(db, "stations", s.id));
    toast.success(t("admin.deleted", { name: s.name }));
    await refresh();
  };

  const addStation = async () => {
    const id   = (newStation.id || "").trim();
    const name = (newStation.name || "").trim();
    if (!id || !name) { toast.error(t("admin.idNameRequired")); return; }
    setBusy(true);
    await setDoc(doc(db, "stations", id), {
      name, status: "Free", user: "", waitingList: [], bookings: [], createdAt: Date.now(),
    });
    toast.success(t("admin.added", { name }));
    setNewStation({ name: "", id: "" });
    setTab("Stations");
    await refresh();
    setBusy(false);
  };

  const doMerge = async (source, target) => {
    if (!source || !target || source === target) return;
    const msg = t("users.mergeConfirm", { src: source, tgt: target });
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      const stats = await mergeUsers(source, target);
      toast.success(t("users.merged", { src: source, tgt: target, n: stats.sessions }));
      setMergePick((p) => { const c = { ...p }; delete c[source]; return c; });
      setUsersLoaded(false);
      await refreshUsers();
    } catch (e) {
      toast.error(t("users.mergeFailed", { err: e.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Ask the people who have notifications off to turn them on.
   *
   * Deliberately not a push. Push needs a token, a token needs permission, and
   * these are exactly the people who have not granted it — a push to them is
   * delivered nowhere. So it uses the three routes that do not depend on the app:
   * one post to the Teams channel, a DM to everyone whose email we hold, and an
   * inbox row waiting for whenever they next open EV Charging.
   *
   * Someone with no email on file can only be reached by that channel post, and
   * the result toast reports each count separately — including whether the
   * channel post actually landed — rather than announcing a success it has not
   * checked.
   */
  const askToEnablePush = async () => {
    const targets = users.filter((u) => u.tokenCount === 0);
    if (targets.length === 0) return toast.success(t("push.askNoneNeeded"));

    const withEmail = targets.filter((u) => u.email);
    if (!window.confirm(t("push.askConfirm", { n: targets.length, dm: withEmail.length }))) return;

    setBusy(true);
    // Copy stays English: Teams strips non-ASCII, and we do not know which
    // language the recipient reads. Same convention as every other notification.
    const title = "EV Charging notifications are off";
    const body  = "You will not hear when a charger frees up, when it is your turn, or when your slot runs out. Open EV Charging, go to Me, and press Turn on next to Push. On iPhone, add the app to your Home Screen first.";
    let dmSent = 0;
    try {
      // One channel post as well. It is the only thing that reaches the people
      // with no email on file, and it is where this kind of ask belongs anyway.
      const posted = await notifyTeams({
        event: "announcement",
        message: "EV Charging notifications are off for some of you. Open EV Charging, go to Me, and press Turn on next to Push - that is the only place the browser can ask. On iPhone, add the app to your Home Screen first.",
      });

      await Promise.all(targets.map(async (u) => {
        await writeInboxItem({ userName: u.name, type: "enable-push", title, body });
        if (!u.email) return;
        const res = await fetch("/.netlify/functions/send-teams-dm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: u.email, title, message: body }),
        });
        if (res.ok) dmSent++;
      }));
      const counts = {
        inbox: targets.length, dm: dmSent, noEmail: targets.length - withEmail.length,
      };
      // notifyTeams swallows its own errors so a failed post cannot break a
      // charging session; it reports back instead, and so do we.
      if (posted) toast.success(t("push.askSent", counts));
      else toast.warning(t("push.askSentNoChannel", counts));
    } catch (e) {
      toast.error(t("push.askFailed", { err: e.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Post one card to the channel so the format can be checked against the real
   * Power Automate flow. Worth a button: the payload shape is dictated by that
   * flow, nothing in this repo can confirm it renders, and the first real proof
   * would otherwise be an overdue escalation at 20 minutes past someone's slot.
   */
  const testChannelCard = async () => {
    setBusy(true);
    const posted = await notifyTeams({
      event: "overdue",
      user: "Test",
      stationId: "test",
      stationName: "Test charger - ignore",
      endedAt: Date.now() - 12 * 60_000,
      overdueMinutes: 12,
      level: 1,
      waiting: ["Someone", "Someone else"],
    });
    if (posted) toast.success(t("admin.cardTestSent"));
    else toast.error(t("admin.cardTestFailed"));
    setBusy(false);
  };

  const sendDigestNow = async () => {
    setBusy(true);
    try {
      const res = await fetch("/.netlify/functions/morning-digest?force=1", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      toast.success(t("admin.digestSent", { n: data.pushed ?? 0, users: data.users ?? 0 }));
    } catch (e) {
      toast.error(t("admin.digestFailed", { err: e.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const runResetNow = async () => {
    if (!window.confirm(t("admin.resetAllConfirm"))) return;
    setBusy(true);
    try {
      const res = await fetch("/.netlify/functions/daily-reset?force=1", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      toast.success(t("admin.resetRan", { n: data.reset ?? 0 }));
      await refresh();
    } catch (e) {
      toast.error(t("admin.resetFailed", { err: e.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const saveBroadcast = async () => {
    const trimmed = broadcastText.trim();
    if (!trimmed) {
      await setDoc(doc(db, "config", "broadcast"), { message: "", updatedAt: Date.now() });
      toast.success(t("admin.bcastCleared"));
    } else {
      await setDoc(doc(db, "config", "broadcast"), { message: trimmed, updatedAt: Date.now() });
      toast.success(t("admin.bcastPosted"));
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
              <h2 className="text-lg font-bold text-slate-800">{t("admin.title")}</h2>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{t("admin.stationsCount", { n: stations.length })}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition">
              <svg className="w-5 h-5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-slate-100 bg-slate-50">
            {TAB_IDS.map((tId) => (
              <button
                key={tId}
                onClick={() => setTab(tId)}
                className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${tab === tId
                  ? "text-red-600 border-b-2 border-red-600 bg-white"
                  : "text-slate-500 hover:text-slate-700"}`}
              >
                {TAB_LABELS[tId]}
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
                    {t("admin.resetAll")}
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
                          {Array.isArray(s.waitingList) && s.waitingList.length > 0 ? ` · ${t("admin.waiting", { n: s.waitingList.length })}` : ""}
                        </div>
                      </div>
                      <button onClick={() => resetStation(s.id)} className="text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded">{t("admin.reset")}</button>
                      <button onClick={() => toggleMaintenance(s)} className={`text-[11px] font-bold px-2 py-1 rounded ${s.status === "Maintenance" ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100" : "text-amber-700 bg-amber-50 hover:bg-amber-100"}`}>
                        {s.status === "Maintenance" ? t("admin.online") : t("admin.maint")}
                      </button>
                      <button onClick={() => removeStation(s)} className="text-[11px] font-bold text-red-600 bg-red-50 hover:bg-red-100 px-2 py-1 rounded">{t("admin.delete")}</button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === "Broadcast" && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">{t("admin.bannerLabel")}</label>
                <textarea
                  value={broadcastText}
                  onChange={(e) => setBroadcastText(e.target.value)}
                  rows={4}
                  placeholder={t("admin.bannerPh")}
                  className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-sm"
                />
                <p className="text-[10px] text-slate-400 mt-1">{t("admin.bannerHint")}</p>
                <button onClick={saveBroadcast} className="mt-3 w-full py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold">
                  {broadcastText.trim() ? t("admin.publish") : t("admin.clearBcast")}
                </button>

                <div className="mt-6 pt-4 border-t border-slate-100 space-y-2">
                  <button onClick={testChannelCard} disabled={busy}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-lg text-xs font-bold">
                  {t("admin.cardTest")}
                </button>
                <button onClick={sendDigestNow} disabled={busy}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2">
                    ☀️ {t("admin.sendDigestNow")}
                  </button>
                  <button onClick={runResetNow} disabled={busy}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2">
                    🔄 {t("admin.runResetNow")}
                  </button>
                </div>
              </div>
            )}

            {tab === "Add Station" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">{t("admin.stationId")}</label>
                  <input
                    value={newStation.id}
                    onChange={(e) => setNewStation((p) => ({ ...p, id: e.target.value }))}
                    placeholder={t("admin.stationIdPh")}
                    className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">{t("admin.displayName")}</label>
                  <input
                    value={newStation.name}
                    onChange={(e) => setNewStation((p) => ({ ...p, name: e.target.value }))}
                    placeholder={t("admin.displayNamePh")}
                    className="w-full p-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                </div>
                <button onClick={addStation} disabled={busy}
                  className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg font-bold">
                  {t("admin.addBtn")}
                </button>
              </div>
            )}

            {tab === "Users" && (() => {
              const dupes = groupDuplicates(users);
              const dupeNames = new Set(dupes.flat().map((u) => u.name));
              const search = userSearch.trim().toLowerCase();
              const filtered = users.filter((u) => !search || (u.name || "").toLowerCase().includes(search));
              const candidates = users.map((u) => u.name);

              const renderRow = (u, suggestTargets) => (
                <div key={u.name} className="flex items-center gap-2 border border-slate-100 rounded-xl px-3 py-2 hover:bg-slate-50">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                    style={{ background: u.avatarColor || "linear-gradient(to bottom right, rgb(71 85 105), rgb(30 41 59))" }}
                  >
                    {u.avatarEmoji || (u.name || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 truncate text-sm">{u.name}</div>
                    <div className="text-[10px] text-slate-500">
                      {t("users.sessionsCount", { n: u.sessions })}
                      <span className={`ml-2 ${u.tokenCount > 0 ? "text-emerald-600" : "text-slate-400"}`}>
                        · {u.tokenCount > 0 ? t("users.hasToken") : t("users.noToken")}
                      </span>
                      {u.email ? <span className="ml-2 text-slate-400">· {u.email}</span> : null}
                    </div>
                  </div>
                  <select
                    value={mergePick[u.name] || ""}
                    onChange={(e) => setMergePick((p) => ({ ...p, [u.name]: e.target.value }))}
                    className="text-[11px] bg-white border border-slate-200 rounded px-1.5 py-1 max-w-[110px]"
                  >
                    <option value="">{t("users.mergeInto")}</option>
                    {(suggestTargets && suggestTargets.length > 0 ? suggestTargets : candidates)
                      .filter((n) => n !== u.name)
                      .map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <button
                    onClick={() => doMerge(u.name, mergePick[u.name])}
                    disabled={busy || !mergePick[u.name]}
                    className="text-[11px] font-bold text-white bg-red-600 hover:bg-red-500 disabled:opacity-40 px-2 py-1 rounded"
                  >
                    {t("users.merge")}
                  </button>
                </div>
              );

              return (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={t("users.searchPh")}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                  <p className="text-[10px] text-slate-400">
                    {t("users.totalCount", { n: users.length })}
                    {dupes.length > 0 ? ` · ${t("users.dupesFound", { n: dupes.length })}` : ""}
                  </p>

                  {/* Push cannot be used to ask for push — see askToEnablePush. */}
                  {(() => {
                    const targets = users.filter((u) => u.tokenCount === 0);
                    const off = targets.length;
                    if (off === 0) return null;
                    // A user document holds an email only if that person opened
                    // Profile and typed one; sign-in writes name and joinedAt
                    // alone. So the DM route is usually much narrower than it
                    // looks, and the number belongs here rather than in the
                    // toast after the fact.
                    const dmable = targets.filter((u) => u.email).length;
                    return (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                        <p className="text-xs font-bold text-amber-800">
                          {t("push.askHeader", { n: off, total: users.length })}
                        </p>
                        <p className="text-[11px] font-medium text-amber-700 leading-relaxed">
                          {t("push.askExplain")}
                        </p>
                        <p className="text-[11px] font-bold text-amber-800">
                          {t("push.askReach", { dm: dmable, rest: off - dmable })}
                        </p>
                        <button
                          onClick={askToEnablePush}
                          disabled={busy}
                          className="w-full py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50
                                     text-white rounded-lg text-xs font-bold transition-colors"
                        >
                          {t("push.askBtn", { n: off })}
                        </button>
                      </div>
                    );
                  })()}

                  {dupes.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-red-600 uppercase tracking-wider mb-2">{t("users.dupesHeader")}</h4>
                      <div className="space-y-3 mb-4">
                        {dupes.map((g, i) => {
                          const groupNames = g.map((u) => u.name);
                          return (
                            <div key={i} className="bg-red-50/50 border border-red-100 rounded-xl p-2 space-y-1">
                              {g.map((u) => renderRow(u, groupNames))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">{t("users.allHeader")}</h4>
                  {filtered.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">{t("users.noResults")}</p>
                  ) : (
                    <div className="space-y-1">
                      {filtered.filter((u) => !dupeNames.has(u.name)).map((u) => renderRow(u))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
