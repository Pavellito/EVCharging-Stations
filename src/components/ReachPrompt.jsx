import React, { useState, useEffect } from 'react';
import { isSupported } from 'firebase/messaging';
import { doc, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../firebase';
import { initPush } from '../pushClient';
import { useI18n } from '../i18n';
import { diagnosePush, canPrompt, PUSH_STATUS } from '../utils/pushStatus';

/**
 * "Can we reach you at all" — the one prompt for it.
 *
 * Started as a notification prompt. Each permission state gets the guidance that
 * can actually resolve it: it used to bail on `unsupported` before rendering the
 * iOS "Add to Home Screen" steps, so the only people who needed those steps were
 * guaranteed not to see them, and its Enable button called requestPermission()
 * again when already denied — a blocked site cannot re-prompt, so the click did
 * nothing, silently, forever.
 *
 * Now it also offers the *other* route. Push needs permission the browser can
 * only grant from a click, and on iOS needs the app installed first; a work email
 * needs neither and lands in Teams, which colleagues read all day. In prod four of
 * eleven people had a push token and almost none had an email on file, so the app
 * could tell most of them nothing — and an app that cannot tell you it is your
 * turn loses to the WhatsApp group, which can.
 *
 * Goes away as soon as either route works. Being reachable once is enough.
 */
const ReachPrompt = ({ user }) => {
  const { t } = useI18n();
  const [status, setStatus] = useState(null);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('pushSetupDismissed') === '1'
  );
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [emailSaved, setEmailSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    isSupported()
      .then((s) => { if (alive) setStatus(diagnosePush(s)); })
      .catch(() => { if (alive) setStatus(PUSH_STATUS.UNSUPPORTED); });
    return () => { alive = false; };
  }, [user?.name]);

  const handleEnable = async () => {
    setBusy(true);
    await initPush({ interactive: true });
    const s = await isSupported().then(diagnosePush).catch(() => PUSH_STATUS.UNSUPPORTED);
    setStatus(s);
    setBusy(false);
  };

  const saveEmail = async (e) => {
    e.preventDefault();
    const value = email.trim();
    if (!value || !user?.name) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'users', user.name), { email: value }, { merge: true });
      setEmailSaved(true);
      toast.success(t('reach.emailSaved'));
    } catch {
      toast.error(t('err.writeFailed'));
    }
    setBusy(false);
  };

  const close = () => {
    sessionStorage.setItem('pushSetupDismissed', '1');
    setDismissed(true);
  };

  const hasEmail = !!user?.email || emailSaved;

  if (!user?.name || dismissed || status === null) return null;
  // Reachable by either route: nothing to ask for.
  if (status === PUSH_STATUS.GRANTED || hasEmail) return null;

  // iOS in a browser tab is checked FIRST — web push there is impossible until
  // the PWA is installed, so the install steps are the only useful answer.
  const iosNeedsInstall = status === PUSH_STATUS.IOS_NOT_INSTALLED;

  const copy = {
    [PUSH_STATUS.IOS_NOT_INSTALLED]: {
      title: t('push.iosTitle'),
      body:  t('push.iosBody'),
    },
    [PUSH_STATUS.DENIED]: {
      title: t('push.blockedTitle'),
      body:  t('push.blockedBody'),
    },
    [PUSH_STATUS.UNSUPPORTED]: {
      title: t('push.unsupportedTitle'),
      body:  t('push.unsupportedBody'),
    },
    [PUSH_STATUS.NEVER_ASKED]: {
      title: t('push.offerTitle'),
      body:  t('push.offerBody'),
    },
  }[status];

  // bottom-[92px] clears the 72px tab bar plus its safe-area padding. At
  // bottom-4 this card sat on top of the tab bar, which is both unreadable and a
  // reason to dismiss it unread.
  return (
    <div className="fixed bottom-[92px] sm:bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:max-w-sm z-50
                    bg-white border border-slate-200 rounded-2xl p-4
                    shadow-[0_14px_34px_-12px_rgb(15_32_45_/_0.22)]">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-[10px] bg-sky-50 text-sky-600 grid place-items-center flex-shrink-0">
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-slate-900">{copy.title}</h3>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{copy.body}</p>

          {iosNeedsInstall && (
            <ol className="mt-2 text-xs text-slate-600 space-y-0.5 list-decimal list-inside">
              <li>{t('push.iosStep1')}</li>
              <li>{t('push.iosStep2')}</li>
              <li>{t('push.iosStep3')}</li>
            </ol>
          )}

          {/* Only offer the button when pressing it can actually produce a
              prompt. For denied/unsupported/iOS it would do nothing. */}
          {canPrompt(status) && (
            <button
              onClick={handleEnable}
              disabled={busy}
              className="mt-3 w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500
                         disabled:opacity-60 text-white text-sm font-bold transition-colors
                         active:translate-y-px"
            >
              {busy ? t('push.enabling') : t('push.enable')}
            </button>
          )}

          {/* The route that needs no permission, so it is offered in every state
              — including the two where the button above cannot exist. */}
          <form onSubmit={saveEmail} className="mt-3 flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-500">
              {canPrompt(status) ? t('reach.emailLabelOr') : t('reach.emailLabel')}
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('reach.emailPh')}
                className="flex-1 min-w-0 h-10 px-2.5 rounded-lg bg-slate-50 border border-slate-200
                           text-xs font-medium text-slate-900 placeholder-slate-400
                           focus:ring-2 focus:ring-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !email.trim()}
                className="h-10 px-3 rounded-lg bg-white border border-slate-300 text-xs font-bold
                           text-slate-700 hover:bg-slate-50 disabled:opacity-50
                           transition-colors active:translate-y-px flex-shrink-0"
              >
                {t('reach.emailSave')}
              </button>
            </div>
          </form>
        </div>
        <button
          onClick={close}
          aria-label={t('push.dismiss')}
          className="text-slate-400 hover:text-slate-600 flex-shrink-0 -mt-1 -mr-1 p-1"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default ReachPrompt;
