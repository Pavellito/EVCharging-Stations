import { db } from "../firebase";
import { sendPushToUser } from "./push";
import { sendTeamsDM } from "./teams";
import { writeInboxItem } from "./inbox";

/**
 * deliver — send one notification to one person across the channels it warrants.
 *
 * Mirrors `deliver()` in netlify/functions/lib/sessionCore.js. Keep the two in
 * step: the server owns overdue and coming-soon, the client owns turn handoffs
 * and waitlist changes, and a user should not be able to tell which fired.
 *
 * Channel policy — call sites used to fan out to all four inline for every
 * event, which is what made the app noisy:
 *
 *   inbox  always — passive, nothing buzzes, so nothing is ever "lost"
 *   push   only when the user has to do something
 *   dm     only when the matter is time-boxed or they are blocking someone
 *   channel  escalation only, and never from here (see notifyTeams directly)
 *
 * sendPushToUser and sendTeamsDM each apply the user's quiet hours, so a muted
 * user still accrues inbox items and simply is not interrupted.
 */
export const deliver = async ({ userName, type, title, body, dmBody, push = false, dm = false }) => {
  if (!userName) return;

  await writeInboxItem({ userName, type, title, body });

  const jobs = [];
  if (push) jobs.push(sendPushToUser({ db, userName, title, body }));
  if (dm)   jobs.push(sendTeamsDM({ db, userName, title, message: dmBody || body }));
  await Promise.all(jobs);
};
