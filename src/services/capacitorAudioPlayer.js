import { registerPlugin } from '@capacitor/core';
import { YouTubeWebPlayer } from './ytWebPlayer';

const BrioMedia = registerPlugin('BrioMedia');

/**
 * Native Android Media3 player adapter for Capacitor.
 * Automatically falls back to YouTubeWebPlayer if native Innertube resolution fails.
 */
export class CapacitorAudioPlayer {
  constructor({
    elementId = 'brio-yt-player',
    onEnded,
    onError,
    onStateChange,
    onNext,
    onPrev,
    onAutoAdvance,
    onAuthRequired,
  }) {
    this.elementId = elementId;
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.onNext = onNext;
    this.onPrev = onPrev;
    this.onAutoAdvance = onAutoAdvance;
    this.onAuthRequired = onAuthRequired;
    this.volume = 80;
    this.currentState = 2;
    this.currentPositionSec = 0;
    this.currentDurationSec = 0;
    this.positionUpdatedAt = performance.now();
    this.crossfade = { enabled: false, durationSec: 6, curve: 'silk' };
    this.fadeTimer = null;
    this.pendingDispatchTimer = null;
    this.lastDispatchAt = 0;
    this.trackMeta = null;
    this.usingFallback = false;
    this.fallbackPlayer = null;
    this.listeners = [];
    this.listenersReady = false;
    this.setupListeners();
  }

  async setupListeners() {
    if (this.listenersReady) return;
    this.listenersReady = true;
    try {
      const stateHandle = await BrioMedia.addListener('playbackState', (event) => {
        if (this.usingFallback) return;
        const eventVideoId = event?.videoId || '';
        if (eventVideoId && this.trackMeta?.videoId && eventVideoId !== this.trackMeta.videoId) return;
        this.currentState = event?.state ?? 2;
        if (typeof event?.positionSec === 'number') {
          this.currentPositionSec = event.positionSec;
          this.positionUpdatedAt = performance.now();
        }
        if (typeof event?.durationSec === 'number' && event.durationSec > 0) {
          this.currentDurationSec = event.durationSec;
        }
        if (this.currentState === 0) {
          this.onEnded?.();
        }
        this.onStateChange?.(this.currentState);
      });
      const errHandle = await BrioMedia.addListener('playbackError', (event) => {
        if (this.usingFallback) return;
        const isLoginRequired = String(event?.message || '').includes('LOGIN_REQUIRED');
        if (isLoginRequired) this.onAuthRequired?.();
        console.warn('Capacitor Media3 playbackError (skipping via Media3):', event?.message);
        this.onError?.(event?.code || 150);
      });
      const cmdHandle = await BrioMedia.addListener('remoteCommand', (event) => {
        if (event?.action === 'next') this.onNext?.();
        else if (event?.action === 'prev') this.onPrev?.();
      });
      const autoHandle = await BrioMedia.addListener('trackAutoAdvanced', (event) => {
        this.usingFallback = false;
        this.fallbackPlayer?.pause();
        if (event?.videoId) this.onAutoAdvance?.(event.videoId);
      });
      this.listeners.push(stateHandle, errHandle, cmdHandle, autoHandle);
    } catch (err) {
      console.error('Failed to attach BrioMedia listeners:', err);
    }

  }

  setTrackMeta(track) {
    this.trackMeta = track || null;
  }

  setCrossfadeConfig(config) {
    this.crossfade = {
      enabled: Boolean(config?.enabled),
      durationSec: Number(config?.durationSec || 6),
      curve: config?.curve || 'silk',
    };
  }

  async getYouTubeSessionStatus() {
    try {
      return await BrioMedia.getYouTubeSessionStatus();
    } catch {
      return { connected: false };
    }
  }

  async connectYouTubeSession() {
    return BrioMedia.connectYouTubeSession();
  }

  async clearYouTubeSession() {
    return BrioMedia.clearYouTubeSession();
  }

  advanceNativeQueue() {
    this.usingFallback = false;
    this.fallbackPlayer?.pause();
    return BrioMedia.advanceNativeQueue();
  }

  async getLiveStatus() {
    try {
      const status = await BrioMedia.getStatus();
      if (status?.videoId) {
        this.currentState = status.state ?? 2;
        this.currentPositionSec = status.positionSec ?? 0;
        if (typeof status.durationSec === 'number' && status.durationSec > 0) {
          this.currentDurationSec = status.durationSec;
        }
      }
      return status;
    } catch {
      return null;
    }
  }

  setUpcomingQueue(tracks = []) {
    const clean = (tracks || [])
      .filter((t) => t?.videoId && !t.videoId.startsWith('ytm-'))
      .slice(0, 5)
      .map((t) => ({
        videoId: t.videoId,
        title: t.title || 'Unknown Track',
        artist: t.artist || 'Unknown Artist',
        artworkUrl: t.artworkUrl || `https://i.ytimg.com/vi/${t.videoId}/sddefault.jpg`,
      }));
    BrioMedia.setUpcomingQueue({ tracks: clean }).catch(() => {});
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

  async dispatchTrack(videoId, startSeconds = 0, autoPlay = true) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    if (this.pendingDispatchTimer) {
      clearTimeout(this.pendingDispatchTimer);
      this.pendingDispatchTimer = null;
    }

    const executeDispatch = async () => {
      try {
        if (this.fadeTimer) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        this.usingFallback = false;
        this.fallbackPlayer?.pause();
        this.currentDurationSec = 0;
        this.lastDispatchAt = performance.now();
        await BrioMedia.playTrack({
          videoId,
          title: this.trackMeta?.title || 'Unknown Track',
          artist: this.trackMeta?.artist || 'Unknown Artist',
          artworkUrl: this.trackMeta?.artworkUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          startSeconds: Math.max(0, startSeconds || 0),
          autoPlay,
          crossfadeSec: 0,
        });
        this.currentPositionSec = Math.max(0, startSeconds || 0);
        this.positionUpdatedAt = performance.now();
      } catch (err) {
        const isLoginRequired = String(err?.message || '').includes('LOGIN_REQUIRED');
        if (isLoginRequired) this.onAuthRequired?.();
        console.warn('Native Media3 stream failed (skipping track):', err?.message);
        this.onError?.(150);
      }
    };

    const elapsedSinceLast = performance.now() - this.lastDispatchAt;
    if (autoPlay && elapsedSinceLast < 220) {
      this.pendingDispatchTimer = setTimeout(() => {
        this.pendingDispatchTimer = null;
        executeDispatch();
      }, 180);
      return;
    }
    await executeDispatch();
  }

  async loadAndPlay(videoId, startSeconds = 0) {
    await this.dispatchTrack(videoId, startSeconds, true);
  }

  async cue(videoId, startSeconds = 0) {
    await this.dispatchTrack(videoId, startSeconds, false);
  }

  play() {
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.play();
      return;
    }
    BrioMedia.resume().catch((err) => console.error('Media3 resume failed:', err));
  }

  pause() {
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.pause();
      return;
    }
    this.currentState = 2;
    BrioMedia.pause().catch((err) => console.error('Media3 pause failed:', err));
  }

  seekTo(seconds) {
    if (!Number.isFinite(seconds)) return;
    if (this.usingFallback && this.fallbackPlayer) {
      this.fallbackPlayer.seekTo(seconds);
      return;
    }
    const clamped = Math.max(0, seconds);
    this.currentPositionSec = clamped;
    this.positionUpdatedAt = performance.now();
    BrioMedia.seekTo({ positionMs: Math.round(clamped * 1000) }).catch((err) =>
      console.error('Media3 seek failed:', err)
    );
  }

  setVolume(volume) {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.volume = clamped;
    BrioMedia.setVolume({ volume: clamped / 100 }).catch(() => {});
    this.fallbackPlayer?.setVolume(clamped);
  }

  fadeToVolume(targetVol, durationMs = 1000, onComplete) {
    if (this.usingFallback && this.fallbackPlayer?.fadeToVolume) {
      this.fallbackPlayer.fadeToVolume(targetVol, durationMs, onComplete);
      return;
    }
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const startVol = this.volume;
    const endVol = Math.max(0, Math.min(100, Math.round(targetVol)));
    const totalMs = Math.max(50, durationMs);
    const startedAt = performance.now();

    const applyVol = (v) => {
      const clamped = Math.max(0, Math.min(100, Math.round(v)));
      this.volume = clamped;
      BrioMedia.setVolume({ volume: clamped / 100 }).catch(() => {});
    };

    this.fadeTimer = setInterval(() => {
      const progress = Math.min(1, (performance.now() - startedAt) / totalMs);
      applyVol(startVol + (endVol - startVol) * progress);
      if (progress >= 1) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        onComplete?.();
      }
    }, 50);
  }

  getCurrentTime() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getCurrentTime();
    }
    if (this.currentState === 1) {
      return this.currentPositionSec + Math.max(0, (performance.now() - this.positionUpdatedAt) / 1000);
    }
    return this.currentPositionSec;
  }

  getDuration() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getDuration?.() || 0;
    }
    return Number.isFinite(this.currentDurationSec) && this.currentDurationSec > 0 ? this.currentDurationSec : 0;
  }

  getPlayerState() {
    if (this.usingFallback && this.fallbackPlayer) {
      return this.fallbackPlayer.getPlayerState();
    }
    return this.currentState;
  }

  destroy() {
    this.listenersReady = false;
    this.listeners.forEach((handle) => handle?.remove?.());
    this.listeners = [];
    BrioMedia.pause().catch(() => {});
    this.fallbackPlayer?.destroy();
    this.fallbackPlayer = null;
  }
}
