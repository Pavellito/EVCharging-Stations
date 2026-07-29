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

/**
 * Adaptive Card severities, which is all the colour the format gives you: each
 * one tints a container's background and can colour a TextBlock. They map onto
 * the app's own palette by meaning, not by hex — "attention" is Teams' red, and
 * red in this app means you are blocking someone.
 */
const GOOD = "good", WARN = "warning", BAD = "attention", INFO = "accent";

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
        lead: `Until ${hhmm(e.endsAt)}`,
        severity: INFO,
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
        lead: e.waiting?.length ? `${e.waiting[0]} is next` : "Free now",
        severity: GOOD,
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
        lead: `Now until ${hhmm(e.endsAt)}`,
        severity: WARN,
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
        title: `${user} is over at ${station}`,
        lead: `${fmtDuration(e.overdueMinutes)} over`,
        severity: BAD,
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
        lead: e.slot ? ascii(e.slot) : "",
        severity: INFO,
        facts: [
          { name: "Slot", value: e.slot || "" },
          ...(e.duration ? [{ name: "Length", value: fmtDuration(e.duration) }] : []),
        ].filter((f) => f.value),
      };

    case "bookingCancelled":
      return {
        title: `${user} cancelled a booking at ${station}`,
        severity: INFO,
        facts: e.slot ? [{ name: "Was", value: e.slot }] : [],
      };

    case "snoozed":
      return {
        title: `${user} snoozed the reminder at ${station}`,
        lead: `${fmtDuration(e.snoozeMinutes)} of quiet`,
        severity: BAD,
        facts: [
          ...(e.endedAt ? [{ name: "Slot ended", value: hhmm(e.endedAt) }] : []),
          waitingFact(e.waiting),
        ],
      };

    case "confirmedTurn":
      return {
        title: `${user} confirmed their turn at ${station}`,
        severity: GOOD,
        facts: [{ name: "Behind them", value: e.waiting?.length ? `${e.waiting.length}` : "nobody" }],
      };

    // An admin announcement. No facts: the message is the whole point, and a
    // fact table under a one-line notice reads like a form.
    case "announcement":
      return { title: ascii(e.message) || "EV Charging", severity: INFO, facts: [] };

    case "onTheWay":
      return {
        title: `${user} is on the way to ${station}`,
        lead: `ETA ${fmtDuration(e.etaMinutes)}`,
        severity: INFO,
        facts: [],
      };

    default:
      return {
        title: e.message ? `${user} - ${station}` : `EV Charging - ${station}`,
        severity: INFO,
        facts: e.message ? [{ name: "Note", value: e.message }] : [],
      };
  }
};

/**
 * Build the card.
 *
 * Adaptive Card rather than the old MessageCard, which supported one colour —
 * the thin stripe along the top — and rendered every fact at the same size, so a
 * post about a 40-minute overrun looked exactly like one about a booking.
 *
 * What the format actually gives you, and what is used here:
 *   - a tinted header container (bleed to the card edges) carrying the severity,
 *     the same tint-not-fill treatment the app uses on screen;
 *   - three type sizes, so the title, the one number that matters and the detail
 *     are not equals;
 *   - a FactSet for the detail, which Teams aligns into columns for us;
 *   - one action button.
 *
 * What it does not give you, at all: animation, transitions, CSS. An animated GIF
 * in an Image element is the only thing in Teams that moves, and a work channel
 * is the wrong place for it.
 *
 * The envelope is the shape the Power Automate "Workflows" webhook expects. Text
 * is still folded to ASCII — the trigger mangles the rest on ingestion whatever
 * the card format.
 */
export const buildTeamsCard = (e, appUrl) => {
  const { title, lead, severity, facts } = describe(e);
  const clean = (facts || [])
    .map((f) => ({ title: ascii(f.name), value: ascii(f.value) }))
    .filter((f) => f.value);

  const body = [
    {
      type: "Container",
      style: severity,
      bleed: true,
      items: [{
        type: "TextBlock",
        text: ascii(title),
        weight: "Bolder",
        size: "Medium",
        wrap: true,
      }],
    },
  ];

  if (lead) {
    body.push({
      type: "TextBlock",
      text: ascii(lead),
      size: "ExtraLarge",
      weight: "Bolder",
      // Teams' own semantic colours; "accent" is its link blue, which reads as
      // in-progress next to good and attention.
      color: severity === "warning" ? "Warning" : severity === "attention" ? "Attention"
           : severity === "good" ? "Good" : "Accent",
      spacing: "Medium",
      wrap: true,
    });
  }

  if (clean.length) {
    body.push({ type: "FactSet", facts: clean, spacing: lead ? "Small" : "Medium" });
  }

  return {
    type: "message",
    attachments: [{
      contentType: "application/vnd.microsoft.card.adaptive",
      contentUrl: null,
      content: {
        $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
        type: "AdaptiveCard",
        version: "1.4",
        // Full width or the card sits in a narrow column with the facts wrapping.
        msteams: { width: "Full" },
        body,
        ...(appUrl ? {
          actions: [{ type: "Action.OpenUrl", title: "Open EV Charging", url: appUrl }],
        } : {}),
      },
    }],
  };
};
