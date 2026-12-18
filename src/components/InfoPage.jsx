import { ArrowLeft, Check, Download, Headphones, Monitor, Smartphone, X } from 'lucide-react';

const featureGroups = [
  {
    title: 'Library and discovery',
    items: [
      ['YouTube Music import', 'Import a YouTube Music playlist into your Brio library and keep track identity, artwork, artist, album, and duration.'],
      ['Global search', 'Search your library and public YouTube Music results, then play or add a result.'],
      ['Smart Rotation', 'Ranks eligible tracks using play history, recency, decay, cooldowns, Spotlight, Snooze, and Gym state.'],
      ['Pills', 'Fresh, Gym, and 60+ Days Unheard are quick filters for focused listening.'],
      ['Up Next and Previous', 'Queue upcoming tracks and move through a bounded previous-track history.'],
      ['Sync & Clean', 'Synchronize library data, resolve duplicates, and identify dead links.'],
    ],
  },
  {
    title: 'Playback',
    items: [
      ['Turntable player', 'Spinning CD artwork, poster tint, outer progress ring, and rotational drag-to-seek.'],
      ['Classic player', 'A compact artwork player with a conventional timeline and controls.'],
      ['Playback controls', 'Play/pause, previous, next, seek, volume, Gym, Spotlight, Snooze, and the persistent mini-player.'],
      ['Background playback', 'Electron and Android support native/background playback and platform media controls.'],
      ['Audio / Video Mode', 'Web and Electron can switch from the audio track to a matched official music video and return to audio at the synchronized position.'],
    ],
  },
  {
    title: 'Lyrics',
    items: [
      ['Live Lyrics', 'Open the full-screen lyrics page from the player. Synced lines follow playback, timed lines can seek, and scrolling lets you browse without interrupting playback.'],
      ['Font size', 'The Aa control expands on hover or focus to adjust lyric size.'],
      ['Availability states', 'Lyrics show loading, retry, empty, and error states. LRCLIB is the current provider.'],
    ],
  },
  {
    title: 'Themes and account',
    items: [
      ['Dark visual system', 'Brio uses the Obsidian Precision dark interface with glass surfaces and neon-pastel accents.'],
      ['Accent themes', 'Choose Coral, Mint, Lilac, or a custom accent color.'],
      ['Player view', 'Choose Turntable or Classic as the default player view.'],
      ['Google account sync', 'Sign in to synchronize your library, playback state, Smart Rotation data, and preferences through Firebase.'],
    ],
  },
];

const platformRows = [
  ['Web', true, true, 'Browser playback, library, lyrics, themes, search, and Video Mode.'],
  ['Electron / Windows', true, true, 'Everything in Web plus native desktop playback, tray controls, and automatic app updates.'],
  ['Android', true, false, 'Native Media3 background audio, lock-screen controls, library, lyrics, themes, and Android live updates.'],
];

const releaseHistory = [
  ['v1.0.0', 'Core daily driver', 'Library, Firebase sign-in/sync, Smart Rotation, Pills, Gym tagging, Turntable and Classic players, Web/Electron/Android shells, native Android background audio, and the public website foundation.'],
  ['v1.0.1', 'Cross-platform stability', 'NewPipe Android stream extraction, Media3 background playback, lock-screen controls, Electron OAuth, native playback progress, queue prefetch, and playback lifecycle fixes.'],
  ['v1.0.2', 'Android playback stabilization', 'Queue identity and history fixes, foreground-service startup correction, native playback race protection, hidden unsupported YouTube-session controls, phone layout refinements, and release-CI corrections.'],
  ['v1.1.0', 'Current release', 'Live Lyrics, Web/Electron Audio and Video Mode, trusted official-video matching, themes and custom accents, Electron updater, Android live-update plumbing, the Brio Guide, and related tests.'],
  ['v1.1.1', 'Playback polish', 'Touch-friendly lyrics font controls, larger phone Turntable controls, and Smart Rotation queue ordering aligned with the rotation heap on Android.'],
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
    <section className="mx-auto w-full max-w-5xl space-y-8 pb-10">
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
        <span className="w-16" aria-hidden="true" />
      </div>

      <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-5 sm:p-7 shadow-lg backdrop-blur-xl">
        <p className="text-sm leading-6 text-[var(--text-dim)]">
          Brio is a dark, personal music player built around your YouTube Music library. Import once, then let Smart Rotation decide what deserves attention while you keep control of the queue, playback, lyrics, and player style.
        </p>
        <p className="mt-3 font-mono-num text-xs text-[var(--text-faint)]">Installed build: v{appVersion || '1.0.2'}</p>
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
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.08] p-4"><Monitor className="h-4 w-4 text-[var(--accent)]" /><p className="mt-2 text-xs text-[var(--text-dim)]">Web is the accessible browser player.</p></div>
          <div className="rounded-xl border border-white/[0.08] p-4"><Headphones className="h-4 w-4 text-[var(--accent)]" /><p className="mt-2 text-xs text-[var(--text-dim)]">Electron is the desktop daily-driver shell.</p></div>
          <div className="rounded-xl border border-white/[0.08] p-4"><Smartphone className="h-4 w-4 text-[var(--accent)]" /><p className="mt-2 text-xs text-[var(--text-dim)]">Android is the native background-audio shell.</p></div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-tight">Updates</h2>
        <div className="space-y-2 text-xs leading-5 text-[var(--text-dim)]">
          <p><Download className="mr-2 inline h-4 w-4 text-[var(--accent)]" />Electron downloads Windows updates automatically and applies them after restart.</p>
          <p><Smartphone className="mr-2 inline h-4 w-4 text-[var(--accent)]" />Android can receive compatible web-bundle updates without an APK reinstall. Native Android changes require a new APK.</p>
          <p>Use Settings → App Updates to check an installed native build.</p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-tight">Release history</h2>
        <div className="divide-y divide-white/[0.07]">
          {releaseHistory.map(([version, title, description]) => (
            <div key={version} className="grid gap-1 py-3 sm:grid-cols-[7rem_12rem_minmax(0,1fr)] sm:gap-4">
              <p className="font-mono-num text-xs text-[var(--accent)]">{version}</p>
              <p className="text-sm font-medium">{title}</p>
              <p className="text-xs leading-5 text-[var(--text-dim)]">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="text-center text-[11px] text-[var(--text-faint)]">Brio keeps the player minimal: every active control has a current use.</p>
    </section>
  );
}
