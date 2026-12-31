# Brio — Technical Architecture

**Brio** is a minimalist, cross-platform music player built on a shared **React + JavaScript (Vite)** UI core, paired with **Capacitor (`Media3`)** on Android, **Electron** on Windows Desktop, **Firebase Firestore** for cross-device state synchronization, and **Netlify** for the public web presence (`brio.kridleapps.dev`).

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph UI["Shared Frontend (React + Vite + Tailwind + shadcn/ui)"]
        Home["Home, Explore & Search"]
        Player["Turntable / Classic View"]
        Blend["Blend Editor [Deferred; version TBD]"]
        Lyrics["Live Lyrics"]
        Wrapped["Settings, Brio Wrapped & Sync"]
    end

    subgraph Core["DSA & State Engine (Pure JS)"]
        Heap["Max-Heap Smart Rotation + Map"]
        Intervals["Interval Merge + Binary Search [Deferred; version TBD]"]
        LyricsBS["Binary Search (.lrc)"]
        SearchIdx["Inverted Token Index"]
        Ring["Ring Buffer History"]
    end

    subgraph Shells["Native Playback & Stream Shells"]
        Android["Capacitor + Android Media3"]
        Desktop["Electron + youtubei.js + Tray CD"]
    end

    subgraph Cloud["Cloud & External APIs"]
        FB["Firebase Firestore (Tracks, Counts, Last-Played Sync)"]
        YT["YouTube (NewPipeExtractor + Web IFrame)"]
        LRC["LRCLIB API"]
    end

    UI --> Core
    Core --> Shells
    UI --> FB
    Android -->|Just-in-time stream| YT
    Desktop -->|Delta Sync + Just-in-time stream| YT
    Lyrics --> LRC
```

---

## 2. Core Data Structures & Algorithms

| Module | Data Structure / Algorithm | Time Complexity | Why This Over Naive Alternatives |
| :--- | :--- | :--- | :--- |
| **Smart Rotation** | Binary **Max-Heap** + `HashMap` | Build $O(N)$, Update $O(\log N)$, Lookup $O(1)$ | Avoids $O(N \log N)$ full-array `Array.sort()` on every skip; enforces cooldowns and **Spotlight (14d)** deterministically without locking out favorites. |
| **Blend Mode** *[Deferred; version TBD]* | **Sorted Interval Merging** + **Binary Search** | Merge $O(K \log K)$, Seek $O(\log K)$ | Preserved for a later version because Capacitor/Android playback is not currently stable enough for the added native clipping and crossfade complexity. |
| **Live Lyrics** | **Binary Search** on sorted timestamps | $O(\log L)$ per tick | Constant-frame-budget active line lookup during 30–60Hz progress updates and rapid CD scrubbing. |
| **Library Search** | **Inverted Token / Prefix Index** | Query $< 1\text{ms}$ | Eliminates repeated `.includes()` scans and GC churn across 1,092+ tracks per keystroke. |
| **YouTube Sync** | **Hash Set Delta Diffing** | $O(M + N)$ | Computes added/removed track IDs against Firestore so only diffs are batch-written, preserving free-tier quotas. |
| **Previous Track** | **Fixed-Capacity Ring Buffer** | $O(1)$ push/pop | Bounded memory without $O(N)$ `Array.shift()` overhead. |

---

## 3. Native Shell Responsibilities

### 3.1 Android (Capacitor + `Media3`)
- **`MediaSessionService` (`foregroundServiceType="mediaPlayback"`):** Keeps playback alive with the screen off, generates One UI notification & lock-screen media widgets, and handles AVRCP earbud commands (Realme Buds T310).
- **`MediaItem.ClippingConfiguration` *[Deferred; version TBD]*:** Will wrap **Blend Mode** slices natively in `ClippingMediaSource` only after the Capacitor/Android playback foundation is stable enough for the added complexity.
- **NewPipeExtractor:** Resolves public YouTube audio streams on-device before passing them to Media3; ordinary public-track playback does not require a YouTube Music sign-in.
- **Session boundary:** The legacy in-app YouTube WebView session capture is not used by the NewPipe playback path, and its UI is hidden pending a supported authenticated use. Do not mix those cookies into native playback requests.

### 3.2 Windows Desktop (Electron)
- **InnerTube & Stream Proxy (`ytmClient.cjs` + `main.cjs`):** Resolves unciphered audio streams via `VISIONOS` (with `IOS_PRODUCER` fallback) and proxies byte ranges through a local `127.0.0.1` HTTP `Range` server into dual-deck Web Audio (`NativeAudioPlayer`) for hardware-scheduled crossfades (`Even Fade`, `Silk Curve`, `Beat Swap`).
- **YouTube Music (`WEB_REMIX`):** Connects once via `BrowserWindow` + `safeStorage` for personal playlists, Explore, Artist/Album pages, and official video counterpart matching.
- **System Integration:** Keyboard shortcuts, `localhost:41731` Auth-compatible server, per-device `device-settings.json`, and dynamic Windows System Tray CD icon + playback controls (`tray.setImage` + Tray context menu).

---

## 4. Data Model (Firebase Firestore)

- `users/{uid}/library/snapshot`: `{ tracks: [{ videoId, title, artist, album, durationSec, artworkUrl, viewCount, isGym, playCount, lastPlayedAt, spotlightUntil, snoozedUntil, isDeadLink, addedAt }], count, updatedAt }` *(+ `blendSlices` [Deferred; version TBD])*
- `users/{uid}/playback/lastPlayed`: `{ activeTrackId, positionSec, updatedAt }`
- `users/{uid}/playback/preferences`: `{ themeId, customThemeColor, playerView, customLibraries, sortBy, isSmartRotationActive, updatedAt }`
- `users/{uid}/playback/activeDevice` *[Deferred; version TBD]*: `{ deviceId, deviceName, activeTrackId, positionMs, isPlaying, updatedAt }`
- Audio-polish & DSP preferences (`crossfadeEnabled`, `volumeLeveling`, `silenceSkip`, `gaplessEnabled`, `pitchScrub`, `eqProfile`, `eqBands`, `dspMode`, and `bluetoothAutoSwitch`) are deferred and are not part of the live preference schema.

*Security Invariant:* Raw YouTube stream URLs expire (~6 hours) and are **never** persisted to Firestore; they are resolved just-in-time on-device.

---

## 5. Honest Engineering Trade-offs & Scaling Bottleneck
- **Trade-off (Electron vs. Tauri):** Electron increases binary size (~150MB) compared to Tauri (~10MB), chosen intentionally so Node.js `youtubei.js` executes in-process without bundling an external sidecar.
- **Scaling Bottleneck:** Loading the full track index into memory for the Inverted Token Index and Max-Heap scales effortlessly up to ~10,000 tracks (`< 5MB` RAM); beyond ~50,000 tracks, pagination/IndexedDB sharding would be required.

---

## 6. Requirement Traceability Matrix

| Version | Core Deliverables | Verification Target |
| :--- | :--- | :--- |
| **`v1.0.0`** | Centralized Dark Theme, Sync, Smart Rotation (ON/OFF), Spotlight (14d), Snooze, Pills, 1-tap Gym toggle, Turntable (Tonearm + Touch Scrub) / Classic View, 3-Dot Menu, Searchable Settings, `brio.kridleapps.dev` Web + Electron Desktop + Android `Media3` (Phase C) | Unit tests (6/6) + Web + Electron + Galaxy A35 |
| **`v1.1.0`** | Live Lyrics, Web/Electron-only Audio / Video Switch, desktop Turntable alignment, updater plumbing, theme/video refinements | Unit tests + Electron/Web + Galaxy A35 ADB verification |
| **`v1.2.0`** | Discover, Device Handoff, Brio Wrapped, JSON/CSV Export, A35 Widget, `brio.kridleapps.dev` roadmap | Cross-device handoff + Lighthouse AEO/GEO/SEO |
| **`v1.3.0`** | Discover (*For You* + Shuffle), Device Handoff, Brio Wrapped, JSON/CSV Export, A35 Widget, `brio.kridleapps.dev` (Netlify + AEO/GEO/SEO + Wiki) | Cross-device handoff + Lighthouse AEO/GEO/SEO |
