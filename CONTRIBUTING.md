# Contributing to Brio

Thank you for considering contributing to **Brio**! Whether you are fixing a bug, improving documentation, or helping bring Brio to **macOS**, **iOS**, or **Linux**, your PRs are welcome.

## Codebase Rules (Read First)
Please review [AGENTS.md](AGENTS.md) before writing code:
- **JavaScript (ESM) only** — no TypeScript.
- **UI Stack:** React + Vite + Tailwind CSS + `lucide-react` + `react-icons`.
- **Theme Tokens Only:** Never hardcode Tailwind colors (`bg-red-*`, `text-amber-*`, etc.) inside components. Always use CSS variables from `src/styles/theme.css` (`var(--bg)`, `var(--surface)`, `var(--text)`, `var(--text-dim)`, `var(--accent)`, `var(--accent-soft)`, `var(--accent-border)`).
- **4 Mandatory UX States:** Every page/view must handle Loading (skeleton), Empty (with CTA), Error (with Retry), and Responsive (`390px` mobile & `1440px` desktop).
- **Keep Components Small:** Keep UI components presentational and focused; place external APIs/Firebase in `src/services/` and state/orchestration in `src/hooks/` or `src/App.jsx`.
- **Docs Sync:** If you add or change user-facing features or platform support, update [src/components/InfoPage.jsx](src/components/InfoPage.jsx), [CHANGELOG.md](CHANGELOG.md), and [README.md](README.md) in the same PR.

## Help Wanted (`v1.3.0+`)
We are especially looking for contributors in these areas:
1. **macOS (`.dmg`)** — Electron macOS build config, `NSUserNotification` / media key hooks, and `macos-latest` CI workflow.
2. **Native iOS (`.ipa`)** — `@capacitor/ios` Swift `AVPlayer` plugin with `AVAudioSession` background playback and `MPNowPlayingInfoCenter` lock-screen controls for AltStore / SideStore.
3. **Linux (`AppImage` / `.deb`)** — Electron Linux packaging, MPRIS D-Bus media integration, and tray icon support.
4. **Deferred Features** — Reliable **Blend Mode** (multi-slice interval playback), cross-platform **Audio DSP**, and **Device Handoff**.

## Pull Request Workflow
1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Make small, focused commits using [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
3. Run all local checks before opening a PR:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
4. Open a Pull Request describing what changed, which platforms you tested on, and any screenshots or screen recordings for UI changes.

## Community Standards
By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).
