let apiLoadPromise = null;

export function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      apiLoadPromise = null;
      reject(new Error('Timed out loading the YouTube player API.'));
    }, 15_000);

    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch (error) {
          console.error('Existing YouTube API callback failed:', error);
        }
      }
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(window.YT);
    };

    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      apiLoadPromise = null;
      reject(new Error('Could not load the YouTube player API.'));
    };
    document.head.appendChild(script);
  });

  return apiLoadPromise;
}

export class YouTubeWebPlayer {
  constructor({ elementId, onEnded, onError, onStateChange }) {
    this.elementId = elementId;
    this.onEnded = onEnded;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.player = null;
    this.hostContainer = null;
    this.targetElement = null;
    this.initPromise = null;
    this.isReady = false;
    this.isDestroyed = false;
    this.shouldAutoPlay = false;
    this.pendingVideoId = null;
    this.volume = 80;
  }

  ensureHostElement() {
    if (this.hostContainer) return;
    // Mount outside React's #root so YT IFrame API replacing the inner div never breaks React insertBefore
    const container = document.createElement('div');
    container.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    container.setAttribute('aria-hidden', 'true');
    const target = document.createElement('div');
    target.id = this.elementId;
    container.appendChild(target);
    document.body.appendChild(container);
    this.hostContainer = container;
    this.targetElement = target;
  }

  async init() {
    if (this.player || this.isDestroyed) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      this.ensureHostElement();
      const YT = await loadYouTubeIframeApi();
      if (this.isDestroyed || !this.targetElement) return;
      await new Promise((resolve) => {
        this.player = new YT.Player(this.targetElement, {
          height: '1',
          width: '1',
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (this.isDestroyed) {
                this.player?.destroy?.();
                resolve();
                return;
              }
              this.isReady = true;
              if (this.volume > 0) this.player?.unMute?.();
              this.player?.setVolume?.(this.volume);
              if (this.pendingVideoId) {
                const { videoId, startSeconds = 0, autoPlay } = this.pendingVideoId;
                if (autoPlay) this.player.loadVideoById({ videoId, startSeconds });
                else this.player.cueVideoById({ videoId, startSeconds });
                this.pendingVideoId = null;
              }
              resolve();
            },
            onStateChange: (event) => {
              if (this.isDestroyed) return;
              if (event.data === YT.PlayerState.CUED && this.shouldAutoPlay) {
                this.player?.playVideo?.();
              }
              if (event.data === YT.PlayerState.ENDED) this.onEnded?.();
              this.onStateChange?.(event.data);
            },
            onError: (event) => {
              if (!this.isDestroyed) this.onError?.(event.data);
            },
          },
        });
      });
    })();

    return this.initPromise;
  }

  async loadAndPlay(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    this.shouldAutoPlay = true;
    if (!this.isReady) {
      this.pendingVideoId = { videoId, startSeconds, autoPlay: true };
      await this.init();
      return;
    }
    this.player?.loadVideoById({ videoId, startSeconds });
    if (this.volume > 0) {
      this.player?.unMute?.();
      this.player?.setVolume?.(this.volume);
    }
  }

  async cue(videoId, startSeconds = 0) {
    if (!videoId || videoId.startsWith('ytm-')) return;
    this.shouldAutoPlay = false;
    if (!this.isReady) {
      this.pendingVideoId = { videoId, startSeconds, autoPlay: false };
      await this.init();
      return;
    }
    this.player?.cueVideoById({ videoId, startSeconds });
  }

  play() {
    this.shouldAutoPlay = true;
    if (!this.isReady) {
      if (this.pendingVideoId) this.pendingVideoId.autoPlay = true;
      else this.init();
      return;
    }
    if (this.volume > 0) {
      this.player?.unMute?.();
      this.player?.setVolume?.(this.volume);
    }
    this.player?.playVideo();
  }

  pause() {
    this.shouldAutoPlay = false;
    if (this.isReady) this.player?.pauseVideo();
  }

  seekTo(seconds) {
    const clamped = Math.max(0, Number(seconds) || 0);
    if (!this.isReady) {
      if (this.pendingVideoId) this.pendingVideoId.startSeconds = clamped;
      return;
    }
    this.player?.seekTo(clamped, true);
    if (this.shouldAutoPlay) {
      this.player?.playVideo();
      window.setTimeout(() => {
        if (this.shouldAutoPlay && this.isReady && this.player?.getPlayerState?.() === 2) {
          this.player.playVideo();
        }
      }, 250);
    }
  }

  setVolume(volume) {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.volume = clamped;
    if (this.isReady) {
      if (clamped > 0) this.player?.unMute?.();
      else this.player?.mute?.();
      this.player?.setVolume?.(clamped);
    }
  }

  fadeToVolume(targetVol, durationMs = 600, onDone) {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (!this.isReady || !this.player?.setVolume) {
      onDone?.();
      return;
    }
    const startVol = typeof this.player.getVolume === 'function' ? this.player.getVolume() : this.volume;
    const steps = Math.max(4, Math.round(durationMs / 50));
    let step = 0;
    this.fadeTimer = setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      const next = Math.round(startVol + (targetVol - startVol) * t);
      this.player?.setVolume?.(Math.max(0, Math.min(100, next)));
      if (t >= 1) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        onDone?.();
      }
    }, 50);
  }

  getPlayerState() {
    if (!this.isReady || !this.player?.getPlayerState) return -1;
    return this.player.getPlayerState();
  }

  getCurrentTime() {
    if (!this.isReady || !this.player?.getCurrentTime) return null;
    return this.player.getCurrentTime();
  }

  getDuration() {
    if (!this.isReady || !this.player?.getDuration) return 0;
    const dur = this.player.getDuration();
    return Number.isFinite(dur) && dur > 0 ? dur : 0;
  }

  destroy() {
    this.isDestroyed = true;
    this.player?.destroy?.();
    this.player = null;
    this.isReady = false;
    this.initPromise = null;
    this.targetElement = null;
    this.hostContainer?.remove();
    this.hostContainer = null;
  }
}
