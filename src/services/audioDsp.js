export const DSP_MODES = [
  { id: 'off', label: 'Off', description: 'Pure unprocessed playback' },
  { id: 'spatial', label: 'Spatial', description: '3D stereo widening' },
  { id: '8d', label: '8D', description: 'Orbital stereo panning' },
  { id: 'concert', label: 'Live Concert', description: 'Warm hall reverb' },
];

export const VALID_DSP_MODES = new Set(DSP_MODES.map((m) => m.id));

function createImpulseResponse(ctx, durationSec = 2.2, decay = 2.2) {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.createBuffer ? ctx.sampleRate : 44100);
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
    this.splitter = null;
    this.merger = null;
    this.haasDelay = null;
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
      this.splitter = this.ctx.createChannelSplitter(2);
      this.merger = this.ctx.createChannelMerger(2);
      this.haasDelay = this.ctx.createDelay(0.1);

      // Dry stereo path through Haas L/R delay (0ms when off, ~14ms on right for Spatial)
      this.source.connect(this.splitter);
      this.splitter.connect(this.merger, 0, 0);
      this.splitter.connect(this.haasDelay, 1);
      this.haasDelay.connect(this.merger, 0, 1);
      this.merger.connect(this.dryGain);
      this.dryGain.connect(this.panner);

      // Wet hall reverb path
      this.source.connect(this.convolver);
      this.convolver.connect(this.wetGain);
      this.wetGain.connect(this.panner);

      this.panner.connect(this.ctx.destination);
      this.setMode(this.mode);
    } catch {
      // Ignore if media element cannot be captured due to CORS or double attach
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMode(nextMode) {
    this.mode = VALID_DSP_MODES.has(nextMode) ? nextMode : 'off';
    if (this.orbitTimer) {
      clearInterval(this.orbitTimer);
      this.orbitTimer = 0;
    }
    if (!this.ctx || !this.panner || !this.wetGain || !this.dryGain || !this.haasDelay) return;
    this.resume();

    this.panner.pan.value = 0;
    this.haasDelay.delayTime.value = 0;
    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;

    if (this.mode === 'spatial') {
      this.haasDelay.delayTime.value = 0.014;
      this.dryGain.gain.value = 0.92;
      this.wetGain.gain.value = 0.25;
    } else if (this.mode === 'concert') {
      this.haasDelay.delayTime.value = 0.008;
      this.dryGain.gain.value = 0.72;
      this.wetGain.gain.value = 0.62;
    } else if (this.mode === '8d') {
      this.haasDelay.delayTime.value = 0.01;
      this.dryGain.gain.value = 0.88;
      this.wetGain.gain.value = 0.34;
      const startedAt = performance.now();
      this.orbitTimer = setInterval(() => {
        if (!this.panner) return;
        const phase = ((performance.now() - startedAt) / 1000) * 1.1;
        this.panner.pan.value = Math.sin(phase) * 0.88;
      }, 40);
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
