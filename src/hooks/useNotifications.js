import { useState, useEffect } from 'react';
import {
  collection, query, where, orderBy, limit,
  onSnapshot, updateDoc, doc, writeBatch, getDocs
} from 'firebase/firestore';
import { db } from '../firebase';

/** Firestore caps a batch at 500 writes. */
const BATCH_LIMIT = 450;

/**
 * useNotifications — real-time in-app notification feed for a user.
 * Listens to Firestore: notifications/{userName}/items
 */
export const useNotifications = (userName) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount,   setUnreadCount]   = useState(0);

  useEffect(() => {
    if (!userName) return;

    const q = query(
      collection(db, 'notifications', userName, 'items'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsub = onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setNotifications(items);
      setUnreadCount(items.filter((n) => !n.readAt).length);
    });

    return () => unsub();
  }, [userName]);

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.readAt);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', userName, 'items', n.id), { readAt: Date.now() });
    });
    await batch.commit();
  };

  const markRead = async (id) => {
    await updateDoc(doc(db, 'notifications', userName, 'items', id), { readAt: Date.now() });
  };

  /**
   * Delete every notification, not just the 50 the feed listens to.
   *
   * Mark-all-read was the only bulk action, which left inboxes holding hundreds
   * of rows — the client-side notifier used to fire once per open tab per five
   * minutes, so a single overdue session could leave a dozen identical "Time's
   * Up!" rows. Reading them does not make them go away.
   *
   * Pages through the collection rather than reusing `notifications`, and
   * commits in batches because Firestore caps a batch at 500 writes.
   */
  const clearAll = async () => {
    if (!userName) return 0;
    const items = collection(db, 'notifications', userName, 'items');
    let deleted = 0;
    for (;;) {
      const snap = await getDocs(query(items, orderBy('createdAt', 'desc'), limit(BATCH_LIMIT)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += snap.size;
      if (snap.size < BATCH_LIMIT) break;
    }
    return deleted;
  };

  return { notifications, unreadCount, markAllRead, markRead, clearAll };
};
