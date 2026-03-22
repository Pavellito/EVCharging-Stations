import { useState, useEffect } from 'react';
import {
  collection, query, where, orderBy, limit,
  onSnapshot, updateDoc, doc, writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';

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

  return { notifications, unreadCount, markAllRead, markRead };
};
