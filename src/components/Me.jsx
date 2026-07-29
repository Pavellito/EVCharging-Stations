import React, { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { isSupported } from "firebase/messaging";
import { ChevronRight } from "lucide-react";
import { db } from "../firebase";
import { isDemoMode, demoProfile } from "../devFixtures";
import { initPush } from "../pushClient";
import { diagnosePush, canPrompt, PUSH_STATUS } from "../utils/pushStatus";
import { useI18n } from "../i18n";

/**
 * 46×28 toggle. Disabled when the channel physically cannot be delivered.
 * The knob travel is mirrored under rtl: — translate-x is physical, so without
 * it the knob leaves the track in Hebrew.
 */
const Toggle = ({ on, onChange, disabled, label }) => (
  <button
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!on)}
    className={`w-[46px] h-7 rounded-full flex-shrink-0 p-0.5 transition-colors
                disabled:opacity-40 disabled:cursor-not-allowed
                ${on ? "bg-emerald-600" : "bg-slate-200"}`}
  >
    <span className={`block w-[22px] h-[22px] rounded-full bg-white transition-transform
                      ${on ? "translate-x-[18px] rtl:-translate-x-[18px]" : "translate-x-0"}`} />
  </button>
);

const Row = ({ title, note, children, tone }) => (
  <div className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0
                  border-t border-[#EEF2F6] first:border-t-0">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-bold text-slate-900">{title}</p>
      <p className={`text-xs font-medium mt-0.5 ${tone || "text-slate-500"}`}>{note}</p>
    </div>
    {children}
  </div>
);

/**
 * Me — profile, and the channels we use to reach you.
 *
 * "How we reach you" states, for each channel, *when it fires* rather than
 * just naming it. The policy is already implemented server-side in
 * sessionCore.js; this screen describes it in the same words so the settings
 * and the behaviour cannot drift apart in a user's head.
 *
 * Every switch here writes a field the server actually reads:
 *   teamsDm     → sessionCore.deliver()
 *   dailyDigest → digestCore
 *   quietHours  → both (read-only here; edited in the profile sheet)
 * A toggle whose field nothing reads would be a lie, so there are none.
 */
export const Me = ({ user, onOpenProfile, onOpenAdmin, onOpenStats, lang, setLang }) => {
  const { t } = useI18n();
  const demo = isDemoMode();
  const [profile, setProfile] = useState(demo ? demoProfile() : null);
  const [push, setPush] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo || !user?.name) return;   // ?demo=1 has no Firestore to listen to
    const unsub = onSnapshot(doc(db, "users", user.name), (s) =>
      setProfile(s.exists() ? s.data() : {})
    );
    return () => unsub();
  }, [demo, user?.name]);

  const refreshPushState = () =>
    isSupported().then((s) => setPush(diagnosePush(s))).catch(() => setPush(PUSH_STATUS.UNSUPPORTED));
  useEffect(() => { refreshPushState(); }, []);

  const save = async (patch) => {
    // In demo the write would fail against dummy credentials, so keep it local
    // and the switches stay interactive.
    if (demo) return setProfile((p) => ({ ...p, ...patch }));
    if (!user?.name) return;
    await setDoc(doc(db, "users", user.name), patch, { merge: true });
  };

  const enablePush = async () => {
    setBusy(true);
    await initPush({ interactive: true });
    await refreshPushState();
    setBusy(false);
  };

  const quiet = profile?.quietHours;
  const quietOn = !!quiet && quiet.enabled === true;

  // Same reasoning as pushUnknown: until the user doc arrives we would be
  // asserting defaults — telling someone who has an email to go add one, or
  // showing the digest as on to someone who turned it off.
  const profileUnknown = profile === null;

  // The push row tells the truth about deliverability. A toggle that cannot
  // turn on is a lie, so when the browser has blocked notifications we show
  // the reason instead of a switch.
  const pushNote = {
    [PUSH_STATUS.GRANTED]:           t("me.pushOn"),
    [PUSH_STATUS.DENIED]:            t("push.blockedTitle"),
    [PUSH_STATUS.IOS_NOT_INSTALLED]: t("push.iosTitle"),
    [PUSH_STATUS.UNSUPPORTED]:       t("push.unsupportedTitle"),
    [PUSH_STATUS.NEVER_ASKED]:       t("me.pushOff"),
  }[push] || t("me.pushOff");

  const pushBroken = push === PUSH_STATUS.DENIED ||
                     push === PUSH_STATUS.IOS_NOT_INSTALLED ||
                     push === PUSH_STATUS.UNSUPPORTED;

  // isSupported() is async, so push is null for the first frames. Falling
  // through the map below would flash "Unavailable" at someone whose push is
  // fine, so the row stays blank until we actually know.
  const pushUnknown = push === null;

  const initial = (user?.name || "?").charAt(0).toUpperCase();

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      {/* Identity — the whole card opens the profile sheet, which is where the
          name, email, car and quiet hours are edited. */}
      <button
        onClick={onOpenProfile}
        className="flex items-center gap-3.5 text-start bg-white border border-slate-200
                   rounded-2xl p-4 hover:border-slate-300 transition-colors active:translate-y-px"
      >
        <span
          className="w-14 h-14 rounded-full grid place-items-center text-white text-xl font-bold flex-shrink-0"
          style={{ background: profile?.avatarColor || "#0284C7" }}
        >
          {profile?.avatarEmoji || initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold text-slate-900 truncate">{user?.name}</p>
          <p className="text-xs font-medium text-slate-500 truncate">
            {profile?.email || t("me.profileNote")}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 flex-shrink-0 rtl:rotate-180" />
      </button>

      {/* How we reach you */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400 mb-1">
          {t("me.channels")}
        </p>

        <Row
          title={t("me.push")}
          note={pushUnknown ? "" : pushNote}
          tone={pushBroken ? "text-amber-700" : undefined}
        >
          {pushUnknown ? null : push === PUSH_STATUS.GRANTED ? (
            <Toggle on onChange={() => {}} disabled label={t("me.push")} />
          ) : canPrompt(push) ? (
            <button
              onClick={enablePush}
              disabled={busy}
              className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold
                         hover:bg-emerald-500 disabled:opacity-60 transition-colors
                         active:translate-y-px flex-shrink-0"
            >
              {busy ? t("push.enabling") : t("me.turnOn")}
            </button>
          ) : (
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 flex-shrink-0">
              {t("me.unavailable")}
            </span>
          )}
        </Row>

        <Row
          title={t("me.teams")}
          note={profileUnknown ? "" : profile.email ? t("me.teamsNote") : t("me.teamsNoEmail")}
        >
          <Toggle
            on={!profileUnknown && profile.teamsDm !== false && !!profile.email}
            disabled={profileUnknown || !profile.email}
            onChange={(v) => save({ teamsDm: v })}
            label={t("me.teams")}
          />
        </Row>

        <Row title={t("me.digest")} note={t("me.digestNote")}>
          <Toggle
            on={!profileUnknown && profile.dailyDigest !== false}
            disabled={profileUnknown}
            onChange={(v) => save({ dailyDigest: v })}
            label={t("me.digest")}
          />
        </Row>

        {/* Read-only: quiet hours are two time fields, which belong in the
            profile sheet rather than a settings row. */}
        <div className="border-t border-[#EEF2F6]">
          <button
            onClick={onOpenProfile}
            className="w-full flex items-center gap-3 py-3.5 pb-0 text-start"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900">{t("profile.quietHours")}</p>
              <p className="text-xs font-medium text-slate-500 mt-0.5">{t("me.quietNote")}</p>
            </div>
            <span className="font-data text-xs font-bold text-slate-700 bg-slate-100
                             rounded-full px-2.5 py-1 flex-shrink-0">
              {quietOn ? `${quiet.start || "22:00"}–${quiet.end || "07:00"}` : t("me.quietOff")}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0 rtl:rotate-180" />
          </button>
        </div>
      </section>

      {/* Language */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
        <p className="text-sm font-bold text-slate-900 flex-1">{t("lang.label")}</p>
        <div className="flex bg-slate-100 rounded-lg p-0.5">
          {["en", "he"].map((code) => (
            <button
              key={code}
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={`px-3 h-8 rounded-md text-xs font-bold transition-colors ${
                lang === code ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {code === "en" ? "EN" : "עב"}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onOpenStats}
          className="h-12 rounded-xl bg-white border border-slate-200 hover:border-slate-300
                     text-sm font-bold text-slate-700 transition-colors active:translate-y-px"
        >
          {t("me.stats")}
        </button>
        <button
          onClick={onOpenAdmin}
          className="h-12 rounded-xl bg-white border border-slate-200 hover:border-red-200
                     text-sm font-bold text-red-600 transition-colors active:translate-y-px"
        >
          {t("me.admin")}
        </button>
      </div>
    </div>
  );
};

export default Me;
