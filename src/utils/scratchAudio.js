let audioCtx = null;
let noiseBuffer = null;
let lastTickAt = 0;

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  noiseBuffer = buffer;
  return noiseBuffer;
}

export function unlockScratchAudio() {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function playScratchTick(deltaRad) {
  const speed = Math.abs(deltaRad);
  if (speed < 0.015) return;

  const nowMs = performance.now();
  if (nowMs - lastTickAt < 38) return;
  lastTickAt = nowMs;

  const ctx = getContext();
  if (!ctx || ctx.state !== 'running') return;

  const t = ctx.currentTime;
  const intensity = Math.min(1, speed / 0.25);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  const baseFreq = 750 + intensity * 1400;
  filter.frequency.setValueAtTime(baseFreq, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(320, baseFreq * 0.55), t + 0.045);
  filter.Q.value = 3.2;

  const gain = ctx.createGain();
  const peak = 0.04 + intensity * 0.08;
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.055);
}
