/**
 * Audio & Haptic Feedback Controller.
 * Lazily initializes and resumes AudioContext on user gesture so sound works reliably on iOS/Chrome.
 */
export function createAudioController(state) {
  let audioCtx = null;

  function ensureContext() {
    if (!audioCtx && typeof window !== "undefined") {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        try {
          audioCtx = new Ctx();
        } catch {
          return null;
        }
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function vibrate(pattern = 35) {
    if (!state.hapticFeedback) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibration
    }
  }

  function playTone(freq = 880, duration = 80, type = "sine") {
    if (!state.soundFeedback) {
      return;
    }

    const ctx = ensureContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration / 1000);
    } catch {
      // Ignore audio runtime errors.
    }
  }

  function playAutoAddSound() {
    playTone(1046, 120, "sine");
    vibrate(40);
  }

  function playDetectionSound() {
    playTone(660, 60, "triangle");
    vibrate(20);
  }

  function playSuccessChord() {
    playTone(587, 90, "sine");
    setTimeout(() => playTone(880, 140, "sine"), 80);
    vibrate([30, 40, 50]);
  }

  return {
    ensureContext,
    vibrate,
    playTone,
    playAutoAddSound,
    playDetectionSound,
    playSuccessChord
  };
}
