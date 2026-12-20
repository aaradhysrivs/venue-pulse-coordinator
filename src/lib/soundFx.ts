// Native Web Audio API synthesizer — zero external MP3 downloads, muted by default.

const STORAGE_KEY = "crowdpulse_sound_enabled";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  startFreq: number,
  endFreq: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "sine",
  delaySec = 0,
): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore Web Audio errors on restricted browsers
  }
}

/** Soft low sonar ping on urgent pulse check or high-stress surge. */
export function playSurgePing(): void {
  playTone(320, 210, 0.36, 0.045, "sine");
  playTone(480, 320, 0.24, 0.02, "triangle", 0.06);
}

/** Crisp subtle tick when applying dispatch actions or opening Ctrl+K. */
export function playDispatchTick(): void {
  playTone(680, 520, 0.08, 0.035, "triangle");
}

/** Gentle rising chime when an attendee claims a Voucher. */
export function playVoucherChime(): void {
  playTone(523.25, 659.25, 0.16, 0.04, "sine", 0);
  playTone(659.25, 783.99, 0.18, 0.04, "sine", 0.09);
  playTone(783.99, 1046.5, 0.28, 0.045, "sine", 0.18);
}
