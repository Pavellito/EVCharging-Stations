# EV Charging

A phone-friendly web app for sharing a few EV chargers between many drivers, for example in an office car park. It shows which chargers are free, keeps a fair waiting line, and reminds people to move their car when they're done.

It was built to replace "is anyone still charging?" messages in a group chat.

| Your place in line | Your charging session | Inbox | Hebrew |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/now.png" width="200" alt="Home screen showing first place in line and the free chargers"> | <img src="docs/screenshots/session.png" width="200" alt="Charging session with time left and buttons to extend or release"> | <img src="docs/screenshots/inbox.png" width="200" alt="Inbox with charging reminders"> | <img src="docs/screenshots/hebrew.png" width="200" alt="The home screen in Hebrew, right to left"> |

*Screenshots use made-up data.*

## Features

- **Live status**: every charger is shown as free, in use, booked or under maintenance, and updates for everyone at once.
- **Waiting line**: see your place and roughly when your turn comes. When a charger frees up, the next person has 5 minutes to confirm.
- **Better option hint**: if another charger will be free sooner, the app suggests it.
- **Sessions**: start with a planned length, extend it, or release the charger. The app won't let you extend into someone else's booking.
- **Bookings**: reserve a time slot ahead on chosen chargers.
- **Reminders**: a warning before time is up, then a reminder every 5 minutes once you're over. After 10, 20 and 30 minutes over, it also posts to a Microsoft Teams channel.
- **Ways to be notified**: in-app inbox, push notifications, Teams messages and an optional morning summary, with quiet hours.
- **Stats**: your sessions, how often you release on time, and the busiest hours.
- **Admin panel**: add chargers, set maintenance, post an announcement and manage users.
- **English and Hebrew**, including right-to-left layout.
- **Installable** on a phone's home screen.

## Try it in two minutes

You need [Node.js](https://nodejs.org) 20 or newer. The demo needs no database, accounts or settings.

```bash
git clone https://github.com/Pavellito/EVCharging-Stations.git
cd EVCharging-Stations
npm ci
npm start
```

Open <http://localhost:3000/?demo=1> and enter the name `Pavel` to see the app from the point of view of someone waiting in line. The demo is for looking around: buttons that save data won't work without a database.

## Run it for real

The app uses [Firebase](https://firebase.google.com) for data and push notifications, and [Netlify](https://www.netlify.com) for hosting and server functions. Teams messages are optional.

1. Create a Firebase project with **Firestore** and **Cloud Messaging**.
2. Copy `.env.example` to `.env.local` and fill in the `VITE_FIREBASE_...` values.
3. Connect the repo to Netlify. The build settings are already in `netlify.toml`.
4. Add the settings below in Netlify.
5. Open the app, go to **Me → Admin panel**, and add your chargers.

| Setting | Needed for |
|---|---|
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | The app itself |
| `VITE_FIREBASE_VAPID_KEY` | Push notifications |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Server functions (from a Firebase service account; keep these secret) |
| `VITE_ADMIN_PASSWORD` | Opening the admin panel |
| `VITE_TEAMS_WEBHOOK_URL` | Teams channel posts (optional) |
| `TEAMS_DM_WEBHOOK_URL` | Personal Teams messages (optional) |
| `APP_URL` | Links in Teams posts (optional) |

The morning summary and the evening reset are started by GitHub Actions (`.github/workflows/cron.yml`). To use them, add your site's address as an Actions secret named `APP_URL`.

## Know before you use it

This started as a tool for one small team that trusted each other. Before using it more widely, be aware that:

- **There is no real login.** People only enter a name.
- **The admin password is not strong protection.** It is part of the code sent to the browser, so a technical user could find it.
- **No Firestore security rules are included.** Write your own before putting real data in it.
- **Some values are fixed in the code**: which chargers can be booked (by name, in `src/components/StationCard.jsx`), the parking map, and Israel's time zone and Sunday–Thursday work week.

## Project layout

| Folder | What's inside |
|---|---|
| `src/` | The app (React, Vite, Tailwind CSS) |
| `netlify/functions/` | Reminders, summaries, push and Teams messages |
| `public/` | Icons, sounds and the push service worker |
| `checks/` | Automatic checks |
| `docs/` | Design and notification notes |

## Checks

```bash
npm run check   # translations, waiting line, Teams cards, daily jobs
npm run build   # production build
```

## Status

Built for a real office car park and not actively developed right now.
