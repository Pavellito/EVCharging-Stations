<!--
  The uploaded design handoff, vendored verbatim so the spec lives with the code
  it describes. Source bundle: "EV Charging UX redesign direction.zip", which also
  contains the two HTML prototypes ("EV Charging Redesign.dc.html" holds 1a/1b/1c
  and 1d) and the car-brand marks they reference. The HTML is a reference, not
  code to import.

  Build progress against it, newest first: 1b home (this step), Me, Inbox,
  YourTurn, MySession + OverdueBanner, TabBar. Remaining: Stats, then the
  deletions in "Removed on purpose".
-->

# Handoff: EV Charging UX restructure

## Overview

EV Charging (this repo: React 18 + Vite + Tailwind 3.4 + Firestore) currently renders six equal
`StationCard`s in a responsive grid. The redesign restructures the information architecture so the
user's own state — *where am I in the queue and what do I do next* — occupies the top of the screen,
and the six chargers become a compact list. It also replaces the eight-control header with a
four-item bottom tab bar, and turns the overdue state from a card colour into a persistent banner.

Mobile-leading (390pt), desktop follows the same IA at `max-w-3xl` centred.

## About the design files

The files in this bundle are **design references created in HTML** — prototypes of the intended look
and behaviour. They are not production code to copy. The task is to **recreate them inside this
repo's existing environment**: React function components, Tailwind utility classes, `useI18n()` for
copy, `useStationLogic()` for state, Firestore for data. Do not import the HTML.

Two files:

- `EV Charging Today.dc.html` — a faithful recreation of the **current** UI (all six card states).
  Use it as the before/after reference; it is not something to build.
- `EV Charging Redesign.dc.html` — the **new** design. Contains three home-screen directions
  (`1a`, `1b`, `1c`) and one shared set of supporting screens (`1d`).

## Fidelity

**High-fidelity.** Final colours, type, spacing and copy. Recreate pixel-perfectly using Tailwind
utilities. Every value in this document is taken from the prototype; where a value already exists in
the repo (fonts, palette, logos) it is unchanged.

## Which direction to build

| id | Name | Summary | Risk |
|---|---|---|---|
| `1a` | Line card | Queue position as hero card; chargers as 56px rows | Lowest — station list is still recognisably today's grid |
| `1b` | Day timeline | Six chargers as lanes over the next 4 hours, your slot marked | **Recommended.** Answers "when's my turn" *and* "is there a faster charger" |
| `1c` | Now serving | Deli-counter board + numbered ticket; also works on a lobby wall screen | Least flexible if per-station rules diverge later |

`1d` (my session, overdue, turn handoff, inbox, profile, stats) is shared by all three and can be
built first — it is independent of the home-screen choice.

---

## Design tokens

All values are Tailwind 3.4 defaults already available in this repo unless noted. Fonts are
unchanged from `src/index.css` — **Sora** for UI, **JetBrains Mono** (`.font-data`) for every
number.

### Colour

| Role | Hex | Tailwind |
|---|---|---|
| Canvas | `#F4F6F8` | `bg-[#F4F6F8]` (existing) |
| Surface | `#FFFFFF` | `bg-white` |
| Surface, subtle | `#F8FAFC` | `slate-50` |
| Border | `#E2E8F0` | `slate-200` |
| Divider (inside cards) | `#EEF2F6` | custom — `border-slate-100` is the closest default |
| Ink / heading | `#0F172A` | `slate-900` |
| Body | `#475569` | `slate-600` |
| Muted | `#64748B` | `slate-500` |
| Faint | `#94A3B8` | `slate-400` |
| **Act** (free, start, confirm) | `#059669` fill · `#ECFDF5` tint · `#A7F3D0` border · `#047857` text | `emerald-600 / 50 / 200 / 700` |
| **In progress** (charging, queue position) | `#0284C7` fill · `#0EA5E9` bar · `#F0F9FF` tint · `#BAE6FD` border · `#0369A1` text | `sky-600 / 500 / 50 / 200 / 700` |
| **Blocking** (overdue) | `#DC2626` fill · `#FEF2F2` tint · `#FECACA` border | `red-600 / 50 / 200` |
| **Booked** | `#6366F1` bar · `#EEF2FF` tint · `#4338CA` text | `indigo-500 / 50 / 700` |
| **Extend / warning** | `#FFFBEB` tint · `#FDE68A` border · `#B45309` text | `amber-50 / 200 / 700` |
| Out of service | `#94A3B8` on 45° hatch of `#E2E8F0` / `#F1F5F9` | `slate-400 / 200 / 100` |

One accent per state. This replaces the current situation where Occupied, overdue and Free all
carry glow, gradient and depth simultaneously.

### Type scale

| Use | Size / weight / tracking | Font |
|---|---|---|
| Screen title | 24px / 800 / `-0.03em` | Sora |
| Hero answer ("Your turn ≈ 15:35") | 27px / 800 / `-0.03em` | Sora, number in mono |
| Big numeral (queue position, countdown, ticket) | 52–62px / 700 / `-0.04em`, `line-height: 0.85` | JetBrains Mono |
| Card title | 14–15px / 700 | Sora |
| Body | 12–13px / 500, `line-height: 1.5` | Sora |
| Eyebrow label | 11px / 700 / `0.09em`, uppercase, `slate-400` | Sora |
| Stat value | 26px / 700 | JetBrains Mono |
| Tab label | 11px / 600 (700 when active) | Sora |

`font-variant-numeric: tabular-nums` is already global in `src/index.css`. Every clock time,
duration and count uses `.font-data` so timers stop reflowing as digits change.

### Spacing, radius, shadow

- 4px grid. Card inner padding 16–20px. Gap between cards 12px. Screen horizontal padding 16px.
- Radius: buttons and inputs 12px · rows and small cards 14–16px · hero cards 20px · pills full.
- Shadow: **one** resting shadow only — `0 1px 2px rgba(15,32,45,0.05)` (`shadow-sm`-ish).
  Hover on a tappable row: border to `slate-300`, no lift. **Delete** the `shadow-2xl`, the
  `hover:shadow-blue-500/20`, and all of `StationCard.css`.
- Minimum hit target 44px. Primary buttons 46–54px tall.

### Removed on purpose

`src/components/StationCard.css` in its entirety (perspective, `.card-3d`, `.depth-*`,
`.card-spec::after` specular sheen, `.card-glow::before` status glow), the `framer-motion`
`whileHover`/`initial` wrapper in `ui/GlassCard.jsx`, `src/hooks/useCardTilt.js`, the
`bg-white/85 backdrop-blur-2xl` glass treatment, the emerald→teal→lime gradient button with its
sheen sweep, `ProgressRing` (replaced by a linear bar), and the two full-screen colour washes in
`App.jsx`. The canvas stays flat `#F4F6F8`.

---

## Screens

### Shell (all screens)

**Layout.** `min-h-screen flex flex-col bg-[#F4F6F8]`. No sticky header — each screen owns its own
title row (24px/800, `slate-900`, 16px horizontal padding). Content column is
`flex-1 px-4 flex flex-col gap-3`, and each direct child card must be `flex-shrink-0`.

**Bottom tab bar.** Fixed, 72px tall + 10px bottom safe-area padding, `bg-white`,
`border-t border-slate-200`, `grid grid-cols-4`. Each item: 20px Lucide icon (stroke 2, round caps)
above an 11px label, `gap: 4px`, centred. Inactive `slate-400`; active `sky-600` with a 700 label —
except when an overdue session is live, when the **Now** tab turns `red-600`.

| Tab | Icon | Contains |
|---|---|---|
| Now | `zap` | Home (1a/1b/1c), my session, turn handoff |
| Chargers | `list` | Full station list, station detail, booking, parking map (from `MapModal`) |
| Inbox | `bell` | Notification list (from `NotificationDrawer`) with a red count badge |
| Me | `user` | Profile, car, notification channels, quiet hours, language, admin entry |

This replaces the eight controls in today's header (`App.jsx` lines ~230–320): Map and admin move
into Chargers and Me; the avatar, bell, language toggle and the two counter pills are absorbed.

**Overdue banner.** When the current user has an overdue session, a banner renders **above
everything, on every tab**, and cannot be dismissed:

- `bg-red-600`, 16–20px padding, white text, `AlertCircle` icon 20px stroke 2.2.
- Title 17px/800: `Your slot ended {n} min ago` (number in mono).
- Body 13px/500 `text-red-100`: who is waiting and how far away they are.
- Two buttons, 46px: `I've unplugged` (white fill, `text-red-700`) and `Snooze 5m`
  (transparent, `border-white/45`).
- Sits under the status bar; the status-bar clock inverts to white.

---

### 1b — Home (recommended)

**Purpose.** Answer "when is my turn" in the first 200px, and surface a faster alternative.

**Top block** (`px-5 pt-2 pb-4`, `flex-col gap-1.5`):
- Eyebrow: `Shadi Station · 2nd in line` — 11px/700, `0.09em`, uppercase, `slate-400`. Avatar 28px
  circle right-aligned.
- H1 27px/800 `-0.03em`: `Your turn ≈ ` + `15:35` in mono `sky-600`.
- Sub 13px/500 `slate-500`: current blocker and who is ahead.

**Timeline card** — `bg-white border border-slate-200 rounded-[20px] p-4 px-3.5`, `flex-col gap-2.5`:
- Header row: eyebrow `Next 4 hours` + a legend of three 8px `rounded-sm` swatches
  (`sky-500` in use · `indigo-500` booked · `emerald-500` free) with 10px/600 labels.
- Axis row: `pl-[84px]`, four equal flex cells, mono 10px/700 `slate-400`: `14:00 15:00 16:00 17:00`.
- Six lanes, `gap: 7px`. Each lane: an 76px fixed label (11px/700, truncate) + a
  `flex-1 h-[22px] rounded-md bg-emerald-50` track holding absolutely-positioned segments:
  - in use → `bg-sky-500`; booked → `bg-indigo-500`; queue ahead of you → `bg-slate-300`;
    overdue → `bg-red-500`; out of service → the whole lane is a 45° hatch at `opacity: 0.55`.
  - **Your slot** → `bg-sky-600`, `inset-y: -3px`, `ring: 3px #E0F2FE`, label `YOU` 10px/700 white.
  - Segment `left`/`width` are percentages of the 4-hour window.
- Footer: 1px `#EEF2F6` divider then 11px/600 `slate-400`:
  `Grey = queue ahead of you · hatched = out of service`.

**Suggestion card** — `bg-white border border-emerald-200 rounded-[18px] p-4`, only rendered when
another charger frees earlier than the user's estimate:
- 34px `rounded-[10px] bg-emerald-50` icon tile with `zap` in `emerald-600`.
- Title 14px/700: `Station26 frees at 14:55` (time in mono). Body 12px/500 `slate-500` with the
  delta and whether anyone is queued behind it.
- Buttons: `Move my place there` (`bg-emerald-600` white, flex-1, 46px) and `Dismiss`
  (92px, `border-slate-200`).

**Action row.** `I'm 5 min away` (emerald-50 tint, emerald-200 border, emerald-700 text) and
`Book a slot` (white, slate-200 border), both flex-1 × 46px.

Data needed: for each station, current session `timestamp` + `duration`, `waitingList` with
`etaAt`, and `bookings` in the window — all already on the station documents. `avgSessionMin` (in
`App.jsx`) drives the projected length of queued segments.

---

### 1a — Home (alternative)

**Queue card** — `bg-white border-slate-200 rounded-[20px] p-4 gap-3.5`:
- Eyebrow `Your place in line`.
- Row: `2nd` in mono 54px/700 `sky-600` (`line-height: 0.85`) beside the station name (15px/700) and
  bay location (12px/500 `slate-500`).
- **Queue rail**: three 62px-wide columns joined by 2px `slate-200` connectors. Each column is a
  30px avatar over a 10px/600 caption. The user's own node is 34px, `bg-sky-600`, `ring-4
  ring-sky-100`, caption `sky-600`/700.
- Divider, then `Expect your turn` eyebrow + `15:35` mono 22px/700 on the left, and a
  `~35 min` mono pill (`bg-sky-50 border-sky-200 text-sky-700`, 6px 11px, full radius) on the right.
- Buttons: `I'm 5 min away` (emerald tint, flex-1) + `Leave line` (106px, white).

**Free-now banner** — `bg-emerald-50 border-emerald-200 rounded-2xl px-4 py-3`, title 14px/700
`emerald-800`, sub 12px/500 `emerald-700`, and a 44px `bg-emerald-600` `Start` button. Rendered
whenever a station is Free while the user is queued elsewhere.

**Charger list** — one `bg-white border-slate-200 rounded-2xl` card, rows divided by 1px `#EEF2F6`,
each row `px-3.5 py-3.5 gap-3`:
- 3px × 34px `rounded-sm` status bar in the state colour.
- Name 14px/700 + sub 12px/500 (`Free · nobody waiting`, `Dudi · 75 min left` with the number in
  mono `sky-700`, `Overdue 70 min · you're 2nd` in `red-600`/600).
- Right side: either a 34px pill action (`Start` emerald tint / `Join` white) or an overlapping
  avatar stack (24px circles, `-8px` margin, 2px white ring) showing the queue.
- Overdue row gets `bg-[#FFFBFB]`.
- Section header shows `2 free · 3 in use · 3 more →`; the link opens the Chargers tab.

---

### 1c — Home (alternative)

**Board** — `bg-slate-900 rounded-[22px] p-5 gap-4`. Eyebrow `Now serving` 11px/700 `0.14em`
`slate-500`, plus a `live` indicator (6px pulsing `emerald-400` dot + 11px/700 label). Three rows
divided by 1px `slate-800`: a mono 34px/700 ticket number in a 58px column, then name 14px/700 and
a 12px/600 status line (`red-400` when over, `slate-400` when waiting). The user's own row is
`bg-sky-600`, `rounded-[14px]`, bled 8px past the card padding.

**Ticket** — white card, radius 20px, in two halves separated by a `2px dashed #E2E8F0` rule with
16px notch circles (`bg-[#F4F6F8] border-slate-200`) sitting half outside each edge. Top half:
`Your ticket` eyebrow + a station pill; then `04` in mono 60px/700 `slate-900` opposite
`2 ahead of you` (12px/600) and `15:35` (mono 20px/700 `sky-600`). Bottom half: `I'm 5 min away`
and `Give up`.

**Other chargers** — full-width buttons, `rounded-[14px]`, `px-3.5 py-3.5 gap-3`: a mono wait-time
chip (`now` on emerald tint, `75m` on sky tint), the station name (14px/700), and a trailing
`Start →` / `Join →` (12px/700).

---

### 1d — My session · running

Replaces the occupied branch of `StationCard` and its `ProgressRing`.

- Back chevron + station name (17px/700) as the title row.
- **Status card** (`rounded-[20px] p-5 gap-4`): a pulsing 7px `sky-500` dot + `charging` eyebrow in
  `sky-700` on the left, `Started 13:05` (12px/600 `slate-500`) on the right. Then `1:15` in mono
  52px/700 with `left of 2:00` (13px/600) baseline-aligned beside it. Then an 8px
  `rounded-full bg-slate-100` track with a `bg-sky-500` fill at `elapsed / expectedDuration`.
  Footer row: `Ends 16:20` (time in mono 700 `slate-900`) and `2 people waiting after you`
  (`amber-700`).
- **Extend card**: eyebrow `Need longer?`, then three 44px buttons `+15 min` / `+30 min` / `+1 h` on
  amber tint. **A preset is disabled when it would collide with the next booking** — render it
  `border-slate-200 text-slate-400 cursor-not-allowed` and explain underneath in 12px/500:
  `+1 h is unavailable — Dudi has this charger booked from 16:20`. (Today's card offers all three
  and fails on submit.)
- **Car row**: 38px brand disc (existing `CAR_BRANDS` `bg` + `logoFilter`) + `Tesla Model 3`
  (14px/700) + colour and default note (12px/500) + `Change` (12px/700 `sky-600`).
- **Primary**: `I've unplugged — release it`, 52px, `bg-red-50 border-red-200 text-red-600`,
  radius 14px. Wording matters: the button describes the physical act, not the database write.

### 1d — My session · overdue

The overdue banner above, plus:
- **Overtime card** (`border-red-200`): eyebrow `Overtime` in `red-600`, `+0:12` in mono 52px/700
  `red-600`, `of 2:00 booked` beside it, a full 8px `bg-red-600` bar on `bg-red-100`, and a 12px/500
  line naming the next escalation: `The team channel gets told at 20 minutes over. Nothing has been
  posted yet.` — the escalation ladder in `sessionCore.js` should be legible before it fires.
- **Can't get away?** card with `Ask {name} to unplug me` (46px, white, `border-slate-200`) and a
  12px/500 note: `Sends one Teams message. Your session closes when they confirm.`

### 1d — Your turn (5-minute handoff)

Full-screen `bg-emerald-50`, centred, `px-5 gap-4.5`. Replaces the inline `Confirm Turn` button
inside today's waitlist panel — the 5-minute window is the one moment where losing the slot is the
cost of missing a control buried in a card.

- Pill: pulsing 7px `emerald-500` dot + `Shadi Station is yours`, 11px/700 `0.12em` uppercase
  `emerald-700` on white with `border-emerald-200`.
- H1 36px/800 `-0.035em` `#052E20`: `It's your turn`. Sub 15px/500 `emerald-700`, max 300px:
  `Confirm and the bay is held for you. Ignore it and it passes to Yaniv.`
- Countdown card (white, `border-emerald-200`, radius 24px, p24): `4:32` in mono 62px/700
  `emerald-700`, an 8px `bg-emerald-500` bar on `bg-emerald-50` counting down, and
  `Then Yaniv gets it — he's 1 behind you` (12px/600 `slate-500`).
- `I'm on my way` — 54px, `bg-emerald-600`, white, 16px/700. Then `Need 10 more min` (emerald
  outline) and `Pass my turn` (slate outline), 46px each.
- Footer note card: `clock` icon tile + `Bay 14, level −1. Shadi unplugged 40 seconds ago.`

### 1d — Inbox

From `NotificationDrawer` + `useNotifications`, promoted from a floating panel to a tab.

- Title `Inbox` 24px/800, `Mark all read` 12px/700 `sky-600`.
- Grouped by day: eyebrow (`Today`, `Yesterday`) then one white card per group, rows divided by 1px
  `#EEF2F6`.
- Row: 34px `rounded-[10px]` tinted icon tile (replaces today's emoji), title 14px/700, body
  12px/500 `slate-500`, and a right column with a mono 11px/700 timestamp over an 8px unread dot in
  the state colour. Unread rows on `bg-[#FFFBFB]` (red) or plain white.
- Icon + tint per type: overdue `AlertCircle` red · your turn / queue `Zap` emerald · booking
  `Calendar` indigo · finished `Check` slate · passed/cancelled `X` slate.
- **Actionable rows carry their action inline** — the overdue row has 32px `I've unplugged` and
  `Snooze` pills, so the inbox is not a dead log.
- Absolute times in mono, not `formatDistanceToNow` — "14:32" beats "2 hours ago" for a decision
  about a car park.

### 1d — Me

- Header: 56px `sky-600` avatar + name 20px/800 + `Joined Mar 2026 · 38 sessions` (12px/600).
- **Your car** card: a row of 52px `rounded-[14px]` brand tiles using `CAR_BRANDS[].bg` and
  `logoFilter` (selected gets `ring-2 ring-slate-900`), a `+10` dashed overflow tile, then a model
  text input (44px, `bg-slate-50`) beside four 26px colour dots from `CAR_COLORS` (selected gets
  `ring-2 ring-slate-900`).
- **How we reach you** card — rows divided by 1px `#EEF2F6`, each with a title 14px/700, a
  one-line explanation of *when* it fires (12px/500 `slate-500`), and a 46×28 toggle
  (`bg-emerald-600` on / `bg-slate-200` off, 22px white knob):
  - `Push — when I must act` · "Your turn, overdue, slot released"
  - `Teams DM` · "Only when I'm blocking someone"
  - `Morning digest` · "One summary at 08:30"
  - `Quiet hours` — no toggle; a mono `22:00–07:00` chip. Caption: "Israel time · nothing buzzes,
    inbox still fills". This is the policy already implemented server-side in `sessionCore.js`; the
    settings screen should state it in the same words.
- **Language** row with an EN / עב segmented control (`bg-slate-100` track, active `bg-slate-900`).

### 1d — Stats

From `AnalyticsModal`, reframed around courtesy rather than personal totals.

- Four tiles, 2×2, `gap-2.5`, radius 16px, p4: eyebrow + mono 26px/700 value. `Sessions 12`,
  `Hours plugged 21.5`, `Released on time 92%` (emerald border + emerald value), `Avg session 1:47`.
- **When the park is busiest** card: eyebrow + `last 30 days`; ten bars in a 108px-tall flex row,
  each `flex-1 rounded-[5px]` with a mono 9px hour label. Colour by load: `slate-200` quiet,
  `sky-200` medium, `sky-500` peak. Then an actionable takeaway in 12px/500:
  `You usually plug in at 14:00 — the second busiest hour. Starting at 12:00 would cut your average
  wait to about 5 minutes.`
- **Courtesy row**: `You free up chargers 6 min early on average` (14px/700) with
  `Team average: 14 min late` beneath, and a mono `top 3` pill on emerald tint.

---

## Interactions & behaviour

- Transitions: `150ms` on colour and border, `200ms` on the progress and timeline bars. No spring,
  no bounce, no scale. Press state is `active:translate-y-px`.
- The only looping animation on a screen is a 2s opacity pulse on the single live status dot. The
  current `animate-pulse` on the status dot of *every* card plus `animate-bounce` on overdue text and
  on the confirm button all go away — when everything pulses, nothing does.
- `prefers-reduced-motion: reduce` disables the pulse and animates nothing.
- Home polls the same `onSnapshot(collection(db, "stations"))` feed as today; keep
  `usePullToRefresh`. The countdown ticks client-side from `timestamp + duration`; the *notification*
  for it stays server-side in `netlify/functions/check-sessions.js`.
- Toasts stay `sonner`, `position="top-right"` on desktop and `top-center` on mobile so they do not
  cover the tab bar.
- RTL: every screen must survive `dir="rtl"` — use logical properties or Tailwind's `rtl:` variants
  for the queue rail, the timeline lanes (which reverse), the avatar stack overlap, and the back
  chevron.

## State

No new Firestore shape is required. New derived values, all computable from what
`useStationLogic` already reads:

- `myPlace` — `{ stationId, index, isReserved, confirmed }` from `waitingList`, across all stations,
  so the home screen can render one card without mounting six.
- `myEta` — `remainingMin(currentSession) + queueAheadOfMe * avgSessionMin`, already in
  `StationCard.jsx`; lift it out so home and the timeline share one implementation.
- `fasterAlternative` — the station whose projected free time is meaningfully earlier than `myEta`
  and has no queue. Powers 1b's suggestion card and 1a's free-now banner.
- `timelineSegments(station, windowStart, windowEnd)` — merges the live session, the queue
  projection and `bookings` into `{ type, startPct, widthPct }`.
- `extendConflict(minutes)` — whether an extend preset would run into `nextBooking.start`; drives
  the disabled `+1 h`.

Suggested new files: `src/hooks/useMyPlace.js`, `src/utils/timeline.js`,
`src/components/QueueCard.jsx`, `src/components/Timeline.jsx`, `src/components/StationRow.jsx`,
`src/components/OverdueBanner.jsx`, `src/components/TabBar.jsx`,
`src/screens/{Home,MySession,YourTurn,Inbox,Me,Stats}.jsx`.

## Copy

All strings go through `useI18n()` with `en` and `he` parity (the repo checks 192/192 — keep that
habit). New keys are needed for the queue card, the timeline legend, the turn handoff, the overdue
banner and the extend-conflict explanation. Sentence case throughout; no trailing periods on
single-line labels; ` · ` as the metadata separator; numbers never rounded in a way that hides the
truth (`70 min over`, not "over an hour").

## Assets

- `public/logo.jpeg` — unchanged.
- `public/logos/*` — unchanged; the prototype uses `tesla.svg`, `hyundai.png`, `mercedes.png`,
  `geely.svg`, copied into `assets/logos/` in this bundle purely so the HTML renders.
- Icons: **Lucide**, stroke 2, round caps, 17–20px. Names used: `zap`, `list`, `bell`, `user`,
  `alert-circle`, `calendar`, `check`, `x`, `clock`, `chevron-left`. This replaces the hand-rolled
  inline SVGs at the top of `StationCard.jsx` and the emoji icons in `NotificationDrawer.jsx`.
  `lucide-react` is not yet a dependency — add it.
- Sounds in `public/sounds/` are unchanged and still gated on the per-station audio toggle, which
  moves into Me → How we reach you.

## Files in this bundle

| File | What |
|---|---|
| `EV Charging Redesign.dc.html` | The new design — `1a`, `1b`, `1c` homes and the `1d` flow |
| `EV Charging Today.dc.html` | Recreation of the current UI, for before/after comparison |
| `assets/` | Logo and car-brand marks referenced by the two HTML files |

Open either HTML file in a browser. In the redesign, each option's id (`1a`, `1b`, `1c`, `1d`) is
shown as a badge next to its title and is linkable as `#1a` etc.

## Suggested order of work

1. `TabBar` + screen routing; move Map into Chargers and Admin into Me. Delete the old header.
2. `OverdueBanner` + `MySession` (running and overdue). Highest-value, no new data.
3. `YourTurn` as a full screen.
4. `Inbox` and `Me` from the existing drawer and settings modal.
5. Home — build `1a` first if you want it shipped this sprint; `1b`'s timeline needs
   `timelineSegments` and a projection for queued users.
6. `Stats`.
7. Delete `StationCard.css`, `useCardTilt.js`, the `GlassCard` motion wrapper and `ProgressRing`.
