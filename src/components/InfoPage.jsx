import { ArrowLeft, Check, Download, Headphones, Laptop, Monitor, ShieldAlert, Smartphone, Wrench, X } from 'lucide-react';

const featureGroups = [
  {
    title: 'Library and discovery',
    items: [
      ['YouTube Music Connect & Sync', 'Connect your YouTube Music account once in Settings to browse your personal playlists, or paste any public/unlisted playlist in Sync & Clean.'],
      ['Home, Explore & Dedicated Search', 'Browse Replay Deck, Smart Picks, New Releases, Country Charts, Top Artists, Vibes & Moments, Sounds & Genres, plus Artist & Album pages.'],
      ['Smart Rotation', 'Ranks eligible tracks using play history, recency, decay, cooldowns, Spotlight (14d), and Custom Libraries.'],
      ['Pills & Command Palette', 'Fresh, Custom Libraries, independent Pinned Playlist Pills, and 60+ Days Unheard filter your queue; press Ctrl+K / Cmd+K anywhere to jump to songs, artists, or actions.'],
      ['Collapsible Sidebars & Up Next', 'Collapse the left navigation or open the right Up Next drawer with drag-to-reorder and Toast Undo (Ctrl+Z).'],
      ['Sync & Clean', 'Synchronize library data, resolve duplicates, and identify dead links.'],
    ],
  },
  {
    title: 'Playback, Crossfade & Video',
    items: [
      ['Turntable & Classic Players', 'Spinning CD artwork with outer progress ring and drag-to-seek, or compact Classic timeline mode.'],
      ['Smooth Crossfade & SponsorBlock', 'Dual-deck hardware-scheduled crossfade (Even Fade, Silk Curve, Beat Swap) is exclusive to Electron Desktop; Android & Web use standard transitions. SponsorBlock Non-Music Skip is optional across platforms.'],
      ['Background playback', 'Electron and Android support native/background playback and platform media controls.'],
      ['Audio-Master Video Mode', 'Web and Electron can switch to a matched official music video synced to the audio stream, with a Switch Video button to cycle candidates.'],
      ['Brio Wrapped', 'Inspect Top Tracks, Top Artists, Neglected Gems, and export JSON/CSV library backups.'],
    ],
  },
  {
    title: 'Lyrics & Translation',
    items: [
      ['Multi-Source Live Lyrics', 'Waterfall across Unison, BetterLyrics, BiniLyrics, LRCLIB, KuGou, QQ Music, and YouTube Music with Syllable, Word, Line, and Plain modes.'],
      ['Line-by-Line Translation & Snap to Live', 'Enable Translation in Settings to see translated lines beneath each lyric, scroll freely without losing playback, and tap Snap to Live or adjust ±250ms timing offset.'],
      ['Font size & states', 'The Aa control adjusts lyric size; loading, retry, empty, and error states are handled cleanly.'],
    ],
  },
  {
    title: 'Themes and account',
    items: [
      ['Dark visual system', 'Brio uses the Obsidian Precision dark interface with glass surfaces and neon-pastel accents.'],
      ['App Themes & Accents', 'Keep Brio Default (Obsidian Precision) or switch to Spotify, Apple Music, or YouTube Music dark skins in Settings — plus Coral, Mint, Lilac, or custom accent colors.'],
      ['Google account sync', 'Sign in to synchronize your library, playback state, Smart Rotation data, and preferences through Firebase.'],
    ],
  },
];

const platformRows = [
  ['Web / Mac & iOS PWA', true, true, 'Browser playback, library, Explore, Search, lyrics, themes, Video Mode, and Safari/Chrome PWA install.'],
  ['Electron / Windows', true, true, 'Everything in Web plus native desktop playback, tray controls, and automatic app updates.'],
  ['Android', true, false, 'Native Media3 background audio, lock-screen controls, home-screen widget, library, lyrics, and live updates.'],
];

const releaseHistory = [
  ['v2.2.2', 'Current release', 'Made Save as Pill an independent pinned playlist Pill in your Library without merging its songs into your main Fresh/Unheard Library.'],
  ['v2.2.1', 'OTA & artwork fix', 'Fixed Android OTA Live-Update SHA-256 checksum format (64-char hex) to match @capawesome/capacitor-live-update verification, and fixed Search/Header playlist & artist artwork loading.'],
  ['v2.2.0', 'UX & Search polish', 'Apple Music default skin across app & landing page, persistent Prev/Next playback history, Media Session earbud controls, 180ms rapid-skip coalescing, dead-centered Turntable controls with slide transitions, Home/Android update banner, IN default charts, crisp artist & playlist search cards, Show All Songs on Artist pages, Merge/Save as Pill import toggles, and full Clear Smart Rotation reset.'],
  ['v2.1.0', 'Themes & Minimal UI', 'App Theme Skins (Brio Default, Spotify, Apple Music, YouTube Music), 8pt grid & 4-tier type scale, open-canvas shelves, single-row mobile header & mood strip, smooth page/popover transitions, Android ExoPlayer 1004 stability fix, Lyrics auto-scroll fix, and Electron-only Crossfade Settings clarity.'],
  ['v2.0.0', 'Desktop & Discovery overhaul', 'Collapsible sidebars, Ctrl+K Command Palette, one-time YouTube Music Connect, full Explore/Charts/Artist/Album pages, dual-deck Electron Crossfade with visionOS streaming, SponsorBlock, Audio-Master Video Mode switcher, multi-source Live Lyrics with line-by-line Translation, and per-device Settings.'],
  ['v1.2.3', 'Stream & UI truth', 'Clean unauthenticated NewPipeExtractor stream extraction with Innertube fallback, truthful Android turntable spin state, and working Settings update status + Download APK link.'],
  ['v1.2.2', 'Mobile polish', 'Long-press context menu on phones, dynamic Custom Library icons (no forced Gym icon), improved LRCLIB synced lyrics search fallback, and Android Media3 background service & ANR stability fixes.'],
  ['v1.2.1', 'Signed Android release', 'Android release keystore signing pipeline for seamless in-place APK upgrades via GitHub Releases, plus repository ignore hygiene.'],
  ['v1.2.0', 'Public launch', 'Home overview, full-width Explore (Trending by Year & Artist, Playlists & Not in Library), dedicated Search page, Custom Libraries, Web/Electron right-click menu, Brio Wrapped + JSON/CSV export, Android widget, and Mac/iOS PWA guide.'],
  ['v1.1.1', 'Playback polish', 'Touch-friendly lyrics font controls, larger phone Turntable controls, and Smart Rotation queue ordering aligned with the rotation heap on Android.'],
  ['v1.1.0', 'Lyrics & Video', 'Live Lyrics, Web/Electron Audio and Video Mode, trusted official-video matching, themes and custom accents, Electron updater, and Android live-update plumbing.'],
  ['v1.0.2', 'Android playback stabilization', 'Queue identity/history fixes, foreground-service startup correction, native playback race protection, and phone layout refinements.'],
  ['v1.0.1', 'Cross-platform stability', 'NewPipe Android stream extraction, Media3 background playback, lock-screen controls, Electron OAuth, native playback progress, and queue prefetch.'],
  ['v1.0.0', 'Core daily driver', 'Library, Firebase sign-in/sync, Smart Rotation, Pills, Gym tagging, Turntable and Classic players, Web/Electron/Android shells, and native Android background audio.'],
];

function FeatureSection({ title, items }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
      <div className="divide-y divide-white/[0.07]">
        {items.map(([name, description]) => (
          <div key={name} className="py-3">
            <p className="text-sm font-medium">{name}</p>
            <p className="mt-1 text-xs leading-5 text-[var(--text-dim)]">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function InfoPage({ onBack, appVersion }) {
  return (
    <section className="mx-auto w-full max-w-5xl space-y-8 pb-12">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white/8 border border-white/14 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="text-center">
          <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[var(--text-faint)]">Brio Guide</p>
          <h1 className="font-display text-2xl font-bold tracking-tight">How Brio works</h1>
        </div>
        <span className="font-mono-num text-xs text-[var(--accent)]">v{appVersion || '2.0.0'}</span>
      </div>

      <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Laptop className="w-5 h-5 text-[var(--accent)] shrink-0" />
          <h2 className="font-display text-base sm:text-lg font-bold tracking-tight">
            Mac &amp; iPhone Users (Install as a Standalone App via PWA)
          </h2>
        </div>
        <p className="text-xs sm:text-sm leading-relaxed text-[var(--text)]">
          Even before native macOS (<code className="font-mono-num">.dmg</code>) and iOS (<code className="font-mono-num">.ipa</code>) builds arrive in <code className="font-mono-num">v1.3.0</code>, Mac and iPhone users can install Brio right now as a clean standalone app:
        </p>
        <ul className="space-y-1.5 text-xs text-[var(--text-dim)] list-disc pl-5">
          <li>
            <strong className="text-[var(--text)]">Mac (Safari 17+):</strong> Open{' '}
            <code className="font-mono-num text-[var(--accent)]">brio.kridleapps.dev/app</code>, click{' '}
            <strong>File → Add to Dock…</strong> in the menu bar, and launch Brio from your Dock like a native Mac app.
          </li>
          <li>
            <strong className="text-[var(--text)]">Mac (Chrome / Edge / Arc):</strong> Click the{' '}
            <strong>Install App</strong> icon on the right side of the address bar.
          </li>
          <li>
            <strong className="text-[var(--text)]">iPhone / iPad (Safari):</strong> Tap the{' '}
            <strong>Share</strong> button at the bottom → <strong>Add to Home Screen</strong>.
          </li>
        </ul>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="skin-tile p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-base font-bold">Quick Start: How to Use Brio</h2>
          </div>
          <ol className="space-y-2 text-xs leading-5 text-[var(--text-dim)] list-decimal pl-4">
            <li><strong className="text-[var(--text)]">Sign in with Google</strong> so your library, play counts, custom collections, and accent theme sync across devices.</li>
            <li>Open <strong className="text-[var(--text)]">Sync &amp; Clean</strong> and paste any public/unlisted YouTube or YouTube Music playlist URL.</li>
            <li>Hit <strong className="text-[var(--text)]">Play Fresh Rotation</strong> on Home, or filter with <strong>Fresh</strong>, <strong>60+ Days</strong>, and your custom library Pills.</li>
            <li>Use <strong className="text-[var(--text)]">Explore</strong> or <strong className="text-[var(--text)]">Search</strong> (with the <em>Not in Library</em> filter) to add new tracks in one tap.</li>
            <li><strong className="text-[var(--text)]">Manage songs anywhere:</strong> Right-click any track (Desktop/Web) or <strong className="text-[var(--text)]">long-press (hold)</strong> on Phone to Play, Queue Next, Copy Link, or add to your Custom Libraries.</li>
          </ol>
        </div>

        <div className="skin-tile p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-base font-bold">When to Connect YouTube Session</h2>
          </div>
          <ul className="space-y-2 text-xs leading-5 text-[var(--text-dim)] list-disc pl-4">
            <li>
              <strong className="text-[var(--text)]">Usually NOT needed:</strong> Public tracks play automatically on Web, Windows Electron, and Android without a separate YouTube login.
            </li>
            <li>
              <strong className="text-[var(--text)]">When to connect (Android only):</strong> Only tap <strong>Connect YouTube Session</strong> in Settings if a track shows <em>Sign in to confirm you&apos;re not a bot</em> or age-restricted errors.
            </li>
            <li>
              <strong className="text-[var(--text)]">Privacy:</strong> Your YouTube session cookies stay strictly local on your device and are never uploaded to Brio servers.
            </li>
          </ul>
        </div>
      </div>

      <div className="skin-tile p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-display text-base font-bold">Troubleshooting</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 text-xs text-[var(--text-dim)]">
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text)]">Song won&apos;t play or skips</p>
            <p>Some YouTube tracks are region-locked or embed-restricted on Web. On Android, open Settings → Connect YouTube Session; on Windows, use the Electron desktop app.</p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text)]">Android background stops</p>
            <p>Allow Notifications for Brio and set Battery usage to <strong>Unrestricted</strong> in Android App Info so Samsung/One UI does not sleep playback.</p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text)]">DSP modes disabled on Web</p>
            <p>Browser security blocks Web Audio effects on cross-origin YouTube iframes. Spatial, 8D, and Concert DSP work in the Windows Electron app.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {featureGroups.map((group) => <FeatureSection key={group.title} {...group} />)}
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-tight">Platform guide</h2>
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08]">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead className="bg-white/[0.05] text-[var(--text-dim)]">
              <tr>
                <th className="px-4 py-3 font-medium">Platform</th>
                <th className="px-4 py-3 font-medium">Audio</th>
                <th className="px-4 py-3 font-medium">Video</th>
                <th className="px-4 py-3 font-medium">What it is for</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {platformRows.map(([platform, audio, video, description]) => (
                <tr key={platform}>
                  <td className="px-4 py-3 font-medium">{platform}</td>
                  <td className="px-4 py-3">{audio ? <Check className="h-4 w-4 text-[var(--accent)]" /> : <X className="h-4 w-4 text-[var(--text-faint)]" />}</td>
                  <td className="px-4 py-3">{video ? <Check className="h-4 w-4 text-[var(--accent)]" /> : <X className="h-4 w-4 text-[var(--text-faint)]" />}</td>
                  <td className="px-4 py-3 text-[var(--text-dim)]">{description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-tight">Release history</h2>
        <div className="divide-y divide-white/[0.07] rounded-2xl border border-white/[0.08] px-4 sm:px-5">
          {releaseHistory.map(([version, title, summary]) => (
            <div key={version} className="flex flex-col gap-1 py-4 sm:flex-row sm:gap-6">
              <span className="font-mono-num text-xs font-semibold text-[var(--accent)] sm:w-20 shrink-0">{version}</span>
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--text-dim)]">{summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Headphones className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold">Downloads &amp; source</p>
            <p className="text-xs text-[var(--text-dim)]">Windows installer, Android APK, and Mac/iOS PWA live at brio.kridleapps.dev.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-[var(--text-dim)]">
          <span className="skin-pill inline-flex items-center gap-1.5 border border-white/10 px-3 py-1.5"><Monitor className="h-3.5 w-3.5" /> Windows</span>
          <span className="skin-pill inline-flex items-center gap-1.5 border border-white/10 px-3 py-1.5"><Smartphone className="h-3.5 w-3.5" /> Android</span>
          <span className="skin-pill inline-flex items-center gap-1.5 border border-white/10 px-3 py-1.5"><Download className="h-3.5 w-3.5" /> Web / Mac PWA</span>
        </div>
      </section>
    </section>
  );
}
