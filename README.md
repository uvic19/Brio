# Brio

A minimal, dark-themed personal music player built for **Android (Capacitor + Media3)** and **Windows Desktop (Electron)**, powered by **React + Vite** and **Firebase Firestore**.

## Features (`v1.0.0`)
- **Smart Rotation:** Max-Heap balanced freshness shuffle (`lastPlayedAt` decay, `playCount`, 24h cooldown).
- **Spotlight (14d) & Snooze:** Boost new favorites for 14 days or snooze tracks for 30 days without deleting them.
- **Pills:** One-tap queue filters (*Fresh*, *Gym*, *60+ Days Unheard*).
- **Turntable View & Classic View:** Spinning CD player with outer progress ring and drag-to-scrub jog wheel, or standard rectangular artwork.
- **Sync:** Import one or multiple YouTube Music playlists via $O(M+N)$ delta-sync (`Set` diff), interactive side-by-side duplicate resolver, and dead-link flagger.
- **Web vs. Native:** The Web companion (`/app`) runs Smart Rotation, playlist import, global search, and Fade-Out Sleep Timer via YouTube IFrame; **Crossfade**, screen-off background playback, and embed-restricted tracks run natively in **Electron** and **Android (`Media3`)**.

## Local Setup
1. Copy `.env.example` to `.env` and fill in your Firebase project credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` — Start Vite development server
- `npm run build` — Production build
- `npm run lint` — Run ESLint
