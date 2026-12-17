import { ArrowLeft, Disc3, LogIn } from 'lucide-react';
import { ErrorBanner } from './StatusViews';

export function AuthGate({ isCheckingAuth, authError, onSignIn, onClearError }) {
  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)] flex flex-col items-center justify-center p-6 relative">
      <div className="ambient-field" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6 text-center">
        <div className="w-16 h-16 rounded-2xl mx-auto overflow-hidden border border-white/15 bg-white/5 grid place-items-center">
          <img src="/brio-icon-dark.png" alt="Brio" width={64} height={64} className="w-full h-full object-cover" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold tracking-tight">Sign in to Brio</h1>
          <p className="text-sm text-[var(--text-dim)]">
            Connect your Google account to sync your imported playlists, Smart Rotation counts, and settings across devices.
          </p>
        </div>

        {authError && <ErrorBanner message={authError} onRetry={onClearError} />}

        <button
          type="button"
          disabled={isCheckingAuth}
          onClick={onSignIn}
          className="skin-pill w-full h-12 bg-[var(--accent)] text-[#070709] font-semibold text-sm inline-flex items-center justify-center gap-2.5 cursor-pointer hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {isCheckingAuth ? (
            <>
              <Disc3 className="w-4 h-4 animate-spin" />
              Checking session...
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              Continue with Google
            </>
          )}
        </button>

        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-dim)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to brio.kridleapps.dev
        </a>
      </div>
    </div>
  );
}
