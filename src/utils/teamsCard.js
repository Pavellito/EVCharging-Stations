/**
 * The Teams channel card, in one place.
 *
 * The old card said this:
 *
 *     EV Charging - Occupied
 *     Station27
 *     User      Pavel Rabin
 *     Status    Occupied
 *     Duration  90 min
 *
 * Three of those five lines are the same fact, "Occupied" is jargon for "someone
 * plugged in", the station is identified by its Firestore document id rather
 * than its name, and the thing a channel actually wants to know — when does this
 * charger come free, and is anyone waiting — is absent.
 *
 * So the card is built from an *event* rather than a status field: the title is
 * the sentence a person would say, and the facts are only what that event
 * changes. Nothing repeats the title.
 *
 * ASCII ONLY. The Power Automate "when a Teams webhook request is received"
 * trigger strips non-ASCII on ingestion: emoji become "?", an em dash becomes a
 * replacement character, and Hebrew station names would come through as mojibake.
 * That used to be a comment asking callers to remember; `ascii()` now enforces
 * it, because a station named in Hebrew is a plausible thing to exist.
 *
 * Mirrored server-side in netlify/functions/lib/sessionCore.js — keep the two in
 * step. The client owns starts, releases, extends and bookings; the server owns
 * the overdue escalation ladder.
 */

/** Fold to plain ASCII so Power Automate cannot mangle it. */
export const ascii = (s) =>
  String(s ?? "")
    .replace(/[‐-―]/g, "-")      // dashes of every width
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[←-⇿]/g, "->")
    .replace(/·/g, "-")               // the app's metadata separator
    .replace(/[^\x20-\x7E]/g, "")          // emoji, Hebrew, anything left
    .replace(/\s+/g, " ")
    .trim();

export const hhmm = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 90 -> "1h 30m", 45 -> "45m". Reads faster than "90 min" at a glance. */
export const fmtDuration = (min) => {
  const m = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h}h ${m % 60}m` : `${h}h`) : `${m}m`;
};

const COLOR = {
  free:     "059669",   // emerald - act
  progress: "0284C7",   // sky - in progress
  overdue:  "DC2626",   // red - you are blocking someone
  booked:   "6366F1",   // indigo - booked
};

const waitingFact = (names) => ({
  name: "Waiting",
  value: names?.length ? `${names.length} - ${names.join(", ")}` : "nobody",
});

/**
 * @param {object} e
 * @param {"started"|"released"|"extended"|"overdue"|"booked"|"bookingCancelled"|"onTheWay"} e.event
 * @returns {{ title: string, color: string, facts: {name:string,value:string}[] }}
 */
const describe = (e) => {
  // Fold before choosing, not after: a Hebrew station name folds to nothing, and
  // "started charging at" with a blank on the end is worse than falling back to
  // the document id, which is always ASCII.
  const station = ascii(e.stationName) || ascii(e.stationId) || "a charger";
  const user = ascii(e.user) || "Someone";

  switch (e.event) {
    case "started":
      return {
        title: `${user} started charging at ${station}`,
        color: COLOR.progress,
        facts: [
          { name: "Until", value: `${hhmm(e.endsAt)} (${fmtDuration(e.duration)})` },
          waitingFact(e.waiting),
        ],
      };

    case "released": {
      // How they did against what they booked is the one number worth printing
      // here: it is what the Stats screen scores, and a channel is where the
      // habit actually forms.
      const used = Number(e.usedMinutes);
      const planned = Number(e.duration);
      const delta = Number.isFinite(used) && planned ? used - planned : null;
      const against =
        delta === null ? fmtDuration(used)
          : delta <= -1 ? `${fmtDuration(used)} of ${fmtDuration(planned)} booked (${fmtDuration(-delta)} early)`
            : delta >= 1 ? `${fmtDuration(used)} of ${fmtDuration(planned)} booked (${fmtDuration(delta)} over)`
              : `${fmtDuration(used)}, bang on`;
      return {
        title: `${station} is free again`,
        color: COLOR.free,
        facts: [
          { name: "Was", value: user },
          { name: "Used", value: against },
          { name: "Next up", value: e.waiting?.length ? e.waiting[0] : "nobody waiting" },
        ],
      };
    }

    case "extended":
      return {
        title: `${user} extended at ${station} by ${fmtDuration(e.addedMinutes)}`,
        color: COLOR.progress,
        facts: [
          { name: "Now until", value: `${hhmm(e.endsAt)} (${fmtDuration(e.duration)} total)` },
          waitingFact(e.waiting),
        ],
      };

    case "overdue": {
      // The ladder is legible: the card says which rung this is and what the
      // next one does, so nobody has to know sessionCore to read it.
      const nextStep = {
        1: "At 20 min over, everyone waiting gets a direct message.",
        2: "At 30 min over this goes out again, marked urgent.",
        3: "This is the last automatic message.",
      }[e.level] || "";
      return {
        title: `${user} is ${fmtDuration(e.overdueMinutes)} over at ${station}`,
        color: COLOR.overdue,
        facts: [
          { name: "Slot ended", value: `${hhmm(e.endedAt)} (${fmtDuration(e.overdueMinutes)} ago)` },
          waitingFact(e.waiting),
          { name: "Asked to", value: "unplug and move the car" },
          ...(nextStep ? [{ name: "If nothing changes", value: nextStep }] : []),
        ],
      };
    }

    case "booked":
      return {
        title: `${user} booked ${station}`,
        color: COLOR.booked,
        facts: [
          { name: "Slot", value: e.slot || "" },
          ...(e.duration ? [{ name: "Length", value: fmtDuration(e.duration) }] : []),
        ].filter((f) => f.value),
      };

    case "bookingCancelled":
      return {
        title: `${user} cancelled a booking at ${station}`,
        color: COLOR.booked,
        facts: e.slot ? [{ name: "Was", value: e.slot }] : [],
      };

    case "snoozed":
      return {
        title: `${user} snoozed the reminder at ${station} for ${fmtDuration(e.snoozeMinutes)}`,
        color: COLOR.overdue,
        facts: [
          ...(e.endedAt ? [{ name: "Slot ended", value: hhmm(e.endedAt) }] : []),
          waitingFact(e.waiting),
        ],
      };

    case "confirmedTurn":
      return {
        title: `${user} confirmed their turn at ${station}`,
        color: COLOR.progress,
        facts: [{ name: "Behind them", value: e.waiting?.length ? `${e.waiting.length}` : "nobody" }],
      };

    // An admin announcement. No facts: the message is the whole point, and a
    // fact table under a one-line notice reads like a form.
    case "announcement":
      return { title: e.message || "EV Charging", color: COLOR.progress, facts: [] };

    case "onTheWay":
      return {
        title: `${user} is on the way to ${station}`,
        color: COLOR.progress,
        facts: [{ name: "ETA", value: fmtDuration(e.etaMinutes) }],
      };

    default:
      return {
        title: e.message ? `${user} - ${station}` : `EV Charging - ${station}`,
        color: COLOR.progress,
        facts: e.message ? [{ name: "Note", value: e.message }] : [],
      };
  }
};

/**
 * Build the MessageCard body. `appUrl` adds an "Open EV Charging" button — a
 * channel post about a charger is useless if acting on it means hunting for the
 * tab.
 */
export const buildTeamsCard = (e, appUrl) => {
  const { title, color, facts } = describe(e);
  const clean = facts
    .map((f) => ({ name: ascii(f.name), value: ascii(f.value) }))
    .filter((f) => f.value);

  return {
    "@type": "MessageCard",
    "@context": "https://schema.org/extensions",
    summary: ascii(title),
    themeColor: color,
    sections: [{
      activityTitle: ascii(title),
      ...(e.note ? { activitySubtitle: ascii(e.note) } : {}),
      facts: clean,
      markdown: false,
    }],
    ...(appUrl ? {
      potentialAction: [{
        "@type": "OpenUri",
        name: "Open EV Charging",
        targets: [{ os: "default", uri: appUrl }],
      }],
    } : {}),
  };
};
