import { resolveTrackStream } from './nativeBridge';

const CROSSFADE_MS = 3000;

/**
 * Dual-deck HTML5 <audio> engine for Electron with 3-second equal-power crossfade.
 * Matches YouTubeWebPlayer's interface so App.jsx can swap engines seamlessly.
 */
export class NativeAudioPlayer {
  constructor({ onEnded, onError, onStateChange, crossfadeEnabled = true }) {
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.crossfadeEnabled = crossfadeEnabled;
    this.volume = 80;
    this.activeDeckIdx = 0;
    this.fadeRafId = 0;
    this.decks = [this.createDeck(0), this.createDeck(1)];
  }

  createDeck(idx) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('ended', () => {
      if (this.activeDeckIdx === idx) this.onEnded?.();
    });
    audio.addEventListener('play', () => {
      if (this.activeDeckIdx === idx) this.onStateChange?.(1);
    });
    audio.addEventListener('pause', () => {
      if (this.activeDeckIdx === idx) this.onStateChange?.(2);
    });
    audio.addEventListener('error', () => {
      if (this.activeDeckIdx === idx) this.onError?.(audio.error?.code || 150);
    });
    return audio;
  }

  get activeDeck() {
    return this.decks[this.activeDeckIdx];
  }

  setCrossfade(enabled) {
    this.crossfadeEnabled = Boolean(enabled);
  }

  cancelFade() {
    if (this.fadeRafId) {
      cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = 0;
    }
  }

  async resolveUrl(videoId) {
    const result = await resolveTrackStream(videoId);
    if (!result?.url) throw new Error('Stream URL unavailable');
    return result.url;
  }

  async loadAndPlay(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    this.cancelFade();

    let url;
    try {
      url = await this.resolveUrl(videoId);
    } catch (err) {
      console.error('Electron stream resolve failed:', err);
      this.onError?.(150);
      return;
    }

    const outgoing = this.activeDeck;
    const shouldCrossfade = this.crossfadeEnabled && !outgoing.paused && outgoing.currentTime > 0;
    const nextIdx = shouldCrossfade ? (this.activeDeckIdx === 0 ? 1 : 0) : this.activeDeckIdx;
    const incoming = this.decks[nextIdx];

    this.activeDeckIdx = nextIdx;
    incoming.src = url;
    incoming.currentTime = Math.max(0, startSeconds || 0);
    const targetVol = this.volume / 100;
    incoming.volume = shouldCrossfade ? 0 : targetVol;

    try {
      await incoming.play();
    } catch (err) {
      console.error('Electron audio play failed:', err);
      this.onError?.(150);
      return;
    }

    if (shouldCrossfade && outgoing !== incoming) {
      const startTime = performance.now();
      const outStartVol = outgoing.volume;
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / CROSSFADE_MS);
        incoming.volume = Math.min(1, targetVol * t);
        outgoing.volume = Math.max(0, outStartVol * (1 - t));
        if (t < 1) {
          this.fadeRafId = requestAnimationFrame(step);
        } else {
          outgoing.pause();
          outgoing.removeAttribute('src');
          this.fadeRafId = 0;
        }
      };
      this.fadeRafId = requestAnimationFrame(step);
    }
  }

  async cue(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    try {
      const url = await this.resolveUrl(videoId);
      const deck = this.activeDeck;
      deck.src = url;
      deck.currentTime = Math.max(0, startSeconds || 0);
      deck.volume = this.volume / 100;
    } catch (err) {
      console.error('Electron cue failed:', err);
    }
  }

  play() {
    this.activeDeck.volume = this.volume / 100;
    this.activeDeck.play().catch((err) => console.error('Audio resume failed:', err));
  }

  pause() {
    this.cancelFade();
    this.decks.forEach((d) => d.pause());
  }

  seekTo(seconds) {
    if (Number.isFinite(seconds)) {
      this.activeDeck.currentTime = Math.max(0, seconds);
    }
  }

  setVolume(volume) {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.volume = clamped;
    this.activeDeck.volume = clamped / 100;
  }

  getCurrentTime() {
    return this.activeDeck.currentTime || 0;
  }

  getPlayerState() {
    const deck = this.activeDeck;
    if (deck.ended) return 0;
    return deck.paused ? 2 : 1;
  }

  destroy() {
    this.cancelFade();
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
  }
}
