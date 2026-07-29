import React, { useState, useEffect } from 'react';
import { isSupported } from 'firebase/messaging';
import { initPush } from '../pushClient';
import { useI18n } from '../i18n';
import { diagnosePush, canPrompt, isIOS, isStandalone, PUSH_STATUS } from '../utils/pushStatus';

/**
 * Notification setup prompt.
 *
 * Replaces a card that had two dead ends:
 *   - It bailed on `permission === 'unsupported'` BEFORE rendering the iOS
 *     "Add to Home Screen" instructions, so the only users who needed those
 *     instructions were the ones guaranteed not to see them.
 *   - When permission was already denied, its Enable button called
 *     requestPermission() again. A blocked site cannot re-prompt, so the click
 *     did nothing, silently, forever.
 *
 * Now each state gets the guidance that can actually resolve it.
 */
const PushSetup = ({ user }) => {
  const { t } = useI18n();
  const [status, setStatus] = useState(null);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('pushSetupDismissed') === '1'
  );
  const [busy, setBusy] = useState(false);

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

  const close = () => {
    sessionStorage.setItem('pushSetupDismissed', '1');
    setDismissed(true);
  };

  if (!user?.name || dismissed || status === null) return null;
  if (status === PUSH_STATUS.GRANTED) return null;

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

  return (
    <div className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:max-w-sm z-50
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

export default PushSetup;
