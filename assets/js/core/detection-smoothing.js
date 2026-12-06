/**
 * Detection smoother with hysteresis / grace window and recency-weighted voting.
 * Prevents single-frame MediaPipe tracking flickers from resetting auto-add holds.
 */

const MAX_GRACE_FRAMES = 3;

export function smoothDetection(state, letter, confidence) {
  if (!letter) {
    state.missedFrames = (state.missedFrames || 0) + 1;

    // Grace window: keep last smoothed result briefly on micro-flicker
    if (state.missedFrames <= MAX_GRACE_FRAMES && state.smoothedLetter && state.smoothingBuffer.length > 0) {
      const decayedConf = state.smoothedConfidence * Math.pow(0.92, state.missedFrames);
      return {
        letter: state.smoothedLetter,
        confidence: decayedConf,
        inGraceWindow: true
      };
    }

    state.smoothingBuffer = [];
    state.smoothedLetter = null;
    state.smoothedConfidence = 0;
    state.missedFrames = 0;
    return { letter: null, confidence: 0, inGraceWindow: false };
  }

  state.missedFrames = 0;

  const windowSize = Math.max(1, state.detectionSmoothing || 3);
  state.smoothingBuffer.push({ letter, confidence });
  while (state.smoothingBuffer.length > windowSize) {
    state.smoothingBuffer.shift();
  }

  if (state.smoothingBuffer.length < Math.min(windowSize, 2)) {
    state.smoothedLetter = letter;
    state.smoothedConfidence = confidence * 0.85;
    return { letter, confidence: state.smoothedConfidence, inGraceWindow: false };
  }

  // Recency-weighted voting (newer frames have slightly higher weight)
  const weights = {};
  const weightedConf = {};
  let totalWeight = 0;

  for (let i = 0; i < state.smoothingBuffer.length; i++) {
    const entry = state.smoothingBuffer[i];
    const w = 0.7 + (0.6 * (i + 1)) / state.smoothingBuffer.length;
    weights[entry.letter] = (weights[entry.letter] || 0) + w;
    weightedConf[entry.letter] = (weightedConf[entry.letter] || 0) + entry.confidence * w;
    totalWeight += w;
  }

  let bestLetter = null;
  let bestWeight = 0;
  for (const [l, w] of Object.entries(weights)) {
    if (w > bestWeight) {
      bestWeight = w;
      bestLetter = l;
    }
  }

  const consistency = bestWeight / totalWeight;
  const avgConf = weightedConf[bestLetter] / bestWeight;
  const smoothedConf = Math.min(0.98, avgConf * (0.72 + 0.28 * consistency));

  state.smoothedLetter = bestLetter;
  state.smoothedConfidence = smoothedConf;

  return { letter: bestLetter, confidence: smoothedConf, inGraceWindow: false };
}
