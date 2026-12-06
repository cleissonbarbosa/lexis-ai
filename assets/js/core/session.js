/**
 * Session Timer & Enhanced Metrics (LPM, per-letter breakdown, summary & reset).
 */
export function createSessionController(state, ui) {
  function startSessionTimer() {
    if (!state.sessionStartTime) {
      state.sessionStartTime = Date.now();
    }
    if (ui.sessionTimerRow) ui.sessionTimerRow.hidden = false;
    updateSessionTimer();
    if (state.sessionTimerInterval) clearInterval(state.sessionTimerInterval);
    state.sessionTimerInterval = setInterval(updateSessionTimer, 1000);
  }

  function stopSessionTimer() {
    if (state.sessionTimerInterval) {
      clearInterval(state.sessionTimerInterval);
      state.sessionTimerInterval = null;
    }
  }

  function getElapsedSeconds() {
    if (!state.sessionStartTime) return 0;
    return Math.max(0, Math.floor((Date.now() - state.sessionStartTime) / 1000));
  }

  function getSignsPerMinute() {
    const secs = getElapsedSeconds();
    if (secs < 3 || state.totalDetections === 0) return 0;
    return Math.round((state.totalDetections / secs) * 60);
  }

  function updateSessionTimer() {
    const elapsed = getElapsedSeconds();
    const mins = Math.floor(elapsed / 60).toString().padStart(2, "0");
    const secs = (elapsed % 60).toString().padStart(2, "0");
    if (ui.sessionTimerValue) {
      ui.sessionTimerValue.textContent = `${mins}:${secs}`;
    }
    if (ui.statLpm) {
      ui.statLpm.textContent = String(getSignsPerMinute());
    }
  }

  function resetSessionStats() {
    state.totalDetections = 0;
    state.totalConfidence = 0;
    state.letterStats = {};
    state.detectionHistory = [];
    state.sessionStartTime = state.isRunning ? Date.now() : null;
    updateSessionTimer();
  }

  function getSessionSummary() {
    const elapsedSeconds = getElapsedSeconds();
    const avgConfidence = state.totalDetections > 0
      ? Math.round((state.totalConfidence / state.totalDetections) * 100)
      : 0;

    const breakdown = Object.entries(state.letterStats || {})
      .map(([letter, info]) => ({
        letter,
        count: info.count,
        avgConfidence: Math.round((info.totalConf / info.count) * 100)
      }))
      .sort((a, b) => b.count - a.count);

    return {
      elapsedSeconds,
      totalDetections: state.totalDetections,
      avgConfidence,
      signsPerMinute: getSignsPerMinute(),
      sentenceLength: state.sentence.length,
      topSigns: breakdown.slice(0, 6),
      allSigns: breakdown
    };
  }

  return {
    startSessionTimer,
    stopSessionTimer,
    updateSessionTimer,
    getElapsedSeconds,
    getSignsPerMinute,
    resetSessionStats,
    getSessionSummary
  };
}
