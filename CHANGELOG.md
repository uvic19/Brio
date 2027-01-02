# Changelog

All notable changes to **Brio** are documented here.

## [2.2.2] — 2027-01-02
### Changed
- **Independent Pinned Playlist Pills:** Clicking **Save as Pill** on a playlist now pins that playlist as an independent Custom Library Pill without adding its songs to your main Library (`Fresh` / `60+ Days Unheard`). Smart Rotation, sorting, and Undo operate independently on the pinned Pill.

## [2.2.1] — 2027-01-02
### Fixed
- **Android OTA Live-Update Checksum Format:** Updated `create-live-update-manifest.mjs` and `liveUpdates.js` to emit and validate lowercase 64-character hex SHA-256 checksums matching `@capawesome/capacitor-live-update` (`LiveUpdate.java`), fixing the `Checksum mismatch.` error on OTA bundle verification.

## [2.2.0] — 2027-01-02
### Added
- **Apple Music Default Skin & Unified Entry:** Set the Apple Music dark skin (`#FA243C`) as the default theme across the app, login screen, splash screen, and landing page (all 4 skins remain switchable in Settings).
- **Artist & Playlist Search + Show All Songs:** Added circular Artist cards and crisp `=s544`/`=w544` Playlist cards to Search & Header quick-search, plus a **Show All Songs** toggle on Artist pages powered by fast `WEB_REMIX` song search.
- **Playlist Import Choices & Undo:** Playlist detail views now offer **Merge into Library** and **Save as Pill** with 1-click Undo toggles.
- **Media Session & Persistent History:** Added `navigator.mediaSession` play/pause/prev/next/seek handlers for Bluetooth earbuds & OS media keys, persistent `Prev`/`Next` history across Smart Rotation, and `180ms` rapid-skip coalescing on Android.
- **In-App Update Banner (Electron & Android):** Persistent Home-screen update banner now surfaces available updates on both Electron Desktop and Android OTA Live Updates.

### Fixed
- **Turntable Layout & Transitions:** Dead-centered Play/Pause controls on all viewports and added smooth slide-left/enter-right disc & metadata transitions on track changes.
- **Playlist & Charts Reliability:** Fixed Home playlists opening `PlaylistDetailView`, Android `VL...` playlist fallback loading, `IN` default Charts & Explore region, `<select>` right-chevron alignment, and `Clear Smart Rotation` resetting playback history too.
- **Search & Dev Console:** Switched `searchYouTubeTracks` and `searchYouTubePlaylists` primary calls to `WEB_REMIX` (`SOCS=CAISAiAD`) to bypass `youtubei.js` 403s, and unregistered stale dev Service Workers in `main.jsx`.

## [2.1.0] — 2027-01-01
### Added
- **App Theme Skins (`Settings → Themes & Stage`):** Switch between **Brio Default** (`Obsidian Precision`), **Spotify**, **Apple Music**, and **YouTube Music** dark themes — adapting canvas contrast, glass blur, corner geometry, hover play controls, tactile press physics, and signature accents with zero flash on reload and Firestore sync.
- **8pt Grid, 4-Tier Type Scale & Open-Canvas Shelves:** Standardized spacing (`8 / 16 / 24 / 32px`), unified 4-size type scale (`Display`, `Heading`, `Body`, `Meta`), open-canvas `.media-item` shelves on Home/Explore/Playlists/Search (removing card-in-card clutter), and smooth page & popover entrance transitions (`page-enter`, `brioPopIn`).
- **Mobile Minimalism & Ergonomics:** Single-row `56px` mobile header (Search collapsed to icon button), 1-row horizontal scrollable mood chips on Home, slimmer `56px` MiniPlayer with non-clickable artist text on phones (preventing accidental artist jumps), and an Electron Home-screen update banner.

### Fixed
- **Android Playback Stability (`ExoPlaybackException 1004`):** Restored single-`ExoPlayer` architecture in `BrioPlaybackService.kt` with `NewPipeExtractor` primary + `VISIONOS` (`visitorData`) Innertube fallback, eliminating shared-`LoadControl` thread crashes.
- **Android Lyrics Auto-Scroll:** Removed `onScroll` false-triggering during smooth scroll animations on Android WebView so Lyrics auto-follow works reliably.
- **Android Long-Press Menu:** Suppressed native WebView `contextmenu` on touch devices and cancelled long-press timers on any scroll event (`6px` threshold, `850ms` hold).
- **Electron-Only Crossfade Clarity:** Hidden Crossfade toggles/sliders on Android & Web Settings (`Windows App Only` notice) and kept dual-deck crossfade strictly on Electron.

## [2.0.0] — 2026-12-31
### Added
- **Desktop Workspace & Navigation Overhaul:** Collapsible left navigation sidebar, collapsible right **Up Next** queue drawer with drag-to-reorder, simplified `HeaderBar`, `Ctrl+K` / `Cmd+K` **Command Palette**, and searchable split-pane **Settings**.
- **YouTube Music Integration (`WEB_REMIX` + Account Connection):** One-time **Connect YouTube Music** in Settings (`BrowserWindow` + `safeStorage` on Electron), plus personal YouTube Music playlists in **Library** and public browse via Netlify Functions on Web.
- **Full Explore, Artist & Album Pages:** **Home** (`Replay Deck`, `Smart Picks`, Mood chips), **Explore** (New Releases, Top Songs, Country Charts, Top Artists, Vibes & Moments, Sounds & Genres), dedicated **Artist** and **Album** pages with clickable artist links, **In-List Find + Remembered Sort**, and **Toast Undo (`Ctrl+Z`)**.
- **Dual-Deck Crossfade & `visionOS` Stream Proxy (Electron Only):** Hardware-scheduled Web Audio `AudioParam` crossfade (`Even Fade`, `Silk Curve`, `Beat Swap`), `200ms` pause/resume micro-fades, standby `<audio>` preloading, and direct `VISIONOS` / `IOS_PRODUCER` InnerTube audio streaming (`127.0.0.1` HTTP `Range` proxy) with automatic `403` retry. *(Crossfade is exclusive to Electron Desktop; Android & Web use standard transitions.)*
- **Audio-Master Video Mode & SponsorBlock:** `WEB_REMIX` official video counterpart matching with a manual **Switch Video (`1/N`)** cycle button (filtering `< 45s` clips and lyric uploads), plus optional **SponsorBlock Non-Music Skip** (off by default).
- **Multi-Source Live Lyrics & Line-by-Line Translation:** Waterfall across Unison, BetterLyrics, BiniLyrics, LRCLIB, KuGou, QQ Music, and YouTube Music (`Syllable` / `Word` / `Line` / `Plain`), 1-to-1 per-line **Translation** (`Translate into` + `Fallback`), **Snap to Live**, and `±250ms` timing offset.
- **Per-Device Settings Persistence:** Electron stores audio, crossfade, SponsorBlock, and lyrics settings per device in `device-settings.json` alongside `localStorage`.

## [1.2.3] — 2026-12-23
### Fixed
- **Android Stream Extraction & Multi-Client Fallback:** Stopped mixing `music.youtube.com` WebView cookies into `NewPipeExtractor`'s `youtube.com` downloader, added automatic Innertube (`ANDROID_VR` / `ANDROID` / `IOS`) fallback in `startPlaybackInternal` and `onPlayerError`, and ensured `pendingMediaItem` explicitly calls `play()`.
- **Turntable Spin Truthfulness & Error Counter Reset:** Stopped optimistic `isPlaying = true` on Capacitor before Media3 confirms `STATE_READY + isPlaying`, so the turntable never spins silently when a stream fails; manual Play/Next resets the consecutive error counter instead of letting it climb.
- **In-App Update Status & Android Download CTA:** Fixed `SettingsPage` reading `updateStatus?.status` and `updateStatus?.message` (instead of `.state`/`.error`) so Electron and Android update progress, errors, and a direct **Download APK** button display properly.

## [1.2.2] — 2026-12-23
### Fixed
- **Dynamic Custom Library Icons:** Removing `Gym` from Custom Libraries in Settings now hides the Gym (`Dumbbell`) icon across `TurntablePlayer`, `ClassicPlayer`, `TrackList`, and `HomePage`.
- **Phone Long-Press Context Menu:** Enabled long-press (450ms hold) on song rows and cards across mobile/Capacitor to open `TrackContextMenu` (documented in the in-app Guide).
- **Synced Lyrics Fallback & Indicator:** Added LRCLIB `/api/search` fallback with cleaned track title and primary artist when `/api/get` returns no synced `.lrc` lines, and added an explicit *"Unsynced lyrics • tap-to-seek unavailable"* pill for plain-text lyrics.
- **Android Background Playback, Notification & ANR Fixes:** Created the `brio_playback` notification channel explicitly in `BrioPlaybackService.onCreate()`, eliminated repeated background `startForegroundService()` calls that triggered Android 14+ foreground-service ANRs, moved remote-action delays off the stream-resolution executor onto a scheduled executor, stopped silent `WebView` fallback from killing Media3 background playback/notifications, and fixed the `connectYouTubeSession` black-screen dialog with a progress bar, close button, and third-party cookie support.

## [1.2.1] — 2026-12-20
### Added
- **Android Release Signing Pipeline:** Configured `signingConfigs.release` in `android/app/build.gradle` (supporting GitHub Actions environment variables and local `android/key.properties`) and updated `.github/workflows/release.yml` to build signed `app-release.apk` artifacts from repository keystore secrets for seamless in-place APK upgrades.
- Ignored `*.jks`, `*.keystore`, `android/key.properties`, `doc/`, and `electron-validation-dist/` in `.gitignore`.

## [1.2.0] — 2026-12-20
### Added
- **Home, Full-Width Explore & Dedicated Search Page:** Added a dedicated `Home` overview (`Explore` + `Your Library`), full-width `Explore` (`Trending by Year` 2026–90s, `Spotlight by Artist`, `Playlists & Mixes`, and `Not in Library` filter), and a dedicated `Search` page with `Not in Library` and `Playlists` filters.
- **YouTube Music Playlist Search & Viewer:** Search public YouTube Music playlists in Explore and Search, then open any playlist to browse tracks, **Play All**, or **Import Playlist** in one tap.
- **Editable Custom Libraries & Cross-Device Sync:** Create, rename, or remove personal library pills in Settings (removing the forced `Gym` default), and sync custom libraries plus all customizable preferences in real time via Firebase Firestore.
- **Brio Wrapped & Backup Export:** Added `#1 Soundscape` hero summary, Top 5 Tracks & Artists leaderboards, 60+ days neglected gems, and RFC-4180 **CSV / JSON** library backup export.
- **Web/Electron Right-Click Context Menu:** Added right-click track menu with Play Now, Queue Next, Add to Library, `Add to Custom Library` submenu, Copy Song Link, and Remove from Library.
- **Mobile Bottom Navigation:** Added a touch-friendly bottom navigation bar (`Home`, `Explore`, `Library`, `Settings`) on phone viewports and decluttered the top bar.
- **Android Home-Screen Widget:** Added a dark frosted-glass home-screen widget (`BrioWidgetProvider`) with live track metadata and Play/Pause + Next controls.
- **Redesigned Settings & Expanded Guide:** Grouped dark Settings layout with live custom color picker, plus Mac & iPhone Safari/Chrome PWA install instructions, YouTube session guidance, and troubleshooting in the Brio Guide.

### Fixed
- Fixed pre-paint splash theme flash, stopped splash icon rotation, and themed the browser OAuth callback page to match the active accent color.
- Improved Android next-track gap and cold-start playback via ExoPlayer `DefaultLoadControl` preloading, serialized prefetching, and WebView fallback synchronization.
- Fixed Search dropdown z-index stacking, YouTube search result limits (up to 40 results + continuation), `THEME_PRESETS` iteration in Settings, and `For You` artist seeding.

### Deferred
- **Spatial / 8D / Live Concert DSP** and **Device Handoff** remain deferred to a future update so `v1.2.0` ships with verified core playback across all platforms.

## [1.1.1] — 2026-12-18
### Fixed
- Lyrics font-size controls now open and close by tapping `Aa`, making them usable on phones; the icon is intentionally subdued until needed.
- Increased phone Turntable control button size and spacing to reduce mis-taps.
- Android Smart Rotation upcoming tracks now use the Smart Rotation heap instead of library `lastPlayedAt` ordering.
- Android and web API routes now include Capacitor CORS headers, including the no-update response.
- Electron update errors now explain the private-repository limitation instead of exposing the raw GitHub feed error.

## [1.1.0] — 2026-12-18
### Added
- Added the cross-platform Brio Guide with active feature explanations, platform availability, update behavior, and release history.
- Added an info button beside Settings in the main header and inside Settings on Android and desktop.

### Fixed
- Video Mode now searches through the platform bridge for a separate official music-video result instead of rendering the track's original YouTube Music audio/Topic upload as a fake video.
- Android/web video search now uses the Netlify `yt-video-search` function; Electron uses a dedicated IPC handler.
- Android live-update checks now distinguish an unpublished update, unreachable endpoint, timeout, and server error.
- Video Mode now uses native YouTube controls while Brio preserves audio/video timestamp synchronization.
- Video search rejects unknown channels and unsuitable lyric, cover, remix, visualizer, live, and fan uploads.
- Lyrics font-size controls collapse to `Aa` until hovered or focused, and YouTube captions are not requested by Brio.

### Release note
- Android live updates cover compatible web-bundle changes. Native Android changes require a new APK. This release's APK artifact is debug-signed because no production keystore is configured yet.

## [1.0.2] — 2026-12-17 (Android Playback Race Fix)
### Fixed
- Android track changes now carry an explicit video ID through native playback events, preventing stale native positions or old playback states from updating the newly selected track.
- Rapid Next/Previous changes and repeated queue updates are guarded by native load generations so an older stream-resolution job cannot replace the latest track.
- Native queue prefetch prioritizes only the next track, avoiding extractor backlog that delayed the current song.
- Native playback identity and position are persisted so reopening Brio restores the live track state reliably after Android process or Recent Apps lifecycle changes.
- Removed the native `getStatus()` polling loop after track loads, preventing repeated bridge calls and ANR-style launch stalls.
- Serialized upcoming-track stream prefetching to prevent concurrent NewPipeExtractor work and duplicate queue resolution.
- Added explicit manual-track stream preloading and synchronized NewPipe resolution to reduce button/earbud next-track delay.
- Removed the Snooze action button from Turntable and Classic player views.
- Manual Next now uses the same prefetched native queue mechanism as automatic track advancement.
- Reopening Brio prioritizes the live native Media3 track over stale Firestore playback snapshots.
- Removed the Sleep Timer UI and timer behavior.
- Fixed Android queue repetition by updating rotation history/play counts when native auto-advance begins, and fixed Previous history for native transitions.
- Prevented duplicate earbud Next commands and added a library fallback when the native queue has not populated yet.
- Stopped starting Android's foreground playback service during app launch or paused cueing; it now starts only for actual autoplay, avoiding the observed foreground-service timeout/ANR.
- Native media items now retain their YouTube video ID across service/controller reconnections, keeping restored UI state aligned with the actual player item.
- Manual stream preloads cancel queued upcoming-track prefetch work so user-initiated playback is not stuck behind background extraction.
- Centered Turntable song details on phone layouts and made the Smart Rotation ON/OFF status explicit.
- Hid YouTube-session prompts in Home and Settings behind a disabled feature flag; public-track playback remains available without that connection.
- Snooze now snoozes the current track for 30 days without unexpectedly advancing playback.
- Turntable Gym, Spotlight, and Snooze actions move above the track title, leaving long song names more room to wrap.

### Known limitations
- YouTube stream extraction remains subject to YouTube protocol changes. Keep NewPipeExtractor current if extraction failures return.
- Web playback remains subject to YouTube IFrame/embed restrictions.

### Verification
- `npm test` (6 tests), `npm run lint`, `npm run android:sync`, and Android `assembleDebug` pass.
- Installed and cold-launched on a Galaxy A35 (Android 16); verified playback starts without an ANR, and manual Next/Previous update the displayed track and timeline.

## [1.0.1] — 2026-12-17 (Android Playback & Cross-Platform Stability)
### Fixed
- Android playback now uses NewPipeExtractor for YouTube stream extraction, including signature and `n` parameter handling, instead of hand-written Innertube requests.
- Android Media3 playback remains active while Brio is in Recents, with screen-off audio, lock-screen controls, and a persistent One UI media notification.
- Swiping Brio away from Recents explicitly stops playback; Home, screen lock, and backgrounding do not.
- Turntable progress and timestamps now advance from the native playback clock and remain accurate after seeking.
- Native playback retries use NewPipeExtractor and no longer return to the obsolete resolver.
- The next queued stream is prefetched and short-lived stream URLs are cached to reduce song-change latency.
- Android YouTube session connection, local session storage, `LOGIN_REQUIRED` handling, and Settings controls are available.
- Electron OAuth browser callbacks, duplicate launches, and occupied local server ports are handled safely.
- Turntable scrub preview remains React-owned, and the Android back-exit toast stays on one line.

### Known limitations
- YouTube can change extraction requirements; NewPipeExtractor must be updated when YouTube changes its stream protocol.
- Age-restricted, Premium-only, region-locked, or otherwise unavailable videos may still fail.
- Web playback remains subject to YouTube IFrame/embed restrictions; native Android and Electron are the supported background-playback shells.

### Verification
- `npm test`, `npm run lint`, `npm run build`, `npm run android:sync`, and Android `assembleDebug` completed.
- Physical Galaxy A35 verification confirmed Media3 `PLAYING`, an active non-clearable `brio_playback` notification, screen-off/background playback, and lock-screen Next changing the notification track while the process remained alive.
- No `HTTP 403` stream error or `getStatus()` polling calls appeared in the final ADB verification.

## [1.0.0] — 2026-12-17 (Core Daily-Driver)
### Added
- **Pitch Streamer** default dark skin (`#000000` / `#121212`) with **Liquid Glass** & **Analog Studio** skins and **Coral / Mint / Lilac** accents in Settings.
- **Smart Rotation** Max-Heap engine ($O(N)$ build, $O(\log N)$ pop/update) with decay, **Spotlight (14d)**, **Snooze (30d)**, and 24h cooldown.
- **Pills** (*Fresh*, *Gym*, *60+ Days Unheard*), **Up Next** queue strip, **Ring Buffer** *Previous* (`C = 50`), and **Inverted Token Search**.
- **Play Page** with **Turntable View** (outer SVG progress ring, 2-turn rotational CD scrub, poster tinting), **Classic View**, **Volume Control**, and **Fade-Out Sleep Timer**.
- **Platform Note (Web vs. Native):** Web (`/app`) supports Smart Rotation, playlist import, global search, and YouTube IFrame playback; screen-off playback, native media controls, and label embed-restricted tracks require **Electron** or **Android APK**.
- **Firebase Google Sign-In** & Firestore per-user track sync (`users/{uid}/tracks`).
- **Native Shells:** Electron (`youtubei.js` delta-sync + Windows System Tray) and Capacitor Android `Media3` foreground service.
- **Public Website (`brio.kridleapps.dev`):** AEO/GEO/SEO-optimized Landing Page, Downloads, and Changelog.
