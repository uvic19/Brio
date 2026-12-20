# Brio

A minimal, dark-themed personal music player built for **Android (`Capacitor` + `Media3`)**, **Windows Desktop (`Electron`)**, **Mac & iOS (PWA)**, and **Web (`brio.kridleapps.dev`)**, powered by **React + Vite** and **Firebase Firestore**.

## Features (`v1.2.0`)
- **Home, Explore & Dedicated Search:** Dedicated `Home` overview, full-width `Explore` (*Trending by Year* 2026–90s, *Spotlight by Artist*, *Playlists & Mixes*, *Not in Library* filter), and a dedicated `Search` page with `Not in Library` & `Playlists` filters.
- **YouTube Music Playlist Viewer:** Open any discovered playlist to browse its tracks, **Play All**, or **Import Playlist** into your library in one tap.
- **Smart Rotation:** Binary Max-Heap balanced freshness shuffle (`lastPlayedAt` decay, `playCount`, 24h cooldown) so every track in a 1,000+ song library gets heard.
- **Editable Custom Libraries & Cross-Device Sync:** Create, rename, or remove personal library pills in Settings, with real-time Firestore sync for custom libraries, accent themes, and preferences across devices.
- **Brio Wrapped & Backup Export:** Listening insights (*Top 5 Tracks*, *Top 5 Artists*, *60+ Days Neglected Gems*) and portable **JSON / CSV** library backup export.
- **Turntable View & Classic View:** Spinning CD player with outer SVG progress ring, 2-turn rotational CD scrubbing, and poster-tinted ambience.
- **Multi-Playlist Delta-Sync:** Import one or multiple YouTube Music playlists via $O(M+N)$ `Set` diffing, interactive side-by-side duplicate resolver, and dead-link flagger/restorer.
- **Live Lyrics:** Synced lyric highlighting, click-to-seek, scrolling, retry states, and expandable font-size control.
- **Video Mode:** Web and Electron can resolve a trusted official music-video match and hand off from audio while preserving the playback timestamp.
- **Web/Electron Context Menu & Mobile Bottom Nav:** Right-click track menu with `Add to Custom Library` submenu on desktop/web, and a touch-friendly bottom navigation bar on mobile.
- **Android Home-Screen Widget:** Dark frosted-glass widget with live track title/artist and Play/Pause + Next controls.

### Platform Matrix
| Platform | Audio Playback | Background & Lock-Screen | Video Mode | Install / Access |
| :--- | :--- | :--- | :--- | :--- |
| **Web / Mac & iOS PWA** | YouTube IFrame | Foreground tab / PWA | Yes | `brio.kridleapps.dev/app` (Safari *Add to Dock* / *Add to Home Screen*) |
| **Windows (`Electron`)** | Native `<audio>` + IFrame fallback | System Tray CD + Media Keys | Yes | Windows NSIS `.exe` installer |
| **Android (`Capacitor` + `Media3`)** | NewPipeExtractor + ExoPlayer | Foreground `MediaSessionService` + Widget | No | Android `.apk` |

### Android playback architecture
Android resolves public YouTube audio with `NewPipeExtractor` and plays the returned stream through Media3 `MediaSessionService`. A YouTube Music sign-in is not required for ordinary public tracks; Brio's Firebase sign-in is separate and is used for your library and cross-device sync.

Playback may still fail for unavailable, age-restricted, region-restricted, or account-gated videos, or when YouTube changes extraction requirements. Do not replace `NewPipeExtractor` with hand-written Innertube requests or hard-code a YouTube client User-Agent.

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

For the complete user-facing guide (including Mac/iOS PWA setup and troubleshooting), open **Settings → Brio Guide & Release Notes** inside the app.

## Disclaimer & Legal Notice
Brio is an independent open-source project and is **not** a Google or YouTube product, nor is it endorsed by or affiliated with Google LLC, YouTube, or YouTube Music. Brio hosts no music library of its own; tracks stream directly from their original sources on-device.

## License
Brio is free, open-source software licensed under the **GNU General Public License v3.0 (GPLv3)**. See [LICENSE](LICENSE) for the full text.
