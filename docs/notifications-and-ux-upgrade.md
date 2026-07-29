# Notifications & UX upgrade

Three workstreams. Workstream 1 is done; 2 and 3 are planned.

## 1. Server-side notifications — DONE

### The bug

The "coming soon" and overdue logic lived in a `setInterval(1000)` inside
`useStationLogic`, a hook instantiated **once per station card, in every open
browser**.

Escalation tiers were transaction-guarded and therefore fine. The personal
overdue reminder was not — it deduped on `lastOverdueAt`, React state local to
one tab. So with three colleagues having the app open, whoever was overdue got
**three pushes, three Teams DMs and three inbox rows every five minutes**.

The inverse failure was just as bad: with nobody's app open, no reminder fired
at all — precisely when "please move your car" is most needed.

### The fix

- `netlify/functions/lib/sessionCore.js` — the engine.
- `netlify/functions/check-sessions.js` — thin scheduled handler.
- Registered in `netlify.toml` at `* * * * *`, alongside `expire-bookings`.
- The client interval is deleted; a comment marks where it was and why.

Dedup now happens on Firestore fields inside transactions —
`comingSoonNotified`, `lastOverdueNotifiedAt`, `escalationLevel` — so a send
happens once per event no matter how many clients are watching, and Netlify
overlapping two slow invocations cannot double-send.

Other changes that came with the move:

- **Per-station error isolation.** Each station is independently try/caught.
  The old loop had a single `try` around everything, so one malformed document
  silenced notifications for every station.
- **Early exit.** If no station is `Occupied` the sweep returns immediately.
  Most of the 1,440 daily invocations should end there.
- **Quiet hours in Israel time.** The client helpers in `utils/push.js` and
  `utils/teams.js` use the *device's* clock, which is wrong for anyone
  travelling. Server-side always resolves against `Asia/Jerusalem`, matching
  `digestCore`.
- **Snooze had to become persistent.** `handleSnoozeOverdue` used to set React
  state. With the reminder firing server-side that would do nothing at all, so
  it now writes `lastOverdueNotifiedAt` forward in Firestore.

### Channel policy

The client fired all four channels for every event. Now:

| Channel | When |
|---|---|
| Inbox | Always — passive, nothing buzzes |
| Push | Only when the user must act |
| Teams DM | Only when someone is blocking someone else, and only if the user has an email and has not set `teamsDm:false` |
| Teams channel | Only escalation tiers 1–3 |

Quiet hours suppress push and DM but never the inbox, so nothing is lost — it
just waits until morning.

### Deploy notes

No new environment variables. `sessionCore` reuses `FIREBASE_PROJECT_ID`,
`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `TEAMS_DM_WEBHOOK_URL`, and
the channel webhook — which it reads as `TEAMS_WEBHOOK_URL` falling back to the
existing `VITE_TEAMS_WEBHOOK_URL`.

Verify after deploy:

```bash
curl -X POST https://<site>/.netlify/functions/check-sessions
```

Expect `{"checked":N,"occupied":M,"actions":[...],"ms":...}`.

Then confirm on a real device that an overdue session produces **exactly one**
push, with two browsers open.

## 2. Cut the notification fan-out — DONE

`src/utils/notify.js` exports a client `deliver()` mirroring the server one, so
the policy lives in two places that read identically instead of being open-coded
at every call site. `useStationLogic` no longer imports `sendPushToUser`,
`sendTeamsDM` or `writeInboxItem` at all — only `deliver` and `notifyTeams`.

What actually changed for users:

| Event | Before | After |
|---|---|---|
| Your turn (promoted) | inbox + push + DM + **channel** | inbox + push + DM |
| Slot released (expired) | inbox + push + **DM** | inbox + push |
| Joined waitlist | **channel post** | nothing — visible in-app |
| Left waitlist | **channel post** | nothing — visible in-app |

The 5-minute confirm window keeps push *and* DM: it is the one case where the
redundancy earns its keep, because missing it costs the slot.

**Behaviour change worth knowing:** the Teams channel no longer gets a post when
someone joins or leaves a queue, or when a turn is handed over. If the team
relied on that ambient visibility, restoring any one of them is a single
`notifyTeams` call at the relevant site.

## 3. Replace browser dialogs — DONE

12 `alert()` calls became `toast.error`, routed through i18n (24 new keys
across `en` and `he`, parity verified at 192/192). The `window.confirm` in
`handleCancelBooking` became a sonner action toast — non-blocking, so that
handler is now fire-and-forget rather than awaiting a modal result.

The duration `prompt()` was **removed, not replaced**. The original plan called
it the highest-traffic dialog; that was wrong. `StationCard` already has a
proper picker sheet with presets and custom hours, and both call sites pass
`presetDurationMinutes`, so the prompt was unreachable. It now bails with a
toast instead of guessing a duration.

`AdminPanel.jsx` still has four `window.confirm` calls. Those are
admin-only and destructive (reset all, delete station), where a blocking
confirm is arguably the right control — left alone deliberately.

## Known issues found along the way — not yet addressed

- **`VITE_ADMIN_PASSWORD` is still in the client bundle.** `AdminPanel.jsx:105`
  compares against `import.meta.env.VITE_ADMIN_PASSWORD`. Vite inlines
  `VITE_*` at build time, so the password ships as a plaintext string in the
  JS. Moving it from a source literal to an env var changed how it looks, not
  who can read it. A real fix compares server-side in a function.
- **The Firebase service account key is in git history**
  (`netlify/functions/_serviceAccount.json`). Removing the file did not remove
  it from history. Rotate the key.
- **`npm run lint` cannot run** — `eslint` is in the script but not in
  `devDependencies`.
- **`.env.example` is stale** — it documents
  `FIREBASE_SERVICE_ACCOUNT_BASE64`, but the functions actually read
  `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY`.
- **The waitlist auto-expire still runs client-side** (`useStationLogic`
  section 3b). It is transaction-guarded so it will not double-fire, but it
  cannot promote the next person when nobody has the app open. Same class of
  problem as the one fixed here; a candidate for folding into `check-sessions`.
