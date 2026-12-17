# Brio

A minimal, dark-themed personal music player built for **Android (`Capacitor` + `Media3`)**, **Windows Desktop (`Electron`)**, and **Web (`brio.kridleapps.dev`)**, powered by **React + Vite** and **Firebase Firestore**.

## Features (`v1.0.2`)
- **Smart Rotation:** Binary Max-Heap balanced freshness shuffle (`lastPlayedAt` decay, `playCount`, 24h cooldown) so every track in a 1,000+ song library gets heard.
- **Spotlight (14d) & Snooze:** Boost new favorites for 14 days or snooze tracks for 30 days without deleting them.
- **Pills & Swipe Gestures:** One-tap queue filters (*Fresh*, *Gym*, *60+ Days Unheard*), *Up Next* queue strip, Ring Buffer *Previous*, and Inverted Token Search.
- **Turntable View & Classic View:** Spinning CD player with outer SVG progress ring, 2-turn rotational CD scrubbing, poster-tinted ambience, and Fade-Out Sleep Timer.
- **Multi-Playlist Delta-Sync:** Import one or multiple YouTube Music playlists via $O(M+N)$ `Set` diffing, interactive side-by-side duplicate resolver, and dead-link flagger/restorer.
- **Themes & Skins:** *Pitch Streamer* dark default with *Liquid Glass* and *Analog Studio* skins, plus *Coral*, *Mint*, and *Lilac* accents.
- **Web vs. Native:** The Web companion (`/app`) runs Smart Rotation, playlist import, global search, and Sleep Timer via YouTube IFrame; **Crossfade**, screen-off background playback, lock-screen/tray controls, and embed-restricted tracks run natively in **Electron** and **Android (`Media3`)**.

### Android playback architecture

Android resolves YouTube audio with NewPipeExtractor and plays the returned stream through Media3 `MediaSessionService`. This keeps playback and the lock-screen notification in a foreground service while Brio is backgrounded. Playback state is delivered through native events; the UI does not poll the Capacitor bridge continuously. The next queued stream is prefetched and short-lived stream URLs are cached.

If Android playback fails, first reconnect the YouTube session from Settings and retry. Do not replace the extractor with hand-written Innertube requests or hard-code a YouTube client User-Agent: those approaches caused HTTP 400/403 failures and WebView fallback in the `v1.0.1` investigation.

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

## Disclaimer & Legal Notice
Brio is an independent open-source project and is **not** a Google or YouTube product, nor is it endorsed by or affiliated with Google LLC, YouTube, or YouTube Music. Brio hosts no music library of its own; tracks stream directly from their original sources on-device.

## License
Brio is free, open-source software licensed under the **GNU General Public License v3.0 (GPLv3)**. See [LICENSE](LICENSE) for the full text.
