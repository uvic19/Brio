import { useState } from 'react';
import { CheckCircle2, LogIn } from 'lucide-react';
import { completeBrowserOAuthPopup } from '../services/firebase';
import { ErrorBanner } from './StatusViews';

/**
 * Shown in the user's system browser when Electron triggers Google Sign-In.
 * Completes OAuth using existing browser Google sessions and posts tokens back to localhost.
 */
export function BrowserOAuthBridge({ port }) {
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleBrowserSignIn = async () => {
    setStatus('pending');
    setErrorMsg('');
    try {
      const tokens = await completeBrowserOAuthPopup(true);
      const res = await fetch(`http://127.0.0.1:${port}/auth/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tokens),
      });
      if (!res.ok) throw new Error('Could not send sign-in session back to Brio.');
      setStatus('done');
      window.setTimeout(() => {
        window.close();
        window.location.replace('about:blank');
      }, 250);
    } catch (err) {
      console.error('Browser OAuth bridge error:', err);
      setErrorMsg(err?.message || 'Sign-in failed. Please try again.');
      setStatus('error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl p-8 liquid-glass text-center space-y-5">
        <img src="/brio-icon-dark.png" alt="Brio" className="w-14 h-14 rounded-2xl mx-auto border border-white/15" />
        <h1 className="font-display text-2xl font-bold">Connect Google to Brio Desktop</h1>
        <p className="text-sm text-[var(--text-dim)]">
          Sign in with your browser Google account and you will be returned to Brio automatically.
        </p>

        {errorMsg && <ErrorBanner message={errorMsg} onRetry={handleBrowserSignIn} />}

        {status === 'done' ? (
          <div className="inline-flex items-center gap-2 text-sm font-medium text-[var(--accent)]">
            <CheckCircle2 className="w-4 h-4" />
            Signed in! You can close this tab and return to Brio.
          </div>
        ) : (
          <button
            type="button"
            disabled={status === 'pending'}
            onClick={handleBrowserSignIn}
            className="skin-pill w-full h-11 bg-[var(--accent)] text-[#070709] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            {status === 'pending' ? 'Waiting for Google...' : 'Continue with Google'}
          </button>
        )}
      </div>
    </div>
  );
}
