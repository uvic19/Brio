<div align="center">
  <img src="public/brio-banner.jpg" alt="Brio" width="680" />
  <p><strong>A minimal, dark-themed, cross-platform personal music player powered by Smart Rotation and your YouTube Music playlists.</strong></p>

  <p>
    <a href="https://github.com/uvic19/Brio/releases"><img src="https://img.shields.io/badge/version-v2.2.2-FA243C?style=flat-square" alt="Version v2.2.2" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPLv3-blue?style=flat-square" alt="License GPLv3" /></a>
    <img src="https://img.shields.io/badge/platforms-Android%20%7C%20Windows%20%7C%20Web%20%7C%20PWA-18181b?style=flat-square" alt="Platforms" />
    <img src="https://img.shields.io/badge/stack-React%20%C2%B7%20Vite%20%C2%B7%20Capacitor%20%C2%B7%20Electron%20%C2%B7%20Firebase-18181b?style=flat-square" alt="Stack" />
  </p>

  <p>
    <a href="https://brio.kridleapps.dev">Website</a> •
    <a href="#features-v210">Features</a> •
    <a href="#platform-support-matrix">Platforms</a> •
    <a href="#installation--downloads">Downloads</a> •
    <a href="#local-development-bring-your-own-firebase">Local Setup</a> •
    <a href="#roadmap--help-wanted">Contributing</a>
  </p>
</div>

---

## Why Brio?

Standard shuffle algorithms on 1,000+ song playlists tend to replay the same 30 tracks while burying hundreds of favorites. **Brio** solves that with a deterministic **Binary Max-Heap Smart Rotation** engine paired with a distraction-free, dark-first UI (`Obsidian Precision`) that runs natively on **Android (`Media3`)**, **Windows Desktop (`Electron`)**, **Mac & iOS (PWA)**, and the **Web**.

Your library, play counts, custom collections, and accent preferences stay synchronized across devices using your own **Firebase** project.

---

## Table of Contents

- [Features (`v2.2.2`)](#features-v222)
- [Platform Support Matrix](#platform-support-matrix)
- [Installation & Downloads](#installation--downloads)
- [Migrating from Spotify or Apple Music](#migrating-from-spotify-or-apple-music)
- [Architecture & Algorithms](#architecture--algorithms)
- [Local Development (Bring Your Own Firebase)](#local-development-bring-your-own-firebase)
- [Troubleshooting & Known Boundaries](#troubleshooting--known-boundaries)
- [Roadmap & Help Wanted](#roadmap--help-wanted)
- [Disclaimer & Legal Notice](#disclaimer--legal-notice)
- [License](#license)

---

## Features (`v2.2.2`)

### App Themes, Open-Canvas UI & Navigation
- **4 Dark App Theme Skins (`Settings → Themes & Stage`):** Keep **Brio Default** (`Obsidian Precision`) or switch between **Spotify**, **Apple Music**, and **YouTube Music** dark themes — adapting canvas contrast, glass blur, corner geometry, hover play controls, tactile press physics, and signature accents.
- **8pt Grid, 4-Tier Type Scale & Smooth Transitions:** Open-canvas artwork-first shelves on Home/Explore/Playlists/Search, single-row mobile header & mood strip, and smooth `page-enter` transitions across every view.
- **Home Overview & Sidebars:** Collapsible left navigation, collapsible right **Up Next** drawer with drag-to-reorder, `Ctrl+K` **Command Palette**, and **Home** (`Replay Deck`, `Smart Picks`, Mood chips).
- **Full-Width Explore & Artist/Album Pages:** Browse **New Releases**, **Top Songs**, **Country Charts**, **Top Artists**, **Vibes & Moments**, and **Sounds & Genres**, with dedicated **Artist** and **Album** pages.
- **YouTube Music Connect:** Connect your YouTube Music account once in Settings to access your personal YouTube Music playlists alongside public playlist import.

### Smart Playback, Crossfade & Video
- **Smart Rotation:** Max-Heap freshness ranking combining `lastPlayedAt` decay, `playCount`, 24-hour cooldowns, and **Spotlight (14d)** frequency boosts — with an explicit `ON`/`OFF` toggle.
- **Dual-Deck Crossfade (Electron Only) & SponsorBlock:** Hardware-scheduled Web Audio crossfades (`Even Fade`, `Silk Curve`, `Beat Swap`) exclusively in the Electron Desktop app via `VISIONOS` InnerTube streaming, plus optional **SponsorBlock Non-Music Skip**.
- **Turntable View & Classic View:** Spinning CD player with outer SVG progress ring, smooth `requestAnimationFrame` interpolation, and 2-turn rotational CD scrubbing — or switch to Classic artwork + seekbar.
- **Multi-Source Live Lyrics & Translation:** Waterfall across Unison, BetterLyrics, BiniLyrics, LRCLIB, KuGou, QQ Music, and YouTube Music (`Syllable` / `Word` / `Line` / `Plain`), 1-to-1 per-line **Translation**, **Snap to Live**, and `±250ms` timing offset.
- **Audio-Master Video Mode (Web & Electron):** Switch seamlessly to a matched official music video synced to the audio stream, with a **Switch Video** button to cycle candidates.

### Insights, Sync & Native Polish
- **Brio Wrapped & Backup Export:** `#1 Soundscape` hero card, **Top 5 Tracks** and **Top 5 Artists** leaderboards, **60+ Days Neglected Gems**, and portable **JSON / CSV** library exports.
- **Multi-Playlist Delta-Sync:** Import public or unlisted YouTube / YouTube Music playlists via $O(M+N)$ `Set` diffing, interactive side-by-side duplicate resolver, and dead-link flagger.
- **Real-Time Preference Sync:** Custom libraries, accent theme colors (`Coral`, `Mint`, `Lilac`, or live custom hex picker), player view, and sort order sync across devices via Firestore.
- **Web/Electron Right-Click Menu & Mobile Bottom Nav:** Desktop context menu with `Add to Custom Library` submenu, and a full-height touch-friendly bottom navigation bar on phones.
- **Android Home-Screen Widget:** Dark frosted-glass widget (`BrioWidgetProvider`) with live track title/artist and Play/Pause + Next controls.

---

## Platform Support Matrix

| Platform | Audio Engine | Background & System Controls | Video Mode | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Android** (`Capacitor`) | `NewPipeExtractor` + `Media3` (`ExoPlayer`) | Foreground `MediaSessionService`, lock-screen controls, earbuds AVRCP, home-screen widget | No | Shipped (`v1.2.1`) |
| **Windows** (`Electron`) | Local `127.0.0.1` HTTP `Range` stream proxy + YouTube IFrame fallback | System Tray CD icon, tray controls, media keys, auto-updater | Yes | Shipped (`v1.2.1`) |
| **Web** (`brio.kridleapps.dev/app`) | YouTube IFrame Player API | Foreground browser tab | Yes | Shipped (`v1.2.1`) |
| **Mac & iPhone / iPad** (PWA) | YouTube IFrame Player API | Standalone Dock / Home Screen web app | Yes | Install via Safari / Chrome PWA |
| **macOS `.dmg` / iOS `.ipa` / Linux** | Native Desktop / `AVPlayer` | Native OS integration | — | **Help Wanted (`v1.3.0`)** |

---

## Installation & Downloads

- **Web App:** Open [brio.kridleapps.dev/app](https://brio.kridleapps.dev/app) in any modern browser.
- **Windows & Android Binaries:** Download `Brio-Setup-2.2.2.exe` (Windows) or the signed release APK `Brio-v2.2.2.apk` (Android) from [GitHub Releases](https://github.com/uvic19/Brio/releases).
- **Mac (Safari 17+):** Open `brio.kridleapps.dev/app` → **File → Add to Dock…** (or click **Install App** in Chrome/Edge/Arc).
- **iPhone / iPad (Safari):** Open `brio.kridleapps.dev/app` → **Share → Add to Home Screen**.

---

## Migrating from Spotify or Apple Music

1. Export or transfer your playlists to **YouTube Music** using a tool like TuneMyMusic or Soundiiz.
2. Set the YouTube Music playlist to **Unlisted** or **Public** and copy its URL (or connect your Google account inside Brio).
3. Open **Sync & Clean** in Brio to delta-sync only new tracks without duplicating your existing history.

---

## Architecture & Algorithms

See [architecture.md](architecture.md) for the full system diagram, Firestore schema, and native shell details.

| Module | Data Structure / Algorithm | Complexity | Purpose |
| :--- | :--- | :--- | :--- |
| **Smart Rotation** | Binary **Max-Heap** + `HashMap` | Build $O(N)$, Update $O(\log N)$ | Balances freshness decay, play counts, and Spotlight boosts |
| **Live Lyrics** | **Binary Search** on sorted `.lrc` lines | $O(\log L)$ per tick | Frame-accurate lyric tracking during scrubbing |
| **Library Search** | **Inverted Token / Prefix Index** | $< 1\text{ms}$ query | Instant local search across 1,000+ tracks |
| **Delta-Sync** | **Hash Set Diffing** | $O(M + N)$ | Writes only added/removed track diffs to Firestore |
| **Previous History** | **Fixed-Capacity Ring Buffer** | $O(1)$ | Bounded backward navigation without array shifts |

---

## Local Development (Bring Your Own Firebase)

### Prerequisites
- **Node.js** `22+` (CI uses Node 24) and **npm**
- A **Firebase** project with **Authentication (Google Sign-In)** and **Cloud Firestore** enabled
- *(Optional for Android)* Android Studio + JDK 21 + Android SDK

### Setup
1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/uvic19/Brio.git
   cd Brio
   npm install
   ```
2. Create your `.env` from `.env.example` and fill in your Firebase web config:
   ```bash
   cp .env.example .env
   ```
3. Deploy or configure [firestore.rules](firestore.rules) in your Firebase project so authenticated users can read/write `users/{uid}/**`.
4. Start the local dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173/app` in your browser.

### Available Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server with `/api/yt-*` local routes |
| `npm run build` | Build production web assets into `dist/` |
| `npm test` | Run Vitest unit test suite |
| `npm run lint` | Run ESLint across `src/` |
| `npm run electron:start` | Build `dist/` and launch the Windows Electron app |
| `npm run electron:dist` | Build Windows NSIS installer into `electron-dist/` |
| `npm run android:sync` | Build `dist/` and sync assets/plugins into `android/` |

---

## Troubleshooting & Known Boundaries

- **Web playback restrictions:** Brio's Web app plays via the official YouTube IFrame API. Videos with owner embed restrictions or region locks cannot play in a browser iframe — use the **Windows Electron** or **Android** app for native stream playback.
- **Android background playback:** Ensure Notifications are allowed for Brio and set Battery usage to **Unrestricted** in Android App Info so One UI / vendor battery savers do not sleep `BrioPlaybackService`.
- **Android YouTube Session:** Ordinary public tracks use `NewPipeExtractor` and do **not** require signing in to YouTube. Only connect a YouTube session in Settings if Android hits account-verification / age-restricted errors.
- **APK signing & upgrades:** Release APKs starting with `v1.2.1` are signed with the project's permanent release keystore for seamless in-place upgrades. If you are updating from an older debug-signed `v1.2.0` or earlier build, uninstall once before installing `Brio-v1.2.1.apk`.

---

## Roadmap & Help Wanted

We welcome open-source contributions! Now that `v1.2.1` is live, **`v1.3.0`** and future milestones are open for community PRs:

### Priority Areas for Contributors (`v1.3.0+`)
- **macOS Desktop (`.dmg`):** Universal / Apple-Silicon Electron packaging & macOS Media Key / Touch Bar integration via GitHub Actions `macos-latest`.
- **Native iOS (`@capacitor/ios` + Swift `AVPlayer`):** Background audio, AirPods media events, `MPNowPlayingInfoCenter` lock-screen controls, and `.ipa` workflow for AltStore / SideStore sideloading.
- **Linux Desktop (`AppImage` / `.deb`):** Electron packaging, MPRIS D-Bus media controls, and system tray testing across GNOME/KDE.
- **Deferred Audio & Sync Backlog:** **Blend Mode** (multi-slice interval playback), **Spatial / 8D / Concert DSP** (reliable cross-platform audio pipeline), and **Device Handoff** (sub-second live state takeover).
- **Automated UI & E2E Tests:** End-to-end Playwright / Espresso coverage across Web, Electron, and Android.

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before opening a PR!

---

## Disclaimer & Legal Notice

Brio is an independent open-source project and is **not** a Google or YouTube product, nor is it endorsed by or affiliated with Google LLC, YouTube, or YouTube Music. Brio hosts no music library of its own; tracks stream directly from their original sources on-device.

---

## License

Brio is free, open-source software licensed under the **GNU General Public License v3.0 (GPLv3)**. See [LICENSE](LICENSE) for the full text.
