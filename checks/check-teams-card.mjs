/**
 * Checks for the Teams channel card.  npm run check:teams
 *
 * Worth asserting rather than eyeballing: the card is built once and read by a
 * whole channel, the ASCII fold is a hard requirement of the Power Automate
 * trigger (which silently mangles anything else), and none of it is reachable
 * from the app's own UI.
 */
import { buildTeamsCard, ascii, fmtDuration } from "../src/utils/teamsCard.js";

const at = (h, m) => new Date(2026, 6, 29, h, m, 0, 0).getTime();
let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};
// Adaptive Card accessors. The card is wrapped in the Power Automate "Workflows"
// envelope, so everything of interest is under attachments[0].content.
const content = (card) => card.attachments[0].content;
const blocks  = (card) => content(card).body;
const title   = (card) => blocks(card)[0].items[0].text;
const lead    = (card) => blocks(card).find((b) => b.size === "ExtraLarge")?.text;
const style   = (card) => blocks(card)[0].style;
const facts   = (card) => (blocks(card).find((b) => b.type === "FactSet")?.facts || [])
  .map((f) => `${f.title}=${f.value}`);
const action  = (card) => content(card).actions?.[0];

eq("durations read as hours and minutes", [fmtDuration(45), fmtDuration(60), fmtDuration(90), fmtDuration(150)],
   ["45m", "1h", "1h 30m", "2h 30m"]);

// ── the card that prompted this: a session starting ──────────────────────────
const started = buildTeamsCard({
  event: "started", user: "Pavel Rabin", stationId: "Station27", stationName: "Station27",
  duration: 90, endsAt: at(19, 9), waiting: [],
}, "https://EV Charging.example");
eq("start says who and where", title(started), "Pavel Rabin started charging at Station27");
eq("and leads with when it ends", lead(started), "Until 19:09");
eq("start facts add the length, they do not repeat the lead", facts(started),
   ["Booked for=1h 30m", "Waiting=nobody"]);
eq("no fact repeats the lead", facts(started).some((f) => f.includes(lead(started).replace("Until ", ""))), false);
eq("nothing repeats the title", facts(started).some((f) => /Status=/.test(f)), false);
eq("start is informational, not alarm red", style(started), "accent");
eq("card carries a way in", action(started).url, "https://EV Charging.example");
eq("card asks Teams for full width", content(started).msteams.width, "Full");

// ── release scores the session against what was booked ──────────────────────
eq("early release", facts(buildTeamsCard({
  event: "released", user: "Dudi", stationName: "Station26", duration: 120, usedMinutes: 98, waiting: ["Yaniv"],
})), ["Was=Dudi", "Used=1h 38m of 2h booked (22m early)", "Next up=Yaniv"]);
eq("late release", facts(buildTeamsCard({
  event: "released", user: "Dudi", stationName: "Station26", duration: 60, usedMinutes: 75, waiting: [],
}))[1], "Used=1h 15m of 1h booked (15m over)");
eq("release reads as good news", style(buildTeamsCard({ event: "released", stationName: "x" })), "good");

// ── the escalation ladder explains itself ───────────────────────────────────
const tier1 = buildTeamsCard({
  event: "overdue", user: "Shadi", stationName: "Shadi Station",
  endedAt: at(13, 30), overdueMinutes: 12, level: 1, waiting: ["Emanuel", "Yaniv"],
});
eq("overdue title", title(tier1), "Shadi is over at Shadi Station");
eq("overdue facts name who waits and what happens next", facts(tier1), [
  "Slot ended=13:30 (12m ago)",
  "Waiting=2 - Emanuel, Yaniv",
  "Asked to=unplug and move the car",
  "If nothing changes=At 20 min over, everyone waiting gets a direct message.",
]);
eq("overdue demands attention", style(tier1), "attention");
eq("overdue leads with the number, not the sentence", lead(tier1), "12m over");
eq("the lead is coloured to match", blocks(tier1).find((b) => b.size === "ExtraLarge").color, "Attention");
eq("last rung says it is the last", facts(buildTeamsCard({
  event: "overdue", user: "Shadi", stationName: "S", endedAt: at(13, 0), overdueMinutes: 31, level: 3, waiting: [],
})).pop(), "If nothing changes=This is the last automatic message.");

// ── extend, booking, eta ────────────────────────────────────────────────────
eq("extend names the new end", title(buildTeamsCard({
  event: "extended", user: "Pavel", stationName: "Station27", addedMinutes: 30, duration: 150, endsAt: at(19, 39),
})), "Pavel extended at Station27 by 30m");
eq("booking", title(buildTeamsCard({
  event: "booked", user: "Yaniv", stationName: "Dudi Station", slot: "Thu 09:30", duration: 120,
})), "Yaniv booked Dudi Station");
// The ETA is the whole point of that card, so it is the lead rather than a fact
// buried under one.
{
  const eta = buildTeamsCard({ event: "onTheWay", user: "Yaniv", stationName: "X", etaMinutes: 5 });
  eq("eta leads", lead(eta), "ETA 5m");
  eq("eta needs no fact table", facts(eta), []);
}

// ── the ASCII fold, which Power Automate makes non-negotiable ────────────────
eq("em dash becomes a hyphen", ascii("slot ended — move it"), "slot ended - move it");
eq("emoji are dropped", ascii("Time's Up! 🔌⚡"), "Time's Up!");
eq("the app's separator survives readably", ascii("Free · nobody waiting"), "Free - nobody waiting");
eq("arrows", ascii("09:30 → 11:30"), "09:30 -> 11:30");
// Nothing survives the fold, so the ASCII document id and a neutral subject
// stand in — better than a sentence with a hole where the charger should be.
eq("non-ASCII names fall back to the id", title(buildTeamsCard({
  event: "started", user: "פאבל", stationId: "Station27",
  stationName: "עמדה ב", duration: 60, endsAt: at(15, 0), waiting: [],
})), "Someone started charging at Station27");

// An admin announcement is the only card with no fact table: the message is the
// whole point, and the channel post is the only route to the people who have no
// email on file and so cannot be DM'd.
const announce = buildTeamsCard({
  event: "announcement",
  message: "EV Charging notifications are off for some of you - open Me and press Turn on.",
}, "https://EV Charging.example");
eq("announcement is just the message", title(announce),
   "EV Charging notifications are off for some of you - open Me and press Turn on.");
eq("announcement carries no facts", facts(announce), []);
eq("announcement still links in", action(announce).title, "Open EV Charging");

console.log(fails ? `\n${fails} check(s) failed` : "\nall Teams card checks passed");
process.exit(fails ? 1 : 0);
