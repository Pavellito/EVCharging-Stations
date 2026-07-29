import {
  collection, doc, getDoc, getDocs, query, where,
  writeBatch, deleteDoc, setDoc,
} from "firebase/firestore";
import { db } from "../firebase";

/**
 * Merge sourceName into targetName.
 *  - moves sessions
 *  - unions push tokens (dedupes)
 *  - rewrites station.user / waitingList[].name / bookings[].user
 *  - fills missing target profile fields from source (email, car, avatar, etc.)
 *  - deletes the source user doc + pushTokens
 *
 * Note: source's notifications/{name}/items subcollection is left behind
 * (Firestore can't recursively delete from the client). If source signs in
 * again with the same name we re-use the doc; the old inbox items would be
 * visible to them. Acceptable for an admin merge tool.
 */
export async function mergeUsers(sourceName, targetName) {
  if (!sourceName || !targetName) throw new Error("Missing source or target name");
  if (sourceName === targetName)  throw new Error("Source and target are the same user");

  const stats = { sessions: 0, stations: 0, tokens: 0 };

  // ── 1. Fill in target profile from source where missing ───────────────────
  const [srcUserSnap, tgtUserSnap] = await Promise.all([
    getDoc(doc(db, "users", sourceName)),
    getDoc(doc(db, "users", targetName)),
  ]);
  if (srcUserSnap.exists()) {
    const src = srcUserSnap.data();
    const tgt = tgtUserSnap.exists() ? tgtUserSnap.data() : {};
    const fill = {};
    for (const k of ["email", "carBrand", "carModel", "carColor", "avatarEmoji", "avatarColor", "quietHours", "dailyDigest", "teamsDm"]) {
      if ((tgt[k] === undefined || tgt[k] === "" || tgt[k] === null) && src[k] !== undefined && src[k] !== "" && src[k] !== null) {
        fill[k] = src[k];
      }
    }
    if (Object.keys(fill).length > 0) {
      await setDoc(doc(db, "users", targetName), { ...fill, updatedAt: Date.now() }, { merge: true });
    }
  }

  // ── 2. Merge push tokens ─────────────────────────────────────────────────
  const [srcTokSnap, tgtTokSnap] = await Promise.all([
    getDoc(doc(db, "pushTokens", sourceName)),
    getDoc(doc(db, "pushTokens", targetName)),
  ]);
  const readTokens = (snap) => {
    if (!snap.exists()) return [];
    const d = snap.data();
    if (Array.isArray(d.tokens)) return d.tokens.filter(Boolean);
    if (d.token) return [d.token];
    return [];
  };
  const srcTokens = readTokens(srcTokSnap);
  const tgtTokens = readTokens(tgtTokSnap);
  const merged    = Array.from(new Set([...tgtTokens, ...srcTokens]));
  stats.tokens    = merged.length;
  if (merged.length > 0) {
    await setDoc(doc(db, "pushTokens", targetName), { tokens: merged, mergedAt: Date.now() }, { merge: true });
  }
  if (srcTokSnap.exists()) {
    try { await deleteDoc(doc(db, "pushTokens", sourceName)); } catch {}
  }

  // ── 3. Reassign sessions ─────────────────────────────────────────────────
  const sessSnap = await getDocs(query(collection(db, "sessions"), where("userName", "==", sourceName)));
  let batch = writeBatch(db);
  let pending = 0;
  const commits = [];
  for (const d of sessSnap.docs) {
    batch.update(d.ref, { userName: targetName });
    pending++;
    if (pending >= 400) { commits.push(batch.commit()); batch = writeBatch(db); pending = 0; }
  }
  if (pending > 0) commits.push(batch.commit());
  await Promise.all(commits);
  stats.sessions = sessSnap.size;

  // ── 4. Rewrite station references (occupied user / waitlist / bookings) ──
  const stSnap = await getDocs(collection(db, "stations"));
  const stBatch = writeBatch(db);
  let stChanged = 0;
  for (const s of stSnap.docs) {
    const data = s.data();
    const updates = {};
    if (data.user === sourceName) updates.user = targetName;

    if (Array.isArray(data.waitingList)) {
      let changed = false;
      const wl = data.waitingList.map((e) => {
        if (e && e.name === sourceName) { changed = true; return { ...e, name: targetName }; }
        return e;
      });
      if (changed) updates.waitingList = wl;
    }

    if (Array.isArray(data.bookings)) {
      let changed = false;
      const bks = data.bookings.map((b) => {
        if (b && b.user === sourceName) {
          changed = true;
          const newId = typeof b.id === "string" && b.id.startsWith(sourceName + "-")
            ? targetName + b.id.slice(sourceName.length)
            : b.id;
          return { ...b, user: targetName, id: newId };
        }
        return b;
      });
      if (changed) updates.bookings = bks;
    }

    if (Object.keys(updates).length > 0) { stBatch.update(s.ref, updates); stChanged++; }
  }
  if (stChanged > 0) await stBatch.commit();
  stats.stations = stChanged;

  // ── 5. Delete source user doc ────────────────────────────────────────────
  try { await deleteDoc(doc(db, "users", sourceName)); } catch {}

  return stats;
}

/**
 * Group users by case-folded name. Returns an array of groups; groups with
 * length > 1 are likely duplicates.
 */
export function groupDuplicates(users) {
  const groups = new Map();
  for (const u of users) {
    const key = (u.name || "").trim().toLowerCase();
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(u);
  }
  return Array.from(groups.values()).filter((g) => g.length > 1);
}
