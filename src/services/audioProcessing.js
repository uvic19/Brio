export const EQUALIZER_FREQUENCIES_HZ = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const SILENCE_SKIP_INTRO_LIMIT_SEC = 15;
export const SILENCE_SKIP_OUTRO_WINDOW_SEC = 8;
export const SILENCE_SKIP_THRESHOLD = 0.006;
export const SILENCE_SKIP_HOLD_MS = 1000;

export function normalizeEqualizerBands(bands) {
  return Array.from({ length: 10 }, (_, index) => {
    const value = Number(bands?.[index]);
    return Number.isFinite(value) ? Math.max(-12, Math.min(12, Math.round(value))) : 0;
  });
}

export function calculateRms(samples) {
  if (!samples?.length) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / samples.length);
}

export function getSilenceSkipAction({ enabled, rms, currentTimeSec, durationSec, silenceMs }) {
  if (
    !enabled ||
    !Number.isFinite(rms) ||
    rms >= SILENCE_SKIP_THRESHOLD ||
    !Number.isFinite(currentTimeSec) ||
    !Number.isFinite(silenceMs) ||
    silenceMs < SILENCE_SKIP_HOLD_MS
  ) {
    return null;
  }

  if (currentTimeSec <= SILENCE_SKIP_INTRO_LIMIT_SEC) {
    const beforeOutroSec = Number.isFinite(durationSec)
      ? durationSec - SILENCE_SKIP_OUTRO_WINDOW_SEC
      : Number.POSITIVE_INFINITY;
    const targetSec = Math.min(currentTimeSec + 0.75, beforeOutroSec);
    return targetSec > currentTimeSec ? { type: 'seek', targetSec } : null;
  }

  if (Number.isFinite(durationSec) && durationSec > 0 && durationSec - currentTimeSec <= SILENCE_SKIP_OUTRO_WINDOW_SEC) {
    return { type: 'ended' };
  }

  return null;
}
