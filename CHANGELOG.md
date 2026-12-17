# Changelog

All notable changes to **Brio** are documented here.

## [1.0.0] — Core Daily-Driver (In Progress)
### Added
- **Pitch Streamer** default dark skin (`#000000` / `#121212`) with **Liquid Glass** & **Analog Studio** skins and **Coral / Mint / Lilac** accents in Settings.
- **Smart Rotation** Max-Heap engine ($O(N)$ build, $O(\log N)$ pop/update) with decay, **Spotlight (14d)**, **Snooze (30d)**, and 24h cooldown.
- **Pills** (*Fresh*, *Gym*, *60+ Days Unheard*), **Up Next** queue strip, **Ring Buffer** *Previous* (`C = 50`), and **Inverted Token Search**.
- **Play Page** with **Turntable View** (outer SVG progress ring, 2-turn rotational CD scrub, poster tinting), **Classic View**, **Volume Control**, and **Fade-Out Sleep Timer**.
- **Platform Note (Web vs. Native):** Web (`/app`) supports Smart Rotation, playlist import, global search, and YouTube IFrame playback; **Crossfade (3s)**, screen-off playback, and label embed-restricted tracks require **Electron** or **Android APK**.
- **Firebase Google Sign-In** & Firestore per-user track sync (`users/{uid}/tracks`).
- **Native Shells:** Electron (`youtubei.js` delta-sync + Windows System Tray) and Capacitor Android `Media3` foreground service.
- **Public Website (`brio.kridleapps.dev`):** AEO/GEO/SEO-optimized Landing Page, Downloads, and Changelog.
