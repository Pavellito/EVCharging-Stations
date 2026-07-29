import React from "react";
import { Zap, List, Bell, User } from "lucide-react";
import { useI18n } from "../i18n";

export const TABS = { NOW: "now", CHARGERS: "chargers", INBOX: "inbox", ME: "me" };

/**
 * Bottom tab bar — replaces the eight controls that lived in the header.
 *
 * Per the UX handoff: 72px tall plus bottom safe-area padding, white on a
 * slate-200 top border, four equal columns. Each item is a 20px Lucide icon
 * over an 11px label. Inactive slate-400; active sky-600 with a 700 label —
 * except that Now turns red-600 while the user has an overdue session, so the
 * thing that needs them is visible from any tab.
 */
export const TabBar = ({ active, onChange, unreadCount = 0, overdue = false }) => {
  const { t } = useI18n();

  const items = [
    { id: TABS.NOW,      Icon: Zap,  label: t("tab.now") },
    { id: TABS.CHARGERS, Icon: List, label: t("tab.chargers") },
    { id: TABS.INBOX,    Icon: Bell, label: t("tab.inbox"), badge: unreadCount },
    { id: TABS.ME,       Icon: User, label: t("tab.me") },
  ];

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200
                 grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      aria-label={t("tab.aria")}
    >
      {items.map(({ id, Icon, label, badge }) => {
        const isActive = active === id;
        // Now goes red while overdue — the one state that must reach the user
        // wherever they are in the app.
        const tone = isActive
          ? (id === TABS.NOW && overdue ? "text-red-600" : "text-sky-600")
          : "text-slate-400";

        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={isActive ? "page" : undefined}
            className={`relative h-[72px] flex flex-col items-center justify-center gap-1
                        transition-colors duration-150 active:translate-y-px
                        focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500
                        focus-visible:ring-inset ${tone}`}
          >
            <span className="relative">
              <Icon size={20} strokeWidth={2} absoluteStrokeWidth={false} />
              {badge > 0 && (
                <span className="absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full
                                 bg-red-600 text-white text-[10px] font-bold
                                 grid place-items-center font-data">
                  {badge > 9 ? "9+" : badge}
                </span>
              )}
            </span>
            <span className={`text-[11px] leading-none ${isActive ? "font-bold" : "font-semibold"}`}>
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export default TabBar;
