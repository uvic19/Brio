import { resolveTrackStream } from './nativeBridge';
import { YouTubeWebPlayer } from './ytWebPlayer';

const PAUSE_FADE_SEC = 0.2;
const SEEK_FADE_SEC = 0.015;
const CURVE_SAMPLES = 64;

export function computeCrossfadeGains(progress, curve = 'silk') {
  const x = Math.max(0, Math.min(1, progress));
  const smooth = (t) => t * t * (3 - 2 * t);
  if (curve === 'even') {
    return { full: x, bass: x };
  }
  if (curve === 'beatswap') {
    const bass = smooth(Math.max(0, Math.min(1, (x - 0.3) / 0.4)));
    return { full: x, bass };
  }
  const g = smooth(x);
  return { full: g, bass: g };
}

function buildCurveArray(curve, ascending) {
  const arr = new Float32Array(CURVE_SAMPLES);
  for (let i = 0; i < CURVE_SAMPLES; i += 1) {
    const t = i / (CURVE_SAMPLES - 1);
    const x = ascending ? t : 1 - t;
    arr[i] = computeCrossfadeGains(x, curve).full;
  }
  return arr;
}

/**
 * Dual-deck HTML5 + hardware-scheduled Web Audio engine for Electron.
 * Uses AudioParam ramps (setValueCurveAtTime / linearRampToValueAtTime) so
 * crossfades run sample-accurately on the audio thread with zero rAF jitter.
 */
export class NativeAudioPlayer {
  constructor({
    elementId = 'brio-yt-player',
    onEnded,
    onError,
    onStateChange,
  }) {
    this.elementId = elementId;
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.volume = 80;
    this.activeDeckIdx = 0;
    this.loadToken = 0;
    this.currentVideoId = '';
    this.playingVideoId = '';
    this.shouldBePlaying = false;
    this.usingFallback = false;
    this.fallbackPlayer = null;
    this.crossfade = { enabled: true, durationSec: 4, curve: 'silk' };
    this.cleanupTimer = null;
    this.prefetchCache = new Map();
    this.preloadedStandby = { videoId: '', url: '' };
    this.audioCtx = null;
    this.deckNodes = [null, null];
    this.decks = [this.createDeck(0), this.createDeck(1)];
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
      const errCode = audio.error?.code || 'unknown';
      const errMsg = audio.error?.message || 'media error';
      this.activateFallback(this.currentVideoId, audio.currentTime || 0, `audio element error (${errCode}: ${errMsg})`);
    });
    return audio;
  }

  get activeDeck() {
    return this.decks[this.activeDeckIdx];
  }

  setCrossfadeConfig(config = {}) {
    this.crossfade = {
      enabled: config.enabled ?? this.crossfade.enabled,
      durationSec: Math.max(1, Math.min(12, Number(config.durationSec) || this.crossfade.durationSec)),
      curve: config.curve || this.crossfade.curve,
    };
  }

  ensureAudioGraph() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    for (let i = 0; i < 2; i += 1) {
      if (this.deckNodes[i]) continue;
      const src = this.audioCtx.createMediaElementSource(this.decks[i]);
      const bassShelf = this.audioCtx.createBiquadFilter();
      bassShelf.type = 'lowshelf';
      bassShelf.frequency.value = 180;
      bassShelf.gain.value = 0;

      const fadeGain = this.audioCtx.createGain();
      fadeGain.gain.value = 1;

      const masterGain = this.audioCtx.createGain();
      masterGain.gain.value = this.volume / 100;

      src.connect(bassShelf);
      bassShelf.connect(fadeGain);
      fadeGain.connect(masterGain);
      masterGain.connect(this.audioCtx.destination);
      this.deckNodes[i] = { bassShelf, fadeGain, masterGain };
    }
    return this.audioCtx;
  }

  setDeckGainImmediate(idx, fadeValue = 1, bassDb = 0) {
    const node = this.deckNodes[idx];
    const vol = this.volume / 100;
    if (node && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      node.fadeGain.gain.cancelScheduledValues(now);
      node.fadeGain.gain.setValueAtTime(fadeValue, now);
      node.bassShelf.gain.cancelScheduledValues(now);
      node.bassShelf.gain.setValueAtTime(bassDb, now);
      node.masterGain.gain.setValueAtTime(vol, now);
      this.decks[idx].volume = 1;
    } else {
      this.decks[idx].volume = Math.max(0, Math.min(1, vol * fadeValue));
    }
  }

  scheduleCrossfade(outgoingIdx, incomingIdx, durationSec) {
    if (this.cleanupTimer) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    const outgoing = this.decks[outgoingIdx];
    const curve = this.crossfade.curve;
    const ctx = this.ensureAudioGraph();
    const outNode = this.deckNodes[outgoingIdx];
    const inNode = this.deckNodes[incomingIdx];

    if (ctx && outNode && inNode) {
      const now = ctx.currentTime;
      const startAt = now + 0.015;
      const dur = Math.max(0.15, durationSec);

      try {
        outNode.fadeGain.gain.cancelScheduledValues(now);
        outNode.fadeGain.gain.setValueAtTime(outNode.fadeGain.gain.value || 1, now);

        inNode.fadeGain.gain.cancelScheduledValues(now);
        inNode.fadeGain.gain.setValueAtTime(0.0001, now);

        if (curve === 'even') {
          outNode.fadeGain.gain.linearRampToValueAtTime(0.0001, startAt + dur);
          inNode.fadeGain.gain.linearRampToValueAtTime(1, startAt + dur);
        } else {
          outNode.fadeGain.gain.setValueCurveAtTime(buildCurveArray(curve, false), startAt, dur);
          inNode.fadeGain.gain.setValueCurveAtTime(buildCurveArray(curve, true), startAt, dur);
        }

        if (curve === 'beatswap') {
          outNode.bassShelf.gain.cancelScheduledValues(now);
          outNode.bassShelf.gain.setValueAtTime(0, now);
          outNode.bassShelf.gain.setValueAtTime(0, startAt + dur * 0.3);
          outNode.bassShelf.gain.linearRampToValueAtTime(-24, startAt + dur * 0.7);

          inNode.bassShelf.gain.cancelScheduledValues(now);
          inNode.bassShelf.gain.setValueAtTime(-24, now);
          inNode.bassShelf.gain.setValueAtTime(-24, startAt + dur * 0.3);
          inNode.bassShelf.gain.linearRampToValueAtTime(0, startAt + dur * 0.7);
        } else {
          outNode.bassShelf.gain.cancelScheduledValues(now);
          outNode.bassShelf.gain.setValueAtTime(0, now);
          inNode.bassShelf.gain.cancelScheduledValues(now);
          inNode.bassShelf.gain.setValueAtTime(0, now);
        }
      } catch (err) {
        console.warn('Web Audio curve scheduling fallback:', err?.message);
        outNode.fadeGain.gain.cancelScheduledValues(now);
        outNode.fadeGain.gain.setValueAtTime(1, now);
        outNode.fadeGain.gain.linearRampToValueAtTime(0.0001, startAt + dur);
        inNode.fadeGain.gain.cancelScheduledValues(now);
        inNode.fadeGain.gain.setValueAtTime(0.0001, now);
        inNode.fadeGain.gain.linearRampToValueAtTime(1, startAt + dur);
      }
    }

    this.cleanupTimer = setTimeout(() => {
      this.cleanupTimer = null;
      if (this.activeDeckIdx !== outgoingIdx) {
        outgoing.pause();
        outgoing.removeAttribute('src');
        this.setDeckGainImmediate(outgoingIdx, 1, 0);
      }
    }, durationSec * 1000 + 120);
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

  activateFallback(videoId, startSeconds = 0, reason = 'unknown') {
    if (!videoId || videoId.startsWith('ytm-')) return;
    console.warn(`[Brio Audio] Falling back to YouTube IFrame for ${videoId}: ${reason}`);
    this.fallbackReason = reason;
    if (this.cleanupTimer) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
    this.usingFallback = true;
    this.playingVideoId = videoId;
    const fb = this.ensureFallbackPlayer();
    fb.setVolume(this.volume);
    if (this.shouldBePlaying) {
      fb.loadAndPlay(videoId, startSeconds);
    } else {
      fb.cue(videoId, startSeconds);
    }
  }

  async resolveUrl(videoId) {
    const cached = this.prefetchCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }
    const result = await resolveTrackStream(videoId);
    if (!result?.url) throw new Error('Stream URL unavailable');
    this.prefetchCache.set(videoId, { url: result.url, expiresAt: Date.now() + 4 * 3600 * 1000 });
    return result.url;
  }

  async prefetch(videoId) {
    if (!videoId || videoId.startsWith('ytm-') || this.preloadedStandby.videoId === videoId) return;
    try {
      const url = await this.resolveUrl(videoId);
      const standbyIdx = 1 - this.activeDeckIdx;
      const standby = this.decks[standbyIdx];
      if (standby.paused && !this.cleanupTimer) {
        standby.src = url;
        standby.load();
        this.preloadedStandby = { videoId, url };
      }
    } catch {
      // Prefetch is best-effort
    }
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
      this.activateFallback(videoId, startSeconds, `resolveUrl: ${err?.message || 'failed'}`);
      return;
    }
    if (token !== this.loadToken) return;

    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.pause();
    }
    this.usingFallback = false;
    this.ensureAudioGraph();

    const outgoingIdx = this.activeDeckIdx;
    const outgoing = this.decks[outgoingIdx];
    const shouldCrossfade =
      this.crossfade.enabled &&
      !outgoing.paused &&
      Boolean(outgoing.getAttribute('src')) &&
      startSeconds === 0;

    const incomingIdx = shouldCrossfade ? 1 - outgoingIdx : outgoingIdx;
    const incoming = this.decks[incomingIdx];

    if (!shouldCrossfade) {
      if (this.cleanupTimer) {
        clearTimeout(this.cleanupTimer);
        this.cleanupTimer = null;
      }
      this.decks.forEach((d, i) => {
        if (i !== incomingIdx) {
          d.pause();
          d.removeAttribute('src');
        }
      });
    }

    this.activeDeckIdx = incomingIdx;
    const alreadyPreloaded = this.preloadedStandby.videoId === videoId && incoming.getAttribute('src') === url;
    if (!alreadyPreloaded) {
      incoming.src = url;
      incoming.load();
    }
    this.preloadedStandby = { videoId: '', url: '' };
    if (startSeconds > 0) incoming.currentTime = Math.max(0, startSeconds);

    this.setDeckGainImmediate(
      incomingIdx,
      shouldCrossfade ? 0.0001 : 1,
      shouldCrossfade && this.crossfade.curve === 'beatswap' ? -24 : 0,
    );

    try {
      await incoming.play();
    } catch (err) {
      if (token !== this.loadToken || err?.name === 'AbortError') return;
      console.warn('Electron <audio> playback failed, falling back to YouTube player:', err?.message);
      this.activateFallback(videoId, startSeconds, `play(): ${err?.message || 'rejected'}`);
      return;
    }

    if (token !== this.loadToken) {
      incoming.pause();
      return;
    }

    this.fallbackReason = '';
    this.playingVideoId = videoId;
    if (shouldCrossfade) {
      this.scheduleCrossfade(outgoingIdx, incomingIdx, this.crossfade.durationSec);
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
      this.ensureAudioGraph();
      const deck = this.activeDeck;
      deck.autoplay = false;
      deck.src = url;
      deck.load();
      deck.currentTime = Math.max(0, startSeconds || 0);
      this.setDeckGainImmediate(this.activeDeckIdx, 1, 0);
      deck.pause();
      this.playingVideoId = videoId;
    } catch {
      if (token !== this.loadToken) return;
      this.usingFallback = true;
      this.playingVideoId = videoId;
      this.ensureFallbackPlayer().cue(videoId, startSeconds);
    }
  }

  play() {
    this.shouldBePlaying = true;
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.play();
      return;
    }
    const ctx = this.ensureAudioGraph();
    const idx = this.activeDeckIdx;
    const node = this.deckNodes[idx];
    if (ctx && node) {
      const now = ctx.currentTime;
      node.fadeGain.gain.cancelScheduledValues(now);
      node.fadeGain.gain.setValueAtTime(0.0001, now);
      node.fadeGain.gain.linearRampToValueAtTime(1, now + PAUSE_FADE_SEC);
    }
    this.activeDeck.play().catch((err) => {
      console.warn('Audio resume failed, falling back:', err?.message);
      this.activateFallback(this.currentVideoId, this.activeDeck.currentTime || 0);
    });
  }

  pause() {
    this.shouldBePlaying = false;
    this.loadToken += 1;
    if (this.cleanupTimer) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.pause();
      return;
    }
    const idx = this.activeDeckIdx;
    const deck = this.activeDeck;
    if (deck.paused) {
      this.decks.forEach((d) => d.pause());
      return;
    }
    const ctx = this.audioCtx;
    const node = this.deckNodes[idx];
    if (ctx && node) {
      const now = ctx.currentTime;
      node.fadeGain.gain.cancelScheduledValues(now);
      node.fadeGain.gain.setValueAtTime(node.fadeGain.gain.value || 1, now);
      node.fadeGain.gain.linearRampToValueAtTime(0.0001, now + PAUSE_FADE_SEC);
      setTimeout(() => {
        if (!this.shouldBePlaying) {
          this.decks.forEach((d) => d.pause());
          this.setDeckGainImmediate(idx, 1, 0);
        }
      }, PAUSE_FADE_SEC * 1000 + 20);
    } else {
      this.decks.forEach((d) => d.pause());
    }
  }

  seekTo(seconds) {
    if (!Number.isFinite(seconds)) return;
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.seekTo(seconds);
      return;
    }
    const idx = this.activeDeckIdx;
    const ctx = this.audioCtx;
    const node = this.deckNodes[idx];
    if (ctx && node) {
      const now = ctx.currentTime;
      node.fadeGain.gain.cancelScheduledValues(now);
      node.fadeGain.gain.setValueAtTime(0.2, now);
      this.activeDeck.currentTime = Math.max(0, seconds);
      node.fadeGain.gain.linearRampToValueAtTime(1, now + SEEK_FADE_SEC);
    } else {
      this.activeDeck.currentTime = Math.max(0, seconds);
    }
  }

  setVolume(volume) {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.volume = clamped;
    const node = this.deckNodes[this.activeDeckIdx];
    if (node && this.audioCtx) {
      node.masterGain.gain.setValueAtTime(clamped / 100, this.audioCtx.currentTime);
    } else {
      this.activeDeck.volume = clamped / 100;
    }
    this.fallbackPlayer?.setVolume(clamped);
  }

  getCurrentTime() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getCurrentTime();
    }
    return this.activeDeck.currentTime || 0;
  }

  getPlayingVideoId() {
    return this.playingVideoId;
  }

  getDuration() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getDuration?.() || 0;
    }
    const dur = this.activeDeck.duration;
    return Number.isFinite(dur) && dur > 0 ? dur : 0;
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
    if (this.cleanupTimer) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
    this.audioCtx?.close?.().catch(() => {});
    this.audioCtx = null;
    this.fallbackPlayer?.destroy();
    this.fallbackPlayer = null;
  }
}
