import React, { useEffect, useState } from "react";
import { isSupported } from "firebase/messaging";
import { Bell, X } from "lucide-react";
import { initPush } from "../pushClient";
import { canPrompt, diagnosePush, PUSH_STATUS } from "../utils/pushStatus";
import { useI18n } from "../i18n";

const STORAGE_KEY = "pushNudgeDismissedAt";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ask for notification permission where it is worth having.
 *
 * The app never asked. `initPush({ interactive: false })` on load only refreshes
 * a token for someone who already granted permission, and the one control that
 * can raise the browser prompt is a button on the Me screen. So most people with
 * notifications off have not refused them — nobody ever put the question.
 *
 * Which is also why no broadcast fixes this on its own: a Teams message can tell
 * someone to go and find that button, but the permission prompt can only be
 * raised from a click inside the app. This is that click, offered at the moment
 * it means something — while they are looking at a queue they are standing in.
 *
 * Dismissable, with a week's cooldown, matching InstallPrompt. Never shown when
 * permission is already granted, when it has been denied (only site settings can
 * undo that, and Me explains it), or when the browser cannot do push at all.
 */
export const PushNudge = ({ context }) => {
  const { t } = useI18n();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const dismissedAt = Number(localStorage.getItem(STORAGE_KEY)) || 0;
    if (Date.now() - dismissedAt < COOLDOWN_MS) { setHidden(true); return; }
    isSupported()
      .then((s) => setStatus(diagnosePush(s)))
      .catch(() => setStatus(PUSH_STATUS.UNSUPPORTED));
  }, []);

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setHidden(true);
  };

  const enable = async () => {
    setBusy(true);
    await initPush({ interactive: true });
    const s = await isSupported().then(diagnosePush).catch(() => PUSH_STATUS.UNSUPPORTED);
    setStatus(s);
    setBusy(false);
    // Granted or refused, the question has been asked. Don't ask again.
    if (s !== PUSH_STATUS.NEVER_ASKED) dismiss();
  };

  if (hidden) return null;

  const askable = canPrompt(status);
  const iosNeedsInstall = status === PUSH_STATUS.IOS_NOT_INSTALLED;
  if (!askable && !iosNeedsInstall) return null;

  return (
    <section className="flex-shrink-0 bg-amber-50 border border-amber-200 rounded-2xl
                        px-4 py-3.5 flex items-start gap-3">
      <span className="w-[34px] h-[34px] rounded-[10px] bg-white grid place-items-center flex-shrink-0">
        <Bell className="w-[17px] h-[17px] text-amber-700" strokeWidth={2} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-amber-900">
          {context === "queued" ? t("nudge.titleQueued") : t("nudge.title")}
        </p>
        <p className="text-xs font-medium text-amber-700 mt-0.5 leading-relaxed">
          {iosNeedsInstall ? t("nudge.ios") : t("nudge.body")}
        </p>

        {askable && (
          <button
            onClick={enable}
            disabled={busy}
            className="mt-2.5 h-9 px-3.5 rounded-lg bg-amber-600 text-white text-xs font-bold
                       hover:bg-amber-500 disabled:opacity-60 transition-colors active:translate-y-px"
          >
            {busy ? t("push.enabling") : t("nudge.enable")}
          </button>
        )}
      </div>

      <button
        onClick={dismiss}
        aria-label={t("nudge.dismiss")}
        className="p-1 -m-1 text-amber-600 hover:text-amber-800 transition-colors flex-shrink-0"
      >
        <X className="w-4 h-4" strokeWidth={2.2} />
      </button>
    </section>
  );
};

export default PushNudge;
