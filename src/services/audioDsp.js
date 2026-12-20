export const DSP_MODES = [
  { id: 'off', label: 'Off', description: 'Pure unprocessed playback' },
  { id: 'spatial', label: 'Spatial', description: '3D stereo widening' },
  { id: '8d', label: '8D', description: 'Orbital stereo panning' },
  { id: 'concert', label: 'Live Concert', description: 'Warm hall reverb' },
];

export const VALID_DSP_MODES = new Set(DSP_MODES.map((m) => m.id));

function createImpulseResponse(ctx, durationSec = 1.6, decay = 2.4) {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export class AudioDspController {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.panner = null;
    this.convolver = null;
    this.wetGain = null;
    this.dryGain = null;
    this.delay = null;
    this.orbitTimer = 0;
    this.mode = 'off';
  }

  attach(mediaElement) {
    if (!mediaElement || this.source || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.source = this.ctx.createMediaElementSource(mediaElement);
      this.panner = this.ctx.createStereoPanner();
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = createImpulseResponse(this.ctx);
      this.wetGain = this.ctx.createGain();
      this.dryGain = this.ctx.createGain();
      this.delay = this.ctx.createDelay(0.1);

      this.source.connect(this.dryGain);
      this.dryGain.connect(this.panner);
      this.source.connect(this.delay);
      this.delay.connect(this.convolver);
      this.convolver.connect(this.wetGain);
      this.wetGain.connect(this.panner);
      this.panner.connect(this.ctx.destination);

      this.setMode(this.mode);
    } catch {
      // Ignore if media element cannot be captured due to CORS or double attach
    }
  }

  setMode(nextMode) {
    this.mode = VALID_DSP_MODES.has(nextMode) ? nextMode : 'off';
    if (this.orbitTimer) {
      clearInterval(this.orbitTimer);
      this.orbitTimer = 0;
    }
    if (!this.ctx || !this.panner || !this.wetGain || !this.dryGain || !this.delay) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.panner.pan.value = 0;
    this.delay.delayTime.value = 0;
    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;

    if (this.mode === 'spatial') {
      this.delay.delayTime.value = 0.018;
      this.dryGain.gain.value = 0.9;
      this.wetGain.gain.value = 0.28;
    } else if (this.mode === 'concert') {
      this.delay.delayTime.value = 0.032;
      this.dryGain.gain.value = 0.8;
      this.wetGain.gain.value = 0.48;
    } else if (this.mode === '8d') {
      this.delay.delayTime.value = 0.012;
      this.dryGain.gain.value = 0.92;
      this.wetGain.gain.value = 0.22;
      const startedAt = performance.now();
      this.orbitTimer = setInterval(() => {
        if (!this.panner) return;
        const phase = ((performance.now() - startedAt) / 1000) * 0.9;
        this.panner.pan.value = Math.sin(phase) * 0.78;
      }, 45);
    }
  }

  destroy() {
    if (this.orbitTimer) {
      clearInterval(this.orbitTimer);
      this.orbitTimer = 0;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.source = null;
  }
}
