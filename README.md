# Brio

A minimal, dark-themed personal music player built for **Android (`Capacitor` + `Media3`)**, **Windows Desktop (`Electron`)**, and **Web (`brio.kridleapps.dev`)**, powered by **React + Vite** and **Firebase Firestore**.

## Features (`v1.1.0`)
- **Smart Rotation:** Binary Max-Heap balanced freshness shuffle (`lastPlayedAt` decay, `playCount`, 24h cooldown) so every track in a 1,000+ song library gets heard.
- **Spotlight (14d):** Boost new favorites for 14 days without deleting them.
- **Pills & Swipe Gestures:** One-tap queue filters (*Fresh*, *Gym*, *60+ Days Unheard*), *Up Next* queue strip, Ring Buffer *Previous*, and Inverted Token Search.
- **Turntable View & Classic View:** Spinning CD player with outer SVG progress ring, 2-turn rotational CD scrubbing, and poster-tinted ambience.
- **Multi-Playlist Delta-Sync:** Import one or multiple YouTube Music playlists via $O(M+N)$ `Set` diffing, interactive side-by-side duplicate resolver, and dead-link flagger/restorer.
- **Themes & Skins:** *Pitch Streamer* dark default with *Liquid Glass* and *Analog Studio* skins, plus *Coral*, *Mint*, and *Lilac* accents.
- **Live Lyrics:** Synced lyric highlighting, click-to-seek, scrolling, retry states, and expandable font-size control.
- **Video Mode:** Web and Electron can resolve a trusted official music-video match and hand off from audio while preserving the playback timestamp.
- **Brio Guide:** Cross-platform feature, platform, release-history, and update documentation is available from the info icon beside Settings.
- **Web vs. Native:** The Web companion (`/app`) runs Smart Rotation, playlist import, global search, and YouTube IFrame playback; screen-off background playback, lock-screen controls, tray controls, and embed-restricted tracks run natively in **Electron** and **Android (`Media3`)**.

### Android playback architecture

Android resolves public YouTube audio with NewPipeExtractor and plays the returned stream through Media3 `MediaSessionService`. A YouTube Music sign-in is not required for ordinary public tracks; Brio's Firebase sign-in is separate and is used for the user's library and sync. The optional YouTube-session UI is currently hidden because the captured in-app WebView cookies are not used by the NewPipe playback path.

Playback may still fail for unavailable, age-restricted, region-restricted, or account-gated videos, or when YouTube changes extraction requirements or temporarily blocks requests. Do not treat signing in to YouTube Music as a playback fix. Do not replace NewPipeExtractor with hand-written Innertube requests or hard-code a YouTube client User-Agent: those approaches caused HTTP 400/403 failures and WebView fallback in the `v1.0.1` investigation.

## Migrating Playlists from Spotify or Apple Music
1. Transfer your playlist to **YouTube Music** using a playlist migration tool such as TuneMyMusic or Soundiiz.
2. Set the YouTube Music playlist visibility to **Unlisted** or **Public** and copy its URL (or sign in with your Google account directly inside Brio).
3. Open **Sync & Clean** in Brio to import only new tracks via delta-sync.

## Local Setup (Bring Your Own Firebase)
1. Copy `.env.example` to `.env` and fill in your own Firebase project credentials (enable Google Auth & Firestore).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run locally:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` — Start Vite development server
- `npm run build` — Production web build (`dist/`)
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit tests
- `npm run electron:start` — Build and launch Windows Electron app
- `npm run electron:dist` — Build Windows NSIS `.exe` installer (`electron-dist/`)
- `npm run android:sync` — Build web bundle and sync Capacitor Android project (`android/`)

For the complete user-facing feature and platform guide, open Brio's info page from the `i` button beside Settings.

## Disclaimer & Legal Notice
Brio is an independent open-source project and is **not** a Google or YouTube product, nor is it endorsed by or affiliated with Google LLC, YouTube, or YouTube Music. Brio hosts no music library of its own; tracks stream directly from their original sources on-device.

## License
Brio is free, open-source software licensed under the **GNU General Public License v3.0 (GPLv3)**. See [LICENSE](LICENSE) for the full text.
