import test from "node:test";
import assert from "node:assert/strict";
import { smoothDetection } from "../assets/js/core/detection-smoothing.js";

function makeState(smoothing = 3) {
  return {
    detectionSmoothing: smoothing,
    smoothingBuffer: [],
    smoothedLetter: null,
    smoothedConfidence: 0,
    missedFrames: 0
  };
}

test("Hysteresis grace window preserves detection across brief 1-2 frame dropouts", () => {
  const state = makeState(3);
  smoothDetection(state, "A", 0.90);
  smoothDetection(state, "A", 0.92);
  const stable = smoothDetection(state, "A", 0.91);
  assert.equal(stable.letter, "A");

  // Single dropped frame should NOT wipe the hold
  const drop1 = smoothDetection(state, null, 0);
  assert.equal(drop1.letter, "A");
  assert.equal(drop1.inGraceWindow, true);
  assert.ok(drop1.confidence > 0.7);

  // Recovery frame resets missedFrames
  const recovered = smoothDetection(state, "A", 0.91);
  assert.equal(recovered.letter, "A");
  assert.equal(recovered.inGraceWindow, false);
  assert.equal(state.missedFrames, 0);
});

test("Buffer fully resets after exceeding grace window (>3 missed frames)", () => {
  const state = makeState(3);
  smoothDetection(state, "B", 0.9);
  smoothDetection(state, "B", 0.9);

  smoothDetection(state, null, 0);
  smoothDetection(state, null, 0);
  smoothDetection(state, null, 0);
  const cleared = smoothDetection(state, null, 0);

  assert.equal(cleared.letter, null);
  assert.equal(cleared.confidence, 0);
  assert.equal(cleared.inGraceWindow, false);
  assert.equal(state.smoothingBuffer.length, 0);
});
