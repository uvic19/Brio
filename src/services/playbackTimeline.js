const SEEK_SETTLE_MS = 250;
const SEEK_ACK_TIMEOUT_MS = 2500;
const SEEK_ACK_TOLERANCE_SEC = 1.5;

export function shouldHoldPendingSeek(pendingSeek, currentTimeSec, now) {
  if (!pendingSeek) return false;
  const elapsedMs = now - pendingSeek.startedAt;
  if (elapsedMs >= SEEK_ACK_TIMEOUT_MS) return false;
  if (elapsedMs < SEEK_SETTLE_MS || !Number.isFinite(currentTimeSec)) return true;
  return Math.abs(currentTimeSec - pendingSeek.targetSec) > SEEK_ACK_TOLERANCE_SEC;
}
