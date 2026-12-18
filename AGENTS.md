# Brio — Contributor & Agent Guide

## Stack & Rules
- **Language:** JavaScript (ESM) only — no TypeScript.
- **UI:** React + Vite + Tailwind CSS + `lucide-react` + `react-icons`.
- **Theme:** Strictly dark-themed (`Obsidian Precision`). All colors, neon-pastel accents, and frosted-glass tokens live in `src/styles/theme.css` and `src/config/themes.js`.
- **Architecture:**
  - `src/components/` — Presentational UI components (~50 lines max per component where practical).
  - `src/hooks/` — Stateful React hooks and playback/queue orchestration.
  - `src/services/` — External APIs, Firebase Firestore, and native bridge adapters.
  - `src/config/` — Centralized theme presets and constants.
- **UX States:** Every view must support Loading (skeleton), Empty (with CTA), Error (with Retry), and Responsive (`390px` mobile & `1440px` desktop).
- **Security:** Never hardcode secrets; use `.env` (see `.env.example`). Never use `eval()` in frontend code.
- **Release documentation:** Before pushing or tagging any version, update the in-app Brio Guide (`src/components/InfoPage.jsx`) with the release's feature history, platform availability, and user-facing behavior. Keep the guide's release history synchronized with `CHANGELOG.md` and the release notes.
