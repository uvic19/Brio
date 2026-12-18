# Brio — Codex v1.1.0 Release Handoff

This handoff records the implementation and release work completed by Codex for Brio v1.1.0.

## Release status

- Version: `1.1.0`
- Android version code: `4`
- Branch: `main`
- Release tag: `v1.1.0`
- Automated checks: lint, 22 tests, production build, and diff check passed.
- Android APK note: the current GitHub workflow produces a debug-signed APK because no production keystore is configured in the repository. Do not treat that artifact as the final long-term native upgrade path.

## Implemented features

- Live Lyrics page with synced-line highlighting, click-to-seek, scrolling, retry/empty/error states, and expandable font-size control.
- Web/Electron Audio / Video Mode with synchronized handoff between the audio player and matched YouTube video.
- Native YouTube video controls for pause, seek, volume, captions, quality, and fullscreen.
- Trusted official-video matching with title spelling tolerance, primary-artist search, duration checks, and known-label channel validation. Lyrics, covers, remixes, visualizers, live uploads, fan uploads, and unknown channels are rejected.
- Turntable and Classic player refinements, including video-mode metadata placement and Previous/Next controls.
- Coral, Mint, Lilac, and custom accent themes.
- Electron Windows updater support through `electron-updater`.
- Android Capacitor live-update plumbing with checksum-validated release manifests and native-version compatibility checks.
- Cross-platform Brio Guide available from the info icon beside Settings and inside Settings.
- Owner-deferred audio polish removed from active UI and runtime: crossfade, auto-volume leveling, intro/outro silence skip, gapless playback, pitch scrub, equalizer, and Bluetooth profile switching.

## Platform behavior

- Web: browser playback, library, lyrics, themes, search, and Video Mode.
- Electron: Web feature set plus desktop playback, tray controls, and Windows automatic updates.
- Android: native Media3 background audio, lock-screen controls, library, lyrics, themes, and compatible web-bundle live updates. Video Mode remains unavailable on Android.

## Update behavior

- Electron downloads compatible Windows releases automatically and applies them after restart.
- Android live updates can replace web assets without reinstalling when the native version code matches.
- Android native changes require a new APK.
- The Android update check is currently user-triggered from Settings.

## Release gate

Before every future push or tag, update `src/components/InfoPage.jsx` with the release history, active features, platform behavior, and user-facing update notes. Keep it synchronized with `CHANGELOG.md` and release notes.

## Verification

```text
npm run lint       passed
npm test -- --run  22 tests passed
npm run build      passed
git diff --check   passed
```

The Vite build retains the existing large application-chunk warning. It is a performance follow-up, not a release-blocking build failure.

## Next release memory

The next version is the final pre-public-release polish pass. Rebuild `README.md` as professional open-source documentation, add truthful badges/screenshots, document installation, development, Firebase setup, architecture, testing, troubleshooting, contribution guidance, license/legal boundaries, and update behavior. Prepare polished screenshots and an accurate LinkedIn launch narrative. Update the in-app Guide and all release docs before tagging.
