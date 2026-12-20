import { AudioDspController } from './audioDsp';
import { resolveTrackStream } from './nativeBridge';
import { YouTubeWebPlayer } from './ytWebPlayer';

/**
 * HTML5 <audio> engine for Electron with automatic YouTubeWebPlayer iframe
 * fallback when raw streams are unavailable.
 */
export class NativeAudioPlayer {
  constructor({
    elementId = 'brio-yt-player',
    onEnded,
    onError,
    onStateChange,
    onEngineChange,
  }) {
    this.elementId = elementId;
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.onEngineChange = onEngineChange;
    this.volume = 80;
    this.activeDeckIdx = 0;
    this.loadToken = 0;
    this.currentVideoId = '';
    this.shouldBePlaying = false;
    this.usingFallback = false;
    this.fallbackPlayer = null;
    this.dsp = new AudioDspController();
    this.decks = [this.createDeck(0)];
    this.dsp.attach(this.decks[0]);
  }

  setDspMode(mode) {
    this.dsp.attach(this.decks[0]);
    this.dsp.setMode(mode);
  }

  createDeck(idx) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.autoplay = false;
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('ended', () => {
      if (!this.usingFallback && this.activeDeckIdx === idx) this.onEnded?.();
    });
    audio.addEventListener('play', () => {
      if (!this.usingFallback && this.activeDeckIdx === idx) this.onStateChange?.(1);
    });
    audio.addEventListener('pause', () => {
      if (!this.usingFallback && this.activeDeckIdx === idx) this.onStateChange?.(2);
    });
    audio.addEventListener('error', () => {
      if (this.usingFallback || this.activeDeckIdx !== idx || !audio.getAttribute('src')) return;
      this.activateFallback(this.currentVideoId, audio.currentTime || 0);
    });
    return audio;
  }

  get activeDeck() {
    return this.decks[this.activeDeckIdx];
  }

  ensureFallbackPlayer() {
    if (this.fallbackPlayer) return this.fallbackPlayer;
    this.fallbackPlayer = new YouTubeWebPlayer({
      elementId: this.elementId,
      onEnded: () => {
        if (this.usingFallback) this.onEnded?.();
      },
      onStateChange: (state) => {
        if (this.usingFallback) this.onStateChange?.(state);
      },
      onError: (code) => {
        if (this.usingFallback) this.onError?.(code);
      },
    });
    this.fallbackPlayer.setVolume(this.volume);
    return this.fallbackPlayer;
  }

  activateFallback(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    this.decks[0].pause();
    this.decks[0].removeAttribute('src');
    this.usingFallback = true;
    this.onEngineChange?.('iframe');
    const fb = this.ensureFallbackPlayer();
    fb.setVolume(this.volume);
    if (this.shouldBePlaying) {
      fb.loadAndPlay(videoId, startSeconds);
    } else {
      fb.cue(videoId, startSeconds);
    }
  }


  async resolveUrl(videoId) {
    const result = await resolveTrackStream(videoId);
    if (!result?.url) throw new Error('Stream URL unavailable');
    return result.url;
  }

  async loadAndPlay(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    const token = ++this.loadToken;
    this.currentVideoId = videoId;
    this.shouldBePlaying = true;

    let url;
    try {
      url = await this.resolveUrl(videoId);
    } catch (err) {
      if (token !== this.loadToken) return;
      console.warn('Electron raw stream unavailable, falling back to YouTube player:', err?.message);
      this.activateFallback(videoId, startSeconds);
      return;
    }
    if (token !== this.loadToken) return;

    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.pause();
    }
    this.usingFallback = false;
    this.onEngineChange?.('native');

    const incoming = this.activeDeck;
    incoming.pause();
    incoming.src = url;
    incoming.load();
    if (startSeconds > 0) incoming.currentTime = Math.max(0, startSeconds);
    incoming.volume = this.volume / 100;

    try {
      this.dsp.resume();
      await incoming.play();
    } catch (err) {
      if (token !== this.loadToken || err?.name === 'AbortError') return;
      console.warn('Electron <audio> playback failed, falling back to YouTube player:', err?.message);
      this.activateFallback(videoId, startSeconds);
      return;
    }

    if (token !== this.loadToken) {
      incoming.pause();
      return;
    }
  }

  async cue(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    const token = ++this.loadToken;
    this.currentVideoId = videoId;
    this.shouldBePlaying = false;
    try {
      const url = await this.resolveUrl(videoId);
      if (token !== this.loadToken) return;
      this.usingFallback = false;
      const deck = this.activeDeck;
      deck.autoplay = false;
      deck.src = url;
      deck.load();
      deck.currentTime = Math.max(0, startSeconds || 0);
      deck.volume = this.volume / 100;
      deck.pause();
    } catch {
      if (token !== this.loadToken) return;
      this.usingFallback = true;
      this.ensureFallbackPlayer().cue(videoId, startSeconds);
    }
  }

  play() {
    this.shouldBePlaying = true;
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.play();
      return;
    }
    this.activeDeck.volume = this.volume / 100;
    this.activeDeck.play().catch((err) => {
      console.warn('Audio resume failed, falling back:', err?.message);
      this.activateFallback(this.currentVideoId, this.activeDeck.currentTime || 0);
    });
  }

  pause() {
    this.shouldBePlaying = false;
    this.loadToken += 1;
    this.decks.forEach((d) => d.pause());
    this.fallbackPlayer?.pause();
  }

  seekTo(seconds) {
    if (!Number.isFinite(seconds)) return;
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.seekTo(seconds);
      return;
    }
    this.activeDeck.currentTime = Math.max(0, seconds);
  }

  setVolume(volume) {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.volume = clamped;
    this.activeDeck.volume = clamped / 100;
    this.fallbackPlayer?.setVolume(clamped);
  }

  getCurrentTime() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getCurrentTime();
    }
    return this.activeDeck.currentTime || 0;
  }

  getPlayerState() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getPlayerState();
    }
    const deck = this.activeDeck;
    if (deck.ended) return 0;
    return deck.paused ? 2 : 1;
  }

  destroy() {
    this.loadToken += 1;
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
    this.fallbackPlayer?.destroy();
    this.fallbackPlayer = null;
    this.dsp.destroy();
  }
}
