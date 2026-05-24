import { addDoc, collection } from "firebase/firestore";
import { db } from "../firebase";

/**
 * Persist a notification to the in-app inbox so the bell drawer surfaces it.
 * Writes to notifications/{userName}/items with the shape the drawer expects
 * (type used for the icon, title + body for the line item, createdAt for sort,
 * readAt left null so unread badge increments).
 */
export const writeInboxItem = async ({ userName, type, title, body }) => {
  if (!userName) return;
  try {
    await addDoc(collection(db, "notifications", userName, "items"), {
      type, title, body,
      createdAt: Date.now(),
      readAt: null,
    });
  } catch (e) {
    console.warn("inbox write failed:", e);
  }
};
