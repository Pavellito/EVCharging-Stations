import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { he as heLocale } from 'date-fns/locale';
import { useI18n } from '../i18n';

const TYPE_ICON = {
  'station-occupied':  '🔌',
  'station-free':      '✅',
  'your-turn':         '🔔',
  'coming-soon':       '⚡',
  'time-up':           '⏰',
  'booking-confirmed': '📅',
  'booking-cancelled': '❌',
  'booking-expired':   '⌛',
};

const NotificationItem = ({ notification, onRead, dateLocale }) => {
  const icon    = TYPE_ICON[notification.type] || '📡';
  const isUnread = !notification.readAt;

  return (
    <button
      onClick={() => onRead(notification.id)}
      className={`w-full text-left flex gap-3 p-3 rounded-xl transition-colors ${
        isUnread ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-slate-50'
      }`}
    >
      <span className="text-xl flex-shrink-0 mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-semibold truncate ${isUnread ? 'text-slate-900' : 'text-slate-600'}`}>
          {notification.title}
        </div>
        <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{notification.body}</div>
        <div className="text-[10px] text-slate-400 mt-1">
          {formatDistanceToNow(notification.createdAt, { addSuffix: true, locale: dateLocale })}
        </div>
      </div>
      {isUnread && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 mt-2" />}
    </button>
  );
};

export const NotificationDrawer = ({ isOpen, onClose, notifications, unreadCount, onMarkAllRead, onMarkRead, inline = false }) => {
  const { t, lang } = useI18n();
  const dateLocale = lang === 'he' ? heLocale : undefined;

  // `inline` renders the panel as ordinary page content for the Inbox tab
  // instead of a floating overlay. Same body, different chrome — so the tab
  // and the legacy drawer cannot drift apart.
  const Shell = inline
    ? ({ children }) => (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden max-w-2xl">
          {children}
        </div>
      )
    : ({ children }) => (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, x: 20, y: -10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: 20, y: -10 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed top-16 right-4 z-50 w-80 bg-white rounded-2xl shadow-2xl shadow-black/20 border border-slate-100 overflow-hidden"
          >
            {children}
          </motion.div>
        </>
      );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <Shell>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-800">{t('notif.title')}</h3>
                {unreadCount > 0 && (
                  <span className="text-xs font-bold bg-blue-500 text-white px-1.5 py-0.5 rounded-full">
                    {unreadCount}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={onMarkAllRead}
                  className="text-xs text-blue-600 font-medium hover:text-blue-700 transition-colors"
                >
                  {t('notif.markAllRead')}
                </button>
              )}
            </div>

            {/* List */}
            <div className="overflow-y-auto max-h-96 p-2">
              {notifications.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <div className="text-3xl mb-2">🔕</div>
                  <p className="text-sm font-medium">{t('notif.empty')}</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <NotificationItem key={n.id} notification={n} onRead={onMarkRead} dateLocale={dateLocale} />
                ))
              )}
            </div>
          </Shell>
        </>
      )}
    </AnimatePresence>
  );
};
