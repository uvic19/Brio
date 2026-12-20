export const DSP_MODES = [
  { id: 'off', label: 'Off', description: 'Pure unprocessed playback' },
  { id: 'spatial', label: 'Spatial', description: 'Wide 3D stereo soundstage' },
  { id: '8d', label: '8D', description: 'Full left-to-right orbital panning' },
  { id: 'concert', label: 'Live Concert', description: 'Deep arena hall reverb & warmth' },
];

export const VALID_DSP_MODES = new Set(DSP_MODES.map((m) => m.id));

function createImpulseResponse(ctx, durationSec = 2.8, decay = 1.8) {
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
    this.splitter = null;
    this.merger = null;
    this.haasDelay = null;
    this.toneFilter = null;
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
      this.toneFilter = this.ctx.createBiquadFilter();
      this.toneFilter.type = 'highshelf';
      this.toneFilter.frequency.value = 3800;
      this.toneFilter.gain.value = 0;

      // Dry stereo path through Haas L/R delay + tone filter
      this.source.connect(this.splitter);
      this.splitter.connect(this.merger, 0, 0);
      this.splitter.connect(this.haasDelay, 1);
      this.haasDelay.connect(this.merger, 0, 1);
      this.merger.connect(this.dryGain);
      this.dryGain.connect(this.toneFilter);
      this.toneFilter.connect(this.panner);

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
    if (!this.ctx || !this.panner || !this.wetGain || !this.dryGain || !this.haasDelay || !this.toneFilter) {
      return;
    }
    this.resume();

    this.panner.pan.value = 0;
    this.haasDelay.delayTime.value = 0;
    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;
    this.toneFilter.type = 'highshelf';
    this.toneFilter.frequency.value = 3800;
    this.toneFilter.gain.value = 0;

    if (this.mode === 'spatial') {
      this.haasDelay.delayTime.value = 0.024;
      this.dryGain.gain.value = 0.9;
      this.wetGain.gain.value = 0.4;
      this.toneFilter.type = 'highshelf';
      this.toneFilter.frequency.value = 4200;
      this.toneFilter.gain.value = 4.5;
    } else if (this.mode === 'concert') {
      this.haasDelay.delayTime.value = 0.015;
      this.dryGain.gain.value = 0.65;
      this.wetGain.gain.value = 0.85;
      this.toneFilter.type = 'lowshelf';
      this.toneFilter.frequency.value = 220;
      this.toneFilter.gain.value = 4;
    } else if (this.mode === '8d') {
      this.haasDelay.delayTime.value = 0.016;
      this.dryGain.gain.value = 0.85;
      this.wetGain.gain.value = 0.45;
      const startedAt = performance.now();
      this.orbitTimer = setInterval(() => {
        if (!this.panner) return;
        const phase = ((performance.now() - startedAt) / 1000) * 1.3;
        this.panner.pan.value = Math.sin(phase) * 0.98;
      }, 35);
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
