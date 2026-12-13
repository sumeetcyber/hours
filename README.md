# HOURS

A personal time-logging app built around one idea:

> **Measure what you actually put into something.**

HOURS lets you capture a persistent braindump, organize goals and sub-tasks (autistic actions), run focused timers, and see where your time is actually going—without streaks, XP, or arbitrary daily quotas.

## What's included

- **Entry Screen:** Persistent braindump box (retained across sessions and views), quick navigation to Edit Goals, View Goals, Start a Timer, and Settings, plus `hours. | JSU |` (Just Show Up).
- **Edit Goals:** Side-by-side scrollable braindump and fully reorderable goals & sub-tasks (drag-and-drop or up/down arrows for both goal headers and sub-tasks, including moving sub-tasks across goals).
- **View Goals:** Folder-tabbed goal cards (`1 of N`) with progress bars, persistent braindump column, and `Custom Order` vs `Reasonable` (height-balanced rectangle packing) layout toggle.
- **Start a Timer (`a → b → c`):** Step-by-step goal picker, autistic action picker with up/down steppers, and a live timer view with auto-fitting action text, Pause/Resume, Stop & Add to History, and Quit.
- **Settings:** Account (Change Email, Password, Delete A/C), Theme (Fixed Theme or Timed Themes), Regional Date/Time Formats (Short/Long), Time-Zone (UTC Offset), CSV Export/Import, and What Counts.
- **Server-backed sync:** Email/password + OTP auth, guest mode with automatic merge on sign-in, Supabase Postgres + Realtime SSE relay.

## Project structure

```text
hours-main/
├── public/
│   ├── index.html          # Redirects to landing.html
│   ├── landing.html        # Login, registration, guest entry
│   ├── dashboard.html      # Main HOURS web app UI
│   └── hours-mark.svg      # App icon
├── server/
│   └── index.mjs           # Express API, auth, session refresh, realtime relay
├── supabase/
│   └── schema.sql          # user_state & guest_state tables + RLS policies
├── package.json
└── README.md
```

## Local setup

1. Run `supabase/schema.sql` in the Supabase SQL Editor.
2. Set environment variables in `.env`:
   ```env
   PORT=3000
   APP_URL=http://localhost:3000
   SUPABASE_URL=your_supabase_project_url
   SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_server_only_secret_key
   ```
3. Install and run:
   ```bash
   npm install
   npm start
   ```
