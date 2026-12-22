// Ridezy Signature Chime — a crisp, pleasant two-note ascending "emerald"
// chime generated with the Web Audio API (no external MP3 dependency).
// Mute state persists in localStorage.

let ctx = null;

const getCtx = () => {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  return ctx;
};

const MUTE_KEY = "ridezy_chime_muted";

export const isChimeMuted = () => {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
};

export const setChimeMuted = (m) => {
  try {
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {}
};

// Play the two-note ascending chime. Safe to call repeatedly; no-ops if muted
// or if Web Audio is unavailable (e.g. SSR).
export function playChime() {
  if (isChimeMuted()) return;
  const ac = getCtx();
  if (!ac) return;
  if (ac.state === "suspended") ac.resume().catch(() => {});
  const now = ac.currentTime;
  // E5 (659.25 Hz) -> B5 (987.77 Hz): bright, ascending, "emerald" feel.
  const notes = [659.25, 987.77];
  notes.forEach((freq, i) => {
    const t0 = now + i * 0.14;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.34);
  });
}

// "Test Sound": temporarily unmute and play so the user can hear it.
export const testChime = () => {
  setChimeMuted(false);
  playChime();
};