/**
 * The two pieces of the daily jobs worth checking without a Firestore: which
 * bookings survive the evening reset, and what the morning digest says.
 *
 * Pure, and `now` is always passed in — see checks/check-daily.mjs. Everything
 * else in resetCore and digestCore is I/O against admin SDK calls.
 */

/**
 * Split bookings into the ones the evening reset must keep and the ones it may
 * drop. Only a booking that has already finished is droppable.
 *
 * The reset used to assign `bookings: []` unconditionally. expire-bookings
 * already prunes anything that ended over an hour ago, so in practice the only
 * bookings left for the reset to delete were live or upcoming ones: booking a
 * charger for tomorrow and losing it at 17:00 today made the feature useless
 * across days, silently.
 */
function partitionBookings(bookings, now) {
  const list = Array.isArray(bookings) ? bookings : [];
  const keep = [], drop = [];
  for (const b of list) (Number(b?.end) > now ? keep : drop).push(b);
  return { keep, drop };
}

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit",
  });

/**
 * The morning digest body, for one person.
 *
 * It used to be "{free} of {total} stations are free right now. {n} in use." for
 * everybody — sent at 08:00, when the car park is empty every single day. A
 * notification that says the same thing every morning teaches people to ignore
 * notifications, which is the opposite of what this app needs. Their own
 * bookings are the part worth waking up to.
 */
function digestBody({ bookings = [], free, total }) {
  const mine = [...bookings]
    .sort((a, b) => a.start - b.start)
    .map((b) => `${b.stationName} from ${hhmm(b.start)} to ${hhmm(b.end)}`)
    .join(", ");
  const parkState = free === 0
    ? `All ${total} chargers are busy right now.`
    : `${free} of ${total} chargers are free right now.`;
  return mine ? `You have ${mine}. ${parkState}` : `${parkState} Nothing booked for you today.`;
}

module.exports = { partitionBookings, digestBody, hhmm };
