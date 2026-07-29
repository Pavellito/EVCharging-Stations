/**
 * Dev-only station fixtures.
 *
 * Renders every card state at once so UI work does not require pointing a dev
 * server at the production Firestore — where clicking "Start Charging" would
 * occupy a real station and notify the whole team.
 *
 * Enabled by `?demo=1` on localhost only. Guarded by import.meta.env.DEV so
 * the whole module is tree-shaken out of production builds.
 *
 *   npm start  ->  http://localhost:5173/?demo=1
 */
const MIN = 60_000;

export const isDemoMode = () =>
  import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

/**
 * Inbox fixtures. Spans two days and several types so the day grouping,
 * per-type icon tints, unread dots and the inline overdue actions are all
 * reachable in ?demo=1 — none of which is testable against an empty Firestore.
 */
export const demoNotifications = () => {
  const now = Date.now();
  const HOUR = 60 * MIN;
  return [
    { id: "n1", type: "time-up",           title: "Time's Up! 🔌", readAt: null,
      body: "Charging finished at Station 3. Please move your car.", createdAt: now - 12 * MIN },
    { id: "n2", type: "your-turn",         title: "It's Your Turn! 🔔", readAt: null,
      body: "Station 3 is free. Confirm within 5 minutes.", createdAt: now - 40 * MIN },
    { id: "n3", type: "coming-soon",       title: "Get Ready! ⚡", readAt: now - 2 * HOUR,
      body: "Station 4 frees up in 5 mins. You're next!", createdAt: now - 3 * HOUR },
    { id: "n4", type: "booking-confirmed", title: "Booking confirmed", readAt: now - 25 * HOUR,
      body: "Station 5 is yours from 12:38.", createdAt: now - 26 * HOUR },
    { id: "n5", type: "booking-expired",   title: "Slot Released ⌛", readAt: now - 27 * HOUR,
      body: "Your turn at Station 2 expired. Re-join the waitlist if still needed.",
      createdAt: now - 28 * HOUR },
  ];
};

/**
 * The signed-in user's own doc. Me reads users/<name> for the avatar, email and
 * channel switches; in demo mode that read never resolves, which would leave
 * every row in its loading state and the screen unverifiable.
 *
 * Deliberately has an email and quiet hours on, so the Teams row is live rather
 * than disabled and the quiet-hours pill shows a range instead of "Off".
 */
export const demoProfile = () => ({
  email: "dudi@example.com",
  avatarEmoji: "🚗",
  avatarColor: "#3b82f6",
  carBrand: "Tesla",
  carModel: "Model 3",
  quietHours: { enabled: true, start: "22:00", end: "07:00" },
  dailyDigest: true,
  teamsDm: true,
});

/**
 * Session history for Stats. The `sessions` collection is unreachable with demo
 * credentials, so without this the screen only ever shows its empty state.
 *
 * Deliberately mixed: some sessions carry plannedMinutes/overrunMinutes and some
 * do not, which is exactly the state of real data right after this release —
 * so the "—" on the on-time tile and the excluded-sessions caption are both
 * reachable. `me` runs slightly early on average, the rest of the team late.
 */
export const demoSessions = (userName = "Pavel") => {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const at = (daysAgo, hour) => {
    const d = new Date(now - daysAgo * DAY);
    d.setHours(hour, 12, 0, 0);
    return d.getTime();
  };
  const s = (name, daysAgo, hour, planned, overrun, station = "Station 2 - Level -1") => ({
    userName: name, stationName: station, startedAt: at(daysAgo, hour),
    endedAt: at(daysAgo, hour) + (planned + overrun) * 60_000,
    durationMinutes: planned + overrun,
    plannedMinutes: planned, overrunMinutes: overrun,
  });
  // Two of mine predate the plannedMinutes field.
  const unscored = [
    { userName, stationName: "Station 1 - Lobby", startedAt: at(9, 10),
      endedAt: at(9, 10) + 95 * 60_000, durationMinutes: 95,
      plannedMinutes: null, overrunMinutes: null },
    { userName, stationName: "Station 1 - Lobby", startedAt: at(12, 16),
      endedAt: at(12, 16) + 60 * 60_000, durationMinutes: 60,
      plannedMinutes: null, overrunMinutes: null },
  ];
  const mine = [
    s(userName, 1, 14, 120, -6), s(userName, 2, 14, 120, -12), s(userName, 4, 9, 60, 3),
    s(userName, 5, 14, 120, -8), s(userName, 7, 15, 90, -2), s(userName, 8, 14, 120, -9),
    s(userName, 11, 10, 60, -4), s(userName, 15, 14, 120, 14), s(userName, 18, 13, 90, -5),
    s(userName, 22, 14, 120, -7), ...unscored,
  ];
  const others = [
    s("Dudi", 1, 10, 120, 22), s("Dudi", 3, 14, 120, 31), s("Dudi", 6, 11, 60, 9),
    s("Shadi", 2, 14, 120, 70), s("Shadi", 5, 15, 120, 18), s("Shadi", 9, 14, 90, 25),
    s("Yaniv", 1, 9, 60, -3), s("Yaniv", 4, 10, 120, 6), s("Yaniv", 8, 16, 90, 11),
    s("Emanuel", 2, 12, 120, 4), s("Emanuel", 7, 14, 120, 16), s("Emanuel", 13, 17, 60, 2),
  ];
  return { mine, all: [...mine, ...others] };
};

export const demoStations = () => {
  const now = Date.now();
  return [
    {
      id: "demo-free",
      name: "Station 1 - Lobby",
      status: "Free",
      waitingList: [],
      bookings: [],
    },
    {
      id: "demo-charging",
      name: "Station 2 - Level -1",
      status: "Occupied",
      user: "Dudi",
      userCar: "Model 3",
      userCarBrand: "Tesla",
      userAvatarEmoji: "🚗",
      userAvatarColor: "#3b82f6",
      timestamp: now - 45 * MIN,
      duration: 120,           // ends at now+75
      // Sign in as Pavel to reach 1b's queued state *and* its suggestion card:
      // his turn here is ~75 min out while Station 1 is free now, which is the
      // "another charger frees earlier" branch. Also gives MySession someone to
      // count in "people waiting after you".
      waitingList: [{ name: "Pavel", joinedAt: now - 8 * MIN }],
      // Booked from now+100, so on MySession +15 is fine (ends now+90) while
      // +30 and +1h collide. Exercises the extend-conflict rule.
      bookings: [
        { id: "b2", user: "Yaniv", start: now + 100 * MIN, end: now + 160 * MIN, createdAt: now },
      ],
    },
    {
      id: "demo-overdue",
      name: "Station 3 - Level -1",
      status: "Occupied",
      user: "Shadi",
      userCar: "Atto 3",
      userCarBrand: "BYD",
      userAvatarEmoji: "⚡",
      userAvatarColor: "#f59e0b",
      timestamp: now - 190 * MIN,
      duration: 120,          // 70 min overdue -> escalation tier 3
      escalationLevel: 3,
      waitingList: [
        { name: "Emanuel", joinedAt: now - 30 * MIN, notifiedAt: now - 2 * MIN, confirmed: false },
        { name: "Yaniv",   joinedAt: now - 12 * MIN },
      ],
      bookings: [],
    },
    {
      id: "demo-queue",
      name: "Station 4 - Visitors",
      status: "Occupied",
      user: "Emanuel",
      userCar: "Ioniq 5",
      userCarBrand: "Hyundai",
      timestamp: now - 112 * MIN,
      duration: 120,          // 8 min left -> "coming soon" window
      waitingList: [{ name: "Yaniv", joinedAt: now - 5 * MIN }],
      bookings: [],
    },
    {
      id: "demo-booked",
      name: "Station 5 - Roof",
      status: "Free",
      waitingList: [],
      bookings: [
        { id: "b1", user: "Yaniv", start: now + 40 * MIN, end: now + 160 * MIN, createdAt: now },
      ],
    },
    {
      id: "demo-maintenance",
      name: "Station 6 - Garage",
      status: "Maintenance",
      waitingList: [],
      bookings: [],
    },
  ];
};
