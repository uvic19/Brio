import { resolveTrackStream } from './nativeBridge';
import {
  EQUALIZER_FREQUENCIES_HZ,
  calculateRms,
  getSilenceSkipAction,
  normalizeEqualizerBands,
} from './audioProcessing';
import { YouTubeWebPlayer } from './ytWebPlayer';

const CROSSFADE_MS = 3000;

/**
 * Dual-deck HTML5 <audio> engine for Electron with 3-second equal-power crossfade
 * and automatic YouTubeWebPlayer iframe fallback when raw streams are unavailable.
 */
export class NativeAudioPlayer {
  constructor({
    elementId = 'brio-yt-player',
    onEnded,
    onError,
    onStateChange,
    crossfadeEnabled = true,
    playbackFeatures = {},
    eqBands = Array(10).fill(0),
  }) {
    this.elementId = elementId;
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.crossfadeEnabled = crossfadeEnabled;
    this.playbackFeatures = { ...playbackFeatures };
    this.eqBands = normalizeEqualizerBands(eqBands);
    this.volume = 80;
    this.activeDeckIdx = 0;
    this.fadeTimerId = 0;
    this.fadingOutDeck = null;
    this.loadToken = 0;
    this.currentVideoId = '';
    this.shouldBePlaying = false;
    this.usingFallback = false;
    this.fallbackPlayer = null;
    this.audioContext = null;
    this.audioGraphs = new Map();
    this.silenceTimerId = 0;
    this.silenceSince = 0;
    this.lastIntroSkipAt = 0;
    this.outroHandled = false;
    this.preloadedTrack = null;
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
    this.cancelFade();
    this.clearSilenceMonitor();
    this.preloadedTrack = null;
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
    this.usingFallback = true;
    const fb = this.ensureFallbackPlayer();
    fb.setVolume(this.volume);
    if (this.shouldBePlaying) {
      fb.loadAndPlay(videoId, startSeconds);
    } else {
      fb.cue(videoId, startSeconds);
    }
  }

  setCrossfade(enabled) {
    this.crossfadeEnabled = Boolean(enabled);
  }

  setPlaybackSettings(features, eqBands = this.eqBands) {
    const wasSilenceSkipEnabled = Boolean(this.playbackFeatures.silenceSkip);
    this.playbackFeatures = { ...this.playbackFeatures, ...features };
    this.eqBands = Array.isArray(eqBands) ? normalizeEqualizerBands(eqBands) : this.eqBands;
    this.applyAudioSettings();
    if (wasSilenceSkipEnabled !== Boolean(this.playbackFeatures.silenceSkip)) {
      if (this.playbackFeatures.silenceSkip && !this.activeDeck.paused) {
        this.startSilenceMonitor(this.activeDeck);
      } else {
        this.clearSilenceMonitor();
      }
    }
    if (!this.playbackFeatures.gaplessEnabled && this.preloadedTrack) {
      const preparedDeck = this.decks[this.preloadedTrack.deckIdx];
      preparedDeck.pause();
      preparedDeck.removeAttribute('src');
      this.preloadedTrack = null;
    }
  }

  ensureAudioGraph() {
    const AudioContextConstructor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextConstructor) return;

    try {
      if (!this.audioContext) this.audioContext = new AudioContextConstructor();
    } catch (error) {
      console.error('Unable to create the Electron audio processing context:', error);
      return;
    }

    this.decks.forEach((audio) => {
      if (this.audioGraphs.has(audio)) return;
      let source = null;
      try {
        source = this.audioContext.createMediaElementSource(audio);
        const filters = EQUALIZER_FREQUENCIES_HZ.map((frequency) => {
          const filter = this.audioContext.createBiquadFilter();
          filter.type = 'peaking';
          filter.frequency.value = frequency;
          filter.Q.value = 1;
          return filter;
        });
        const compressor = this.audioContext.createDynamicsCompressor();
        const analyser = this.audioContext.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(filters[0]);
        filters.slice(1).forEach((filter, index) => filters[index].connect(filter));
        filters[filters.length - 1].connect(compressor);
        compressor.connect(analyser);
        analyser.connect(this.audioContext.destination);
        this.audioGraphs.set(audio, {
          filters,
          compressor,
          analyser,
          samples: new Float32Array(analyser.fftSize),
        });
      } catch (error) {
        console.error('Unable to connect an Electron audio deck to its processing graph:', error);
        if (source) {
          source.disconnect();
          source.connect(this.audioContext.destination);
        }
      }
    });

    this.applyAudioSettings();
    this.audioContext.resume().catch((error) => {
      console.error('Unable to resume the Electron audio processing context:', error);
    });
  }

  applyAudioSettings() {
    if (!this.audioContext) return;
    this.audioGraphs.forEach(({ filters, compressor }) => {
      filters.forEach((filter, index) => {
        const gain = this.playbackFeatures.equalizerEnabled ? Number(this.eqBands[index] || 0) : 0;
        filter.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
      });
      const levelingEnabled = Boolean(this.playbackFeatures.volumeLeveling);
      compressor.threshold.setTargetAtTime(levelingEnabled ? -18 : 0, this.audioContext.currentTime, 0.02);
      compressor.knee.setTargetAtTime(levelingEnabled ? 10 : 0, this.audioContext.currentTime, 0.02);
      compressor.ratio.setTargetAtTime(levelingEnabled ? 3 : 1, this.audioContext.currentTime, 0.02);
    });
  }

  async preloadTrack(videoId) {
    if (
      !this.playbackFeatures.gaplessEnabled ||
      !videoId ||
      videoId.startsWith('ytm-') ||
      videoId === this.currentVideoId ||
      this.usingFallback ||
      this.preloadedTrack?.videoId === videoId
    ) {
      return;
    }

    this.ensureAudioGraph();
    const deckIdx = this.activeDeckIdx === 0 ? 1 : 0;
    const deck = this.decks[deckIdx];
    const requestToken = this.loadToken;
    try {
      const url = await this.resolveUrl(videoId);
      if (requestToken !== this.loadToken || this.usingFallback || videoId === this.currentVideoId) return;
      deck.pause();
      deck.src = url;
      deck.load();
      this.preloadedTrack = { videoId, url, deckIdx };
    } catch (error) {
      console.warn('Electron gapless preload failed:', error?.message);
    }
  }

  clearSilenceMonitor() {
    if (this.silenceTimerId) {
      clearInterval(this.silenceTimerId);
      this.silenceTimerId = 0;
    }
    this.silenceSince = 0;
  }

  startSilenceMonitor(audio) {
    this.clearSilenceMonitor();
    this.lastIntroSkipAt = 0;
    this.outroHandled = false;
    if (!this.playbackFeatures.silenceSkip) return;
    const graph = this.audioGraphs.get(audio);
    if (!graph) return;

    this.silenceTimerId = window.setInterval(() => {
      if (this.usingFallback || audio.paused || audio.ended) return;
      graph.analyser.getFloatTimeDomainData(graph.samples);
      const now = performance.now();
      const rms = calculateRms(graph.samples);
      if (rms >= 0.006) {
        this.silenceSince = 0;
        return;
      }
      if (!this.silenceSince) this.silenceSince = now;
      const action = getSilenceSkipAction({
        enabled: this.playbackFeatures.silenceSkip,
        rms,
        currentTimeSec: audio.currentTime,
        durationSec: audio.duration,
        silenceMs: now - this.silenceSince,
      });
      if (action?.type === 'seek' && now - this.lastIntroSkipAt >= 300) {
        audio.currentTime = action.targetSec;
        this.lastIntroSkipAt = now;
        this.silenceSince = now;
      } else if (action?.type === 'ended' && !this.outroHandled) {
        this.outroHandled = true;
        this.clearSilenceMonitor();
        audio.pause();
        this.onEnded?.();
      }
    }, 100);
  }

  cancelFade() {
    if (this.fadeTimerId) {
      clearInterval(this.fadeTimerId);
      this.fadeTimerId = 0;
    }
    if (this.fadingOutDeck) {
      this.fadingOutDeck.pause();
      this.fadingOutDeck.removeAttribute('src');
      this.fadingOutDeck = null;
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
    const token = ++this.loadToken;
    this.currentVideoId = videoId;
    this.shouldBePlaying = true;
    this.clearSilenceMonitor();
    this.ensureAudioGraph();

    let url;
    const prepared = this.preloadedTrack?.videoId === videoId ? this.preloadedTrack : null;
    if (prepared) {
      url = prepared.url;
    } else {
      try {
        url = await this.resolveUrl(videoId);
      } catch (err) {
        if (token !== this.loadToken) return;
        console.warn('Electron raw stream unavailable, falling back to YouTube player:', err?.message);
        this.activateFallback(videoId, startSeconds);
        return;
      }
    }
    if (token !== this.loadToken) return;

    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.pause();
    }
    this.usingFallback = false;

    const outgoing = this.activeDeck;
    const shouldCrossfade = this.crossfadeEnabled && !outgoing.paused && outgoing.currentTime > 0;
    const nextIdx = prepared?.deckIdx ?? (shouldCrossfade ? (this.activeDeckIdx === 0 ? 1 : 0) : this.activeDeckIdx);
    const incoming = this.decks[nextIdx];

    this.activeDeckIdx = nextIdx;
    if (!prepared) incoming.src = url;
    if (startSeconds > 0) incoming.currentTime = Math.max(0, startSeconds);
    const targetVol = this.volume / 100;
    incoming.volume = shouldCrossfade ? 0 : targetVol;
    this.preloadedTrack = null;

    try {
      await this.audioContext?.resume?.();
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
    this.startSilenceMonitor(incoming);

    if (shouldCrossfade && outgoing !== incoming) {
      this.fadingOutDeck = outgoing;
      const startTime = performance.now();
      const outStartVol = outgoing.volume;
      this.fadeTimerId = setInterval(() => {
        const t = Math.min(1, (performance.now() - startTime) / CROSSFADE_MS);
        incoming.volume = Math.min(1, targetVol * t);
        outgoing.volume = Math.max(0, outStartVol * (1 - t));
        if (t >= 1) {
          this.cancelFade();
        }
      }, 50);
    }
  }

  async cue(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    const token = ++this.loadToken;
    this.currentVideoId = videoId;
    this.shouldBePlaying = false;
    this.clearSilenceMonitor();
    const prepared = this.preloadedTrack?.videoId === videoId ? this.preloadedTrack : null;
    try {
      const url = prepared?.url || await this.resolveUrl(videoId);
      if (token !== this.loadToken) return;
      this.usingFallback = false;
      const deckIdx = prepared?.deckIdx ?? this.activeDeckIdx;
      this.activeDeckIdx = deckIdx;
      const deck = this.decks[deckIdx];
      deck.autoplay = false;
      if (!prepared) deck.src = url;
      deck.currentTime = Math.max(0, startSeconds || 0);
      deck.volume = this.volume / 100;
      deck.pause();
      this.preloadedTrack = null;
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
    this.cancelFade();
    this.decks.forEach((d) => d.pause());
    this.clearSilenceMonitor();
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

  setScrubRate(speed) {
    if (this.usingFallback || !Number.isFinite(speed)) return false;
    const rate = Math.max(0.5, Math.min(2, speed));
    try {
      this.activeDeck.preservesPitch = rate === 1;
      this.activeDeck.playbackRate = rate;
      return true;
    } catch (error) {
      console.error('Unable to apply Electron pitch-scrub rate:', error);
      return false;
    }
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
    this.cancelFade();
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
    });
    this.fallbackPlayer?.destroy();
    this.fallbackPlayer = null;
    this.audioContext?.close().catch((error) => {
      console.error('Unable to close the Electron audio processing context:', error);
    });
    this.audioContext = null;
  }
}
