import React from "react";
import { AlertCircle, Zap, Calendar, Check, X, Bell } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "../i18n";
import { useStationLogic } from "../hooks/useStationLogic";

/**
 * Inbox — promoted from a floating drawer to a tab, per handoff 1d.
 *
 * Two deliberate departures from the old drawer:
 *
 *   Absolute times, not "2 hours ago". For a decision about a car park,
 *   "14:32" beats a relative distance — you are working out whether to walk
 *   down now, and relative time makes you do arithmetic.
 *
 *   Typed icon tiles, not emoji. The type already drives colour elsewhere in
 *   the app; reusing it here means an overdue row reads as urgent at a glance.
 */
const TYPE_STYLE = {
  "time-up":           { Icon: AlertCircle, tile: "bg-red-50 text-red-600",       dot: "bg-red-500",     urgent: true },
  "overdue":           { Icon: AlertCircle, tile: "bg-red-50 text-red-600",       dot: "bg-red-500",     urgent: true },
  "station-blocked":   { Icon: AlertCircle, tile: "bg-red-50 text-red-600",       dot: "bg-red-500",     urgent: true },
  "your-turn":         { Icon: Zap,         tile: "bg-emerald-50 text-emerald-600", dot: "bg-emerald-500" },
  "coming-soon":       { Icon: Zap,         tile: "bg-emerald-50 text-emerald-600", dot: "bg-emerald-500" },
  "station-free":      { Icon: Zap,         tile: "bg-emerald-50 text-emerald-600", dot: "bg-emerald-500" },
  "booking-confirmed": { Icon: Calendar,    tile: "bg-indigo-50 text-indigo-600",  dot: "bg-indigo-500" },
  "booking-cancelled": { Icon: X,           tile: "bg-slate-100 text-slate-500",   dot: "bg-slate-400" },
  "booking-expired":   { Icon: X,           tile: "bg-slate-100 text-slate-500",   dot: "bg-slate-400" },
  "station-occupied":  { Icon: Check,       tile: "bg-slate-100 text-slate-500",   dot: "bg-slate-400" },
  "enable-push":       { Icon: Bell,        tile: "bg-amber-50 text-amber-700",    dot: "bg-amber-500" },
};
const FALLBACK = { Icon: Check, tile: "bg-slate-100 text-slate-500", dot: "bg-slate-400" };

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Group into Today / Yesterday / an absolute date, newest group first. */
const groupByDay = (items, t, lang) => {
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const today = startOfDay(Date.now());
  const day   = 86_400_000;
  const map   = new Map();

  for (const n of items) {
    const key = startOfDay(n.createdAt);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(n);
  }
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([key, rows]) => ({
      key,
      label:
        key === today        ? t("inbox.today") :
        key === today - day  ? t("inbox.yesterday") :
        new Date(key).toLocaleDateString(lang === "he" ? "he-IL" : undefined,
                                         { day: "numeric", month: "short" }),
      rows,
    }));
};

export const Inbox = ({ notifications = [], unreadCount = 0, onMarkAllRead, onMarkRead, onClearAll, actions }) => {
  const { t, lang } = useI18n();
  const groups = groupByDay(notifications, t, lang);

  /**
   * Clearing is destructive and unrecoverable, so it asks first — as an action
   * toast, not a window.confirm, matching the rest of the app.
   */
  const confirmClear = () => {
    toast(t("notif.clearConfirm"), {
      action: {
        label: t("confirm.yes"),
        onClick: async () => {
          const n = await onClearAll?.();
          toast.success(t("notif.cleared", { n: n ?? 0 }));
        },
      },
      cancel: { label: t("confirm.no"), onClick: () => {} },
    });
  };

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      {notifications.length > 0 && (
        <div className="flex items-center gap-4 -mt-2">
          {unreadCount > 0 && (
            <button
              onClick={onMarkAllRead}
              className="text-xs font-bold text-sky-600 hover:text-sky-700"
            >
              {t("notif.markAllRead")}
            </button>
          )}
          {/* Reading a hundred duplicate rows does not make them go away, so
              this is a separate action rather than a stronger mark-all-read. */}
          <button
            onClick={confirmClear}
            className="text-xs font-bold text-slate-500 hover:text-red-600 transition-colors"
          >
            {t("notif.clearAll")}
          </button>
        </div>
      )}

      {groups.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl py-14 text-center">
          <p className="text-sm font-medium text-slate-400">{t("notif.empty")}</p>
        </div>
      )}

      {groups.map(({ key, label, rows }) => (
        <section key={key} className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400 px-1">
            {label}
          </span>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {rows.map((n, i) => {
              const style  = TYPE_STYLE[n.type] || FALLBACK;
              const unread = !n.readAt;
              const Icon   = style.Icon;
              // Only an unresolved overdue row is worth acting on from here.
              const showActions = style.urgent && unread && actions;

              return (
                <div
                  key={n.id}
                  onClick={() => unread && onMarkRead(n.id)}
                  className={`flex gap-3 p-3.5 cursor-pointer transition-colors
                              ${i > 0 ? "border-t border-[#EEF2F6]" : ""}
                              ${unread && style.urgent ? "bg-[#FFFBFB]" : "bg-white"}
                              hover:bg-slate-50`}
                >
                  <span className={`w-[34px] h-[34px] rounded-[10px] grid place-items-center
                                    flex-shrink-0 ${style.tile}`}>
                    <Icon size={17} strokeWidth={2} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">{n.body}</p>

                    {showActions && (
                      <div className="flex gap-2 mt-2.5">
                        <button
                          onClick={(e) => { e.stopPropagation(); actions.onRelease(); }}
                          className="h-8 px-3 rounded-lg bg-red-600 text-white text-xs font-bold
                                     hover:bg-red-500 transition-colors active:translate-y-px"
                        >
                          {t("overdue.unplugged")}
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); actions.onSnooze(); }}
                          className="h-8 px-3 rounded-lg border border-slate-200 text-slate-600
                                     text-xs font-bold hover:bg-slate-50 transition-colors
                                     active:translate-y-px"
                        >
                          {t("overdue.snooze")}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <span className="font-data text-[11px] font-bold text-slate-400">
                      {hhmm(n.createdAt)}
                    </span>
                    {unread && <span className={`w-2 h-2 rounded-full ${style.dot}`} />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

/**
 * Inbox with the overdue row's actions live.
 *
 * Split out because the handlers come from useStationLogic, which needs a
 * station — and hooks cannot be called conditionally. Mounting this variant
 * only when the user actually has an overdue session keeps the plain Inbox
 * hook-free for everyone else.
 */
export const InboxWithActions = ({ station, user, ...rest }) => {
  const { handleStatusChange, handleSnoozeOverdue } = useStationLogic(station, user);
  return (
    <Inbox
      {...rest}
      actions={{
        onRelease: () => handleStatusChange("Free"),
        onSnooze:  () => handleSnoozeOverdue(5),
      }}
    />
  );
};

export default Inbox;
