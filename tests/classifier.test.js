import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyGesture,
  extractHandFeatures,
  createTrajectoryTracker,
  getGestureFeedback
} from "../assets/js/core/classifier.js";

/**
 * Generates realistic 21 hand landmarks for testing arbitrary handshapes,
 * scales, and rotations (up / sideways / down).
 */
function makeHand({
  thumb = "folded",   // "folded" | "extended" | "up" | "over" | "touchIndex" | "touchMiddle" | "betweenIM"
  index = "curled",   // "extended" | "curled" | "hooked" | "curved"
  middle = "curled",
  ring = "curled",
  pinky = "curled",
  spread = 0.04,      // finger spacing between tips
  crossed = false,
  rotation = 0,       // radians clockwise: 0 = up, Math.PI/2 = sideways, Math.PI = down
  scale = 1.0,
  origin = { x: 0.5, y: 0.7 }
} = {}) {
  // Build hand in canonical local space (wrist at 0,0, fingers pointing -y)
  const pts = new Array(21);
  pts[0] = { x: 0, y: 0, z: 0 };

  const mcps = {
    index: { x: -0.055, y: -0.14, z: 0 },
    middle: { x: -0.015, y: -0.15, z: 0 },
    ring: { x: 0.025, y: -0.145, z: 0 },
    pinky: { x: 0.065, y: -0.13, z: 0 }
  };

  function buildFinger(baseIdx, mcp, state, dxTip = 0) {
    pts[baseIdx] = { ...mcp };
    if (state === "extended") {
      pts[baseIdx + 1] = { x: mcp.x + dxTip * 0.35, y: mcp.y - 0.055, z: 0 };
      pts[baseIdx + 2] = { x: mcp.x + dxTip * 0.7, y: mcp.y - 0.10, z: 0 };
      pts[baseIdx + 3] = { x: mcp.x + dxTip, y: mcp.y - 0.145, z: 0 };
    } else if (state === "hooked") {
      pts[baseIdx + 1] = { x: mcp.x, y: mcp.y - 0.055, z: 0 };
      pts[baseIdx + 2] = { x: mcp.x + 0.01, y: mcp.y - 0.075, z: -0.03 };
      pts[baseIdx + 3] = { x: mcp.x + 0.015, y: mcp.y - 0.035, z: -0.04 };
    } else if (state === "curved") {
      // C-shape: arched forward/sideways
      pts[baseIdx + 1] = { x: mcp.x - 0.01, y: mcp.y - 0.045, z: -0.02 };
      pts[baseIdx + 2] = { x: mcp.x - 0.035, y: mcp.y - 0.055, z: -0.045 };
      pts[baseIdx + 3] = { x: mcp.x - 0.055, y: mcp.y - 0.025, z: -0.055 };
    } else {
      // curled into palm
      pts[baseIdx + 1] = { x: mcp.x, y: mcp.y - 0.02, z: -0.02 };
      pts[baseIdx + 2] = { x: mcp.x, y: mcp.y + 0.02, z: -0.03 };
      pts[baseIdx + 3] = { x: mcp.x, y: mcp.y + 0.045, z: -0.02 };
    }
  }

  const idxDx = crossed ? 0.05 : -spread;
  const midDx = crossed ? -0.04 : spread * 0.4;
  buildFinger(5, mcps.index, index, idxDx);
  buildFinger(9, mcps.middle, middle, midDx);
  buildFinger(13, mcps.ring, ring, spread * 0.9);
  buildFinger(17, mcps.pinky, pinky, spread * 1.4);

  // Thumb
  pts[1] = { x: -0.045, y: -0.04, z: -0.01 };
  pts[2] = { x: -0.08, y: -0.085, z: -0.015 };
  if (thumb === "extended") {
    pts[3] = { x: -0.135, y: -0.095, z: -0.015 };
    pts[4] = { x: -0.185, y: -0.10, z: -0.015 };
  } else if (thumb === "up") {
    pts[3] = { x: -0.09, y: -0.145, z: -0.015 };
    pts[4] = { x: -0.095, y: -0.205, z: -0.015 };
  } else if (thumb === "over") {
    pts[3] = { x: -0.045, y: -0.125, z: -0.03 };
    pts[4] = { x: 0.01, y: -0.155, z: -0.035 };
  } else if (thumb === "touchIndex") {
    pts[3] = { x: -0.07, y: -0.10, z: -0.025 };
    pts[4] = { x: pts[8].x, y: pts[8].y, z: pts[8].z };
  } else if (thumb === "touchMiddle") {
    pts[3] = { x: -0.05, y: -0.095, z: -0.025 };
    pts[4] = { x: pts[12].x, y: pts[12].y, z: pts[12].z };
  } else if (thumb === "betweenIM") {
    pts[3] = { x: -0.05, y: -0.125, z: -0.02 };
    pts[4] = { x: -0.035, y: -0.175, z: -0.02 };
  } else if (thumb === "cOpen") {
    pts[3] = { x: -0.10, y: -0.06, z: -0.03 };
    pts[4] = { x: -0.105, y: -0.04, z: -0.045 };
  } else {
    // folded across palm
    pts[3] = { x: -0.05, y: -0.095, z: -0.02 };
    pts[4] = { x: -0.01, y: -0.095, z: -0.025 };
  }

  // Apply rotation, scale, and translation
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return pts.map((p) => {
    const rx = p.x * cos - p.y * sin;
    const ry = p.x * sin + p.y * cos;
    return {
      x: origin.x + rx * scale,
      y: origin.y + ry * scale,
      z: p.z * scale
    };
  });
}

test("Scale invariance: B, L, V, Y classify identically at 0.5x, 1.0x, and 2.0x camera distance", () => {
  const cases = [
    { expected: "B", opts: { index: "extended", middle: "extended", ring: "extended", pinky: "extended", thumb: "folded", spread: 0.0 } },
    { expected: "L", opts: { index: "extended", thumb: "extended", spread: 0.0 } },
    { expected: "V", opts: { index: "extended", middle: "extended", thumb: "folded", spread: 0.05 } },
    { expected: "Y", opts: { pinky: "extended", thumb: "extended" } }
  ];

  for (const { expected, opts } of cases) {
    for (const scale of [0.5, 1.0, 2.0]) {
      const lms = makeHand({ ...opts, scale });
      const res = classifyGesture(lms, "libras", { handedness: "Right" });
      assert.equal(res.letter, expected, `Expected ${expected} at scale=${scale}, got ${res.letter}`);
      assert.ok(res.confidence >= 0.80);
    }
  }
});

test("Orientation invariance: Libras Q (pointing downward) and P (pointing sideways) are properly recognized", () => {
  const qHand = makeHand({ index: "extended", thumb: "extended", rotation: Math.PI });
  const resQ = classifyGesture(qHand, "libras", { handedness: "Right" });
  assert.equal(resQ.letter, "Q", `Expected Q pointing down, got ${resQ.letter}`);

  const pHand = makeHand({ index: "extended", middle: "extended", thumb: "extended", rotation: Math.PI / 2, spread: 0.03 });
  const resP = classifyGesture(pHand, "libras", { handedness: "Right" });
  assert.equal(resP.letter, "P", `Expected P pointing sideways, got ${resP.letter}`);
});

test("Core Libras letters: A, D, I, O, R, U, W", () => {
  assert.equal(classifyGesture(makeHand({ thumb: "extended" }), "libras").letter, "A");
  assert.equal(classifyGesture(makeHand({ index: "extended", thumb: "touchMiddle" }), "libras").letter, "D");
  assert.equal(classifyGesture(makeHand({ pinky: "extended" }), "libras").letter, "I");
  assert.equal(classifyGesture(makeHand({ thumb: "touchIndex" }), "libras").letter, "O");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", crossed: true }), "libras").letter, "R");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", spread: 0.005 }), "libras").letter, "U");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", ring: "extended", spread: 0.04 }), "libras").letter, "W");
});

test("Dynamic trajectory tracker differentiates J from I and Z from D", () => {
  // J trajectory: pinky extended moving downward then hooking right
  const jTracker = createTrajectoryTracker(20);
  const baseTs = 1000;
  const jOffsets = [
    { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.45 }, { x: 0.5, y: 0.50 },
    { x: 0.5, y: 0.56 }, { x: 0.53, y: 0.60 }, { x: 0.58, y: 0.57 },
    { x: 0.62, y: 0.53 }
  ];
  let lastLms = null;
  jOffsets.forEach((origin, i) => {
    lastLms = makeHand({ pinky: "extended", origin });
    jTracker.push(extractHandFeatures(lastLms), baseTs + i * 50);
  });
  const jMotion = jTracker.analyze();
  assert.equal(jMotion.isJMotion, true, "Expected J trajectory to trigger isJMotion");
  const resJ = classifyGesture(lastLms, "libras", { motion: jMotion });
  assert.equal(resJ.letter, "J");

  // Z trajectory: index extended moving right -> down-left -> right (2 X reversals + downward drift)
  const zTracker = createTrajectoryTracker(20);
  const zOffsets = [
    { x: 0.35, y: 0.40 }, { x: 0.45, y: 0.40 }, { x: 0.58, y: 0.41 },
    { x: 0.50, y: 0.46 }, { x: 0.38, y: 0.52 }, { x: 0.48, y: 0.54 },
    { x: 0.60, y: 0.55 }
  ];
  zOffsets.forEach((origin, i) => {
    lastLms = makeHand({ index: "extended", origin });
    zTracker.push(extractHandFeatures(lastLms), baseTs + i * 50);
  });
  const zMotion = zTracker.analyze();
  assert.equal(zMotion.isZMotion, true, "Expected Z trajectory to trigger isZMotion");
  const resZ = classifyGesture(lastLms, "libras", { motion: zMotion });
  assert.equal(resZ.letter, "Z");
});

test("Numbers mode (0-5 in Libras)", () => {
  assert.equal(classifyGesture(makeHand({ thumb: "touchIndex" }), "libras", { mode: "numbers" }).letter, "0");
  assert.equal(classifyGesture(makeHand({ index: "extended" }), "libras", { mode: "numbers" }).letter, "1");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended" }), "libras", { mode: "numbers" }).letter, "2");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", ring: "extended" }), "libras", { mode: "numbers" }).letter, "3");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", ring: "extended", pinky: "extended" }), "libras", { mode: "numbers" }).letter, "4");
  assert.equal(classifyGesture(makeHand({ index: "extended", middle: "extended", ring: "extended", pinky: "extended", thumb: "extended" }), "libras", { mode: "numbers" }).letter, "5");
});

test("Common Words mode recognizes EU TE AMO and TUDO BEM", () => {
  const ily = makeHand({ thumb: "extended", index: "extended", pinky: "extended" });
  assert.equal(classifyGesture(ily, "libras", { mode: "words" }).letter, "EU TE AMO");
  assert.equal(classifyGesture(ily, "asl", { mode: "words" }).letter, "I LOVE YOU");

  const thumbsUp = makeHand({ thumb: "up" });
  assert.equal(classifyGesture(thumbsUp, "libras", { mode: "words" }).letter, "TUDO BEM");
});

test("Per-finger corrective coaching gives actionable feedback", () => {
  // User has fist closed, target is L (needs index & thumb extended)
  const fist = makeHand({});
  const tip = getGestureFeedback(fist, "L", "libras", "pt-BR");
  assert.match(tip, /indicador|polegar/i);
});

test("Authentic Libras geometry: F vs T (thumb outside vs inside folded index) and downward M vs N", () => {
  // F: middle, ring, pinky up; index folded; thumb outside index (farther from middleMcp)
  const fHand = makeHand({ index: "curled", middle: "extended", ring: "extended", pinky: "extended", thumb: "touchIndex" });
  fHand[4] = { x: fHand[6].x - 0.025, y: fHand[6].y, z: -0.02 }; // radial/outside of index PIP
  assert.equal(classifyGesture(fHand, "libras", { handedness: "Right" }).letter, "F");

  // T: middle, ring, pinky up; index folded; thumb tucked INSIDE toward middleMcp
  const tHand = makeHand({ index: "curled", middle: "extended", ring: "extended", pinky: "extended", thumb: "betweenIM" });
  tHand[4] = { x: (tHand[5].x + tHand[9].x) / 2, y: tHand[5].y - 0.01, z: -0.02 };
  assert.equal(classifyGesture(tHand, "libras", { handedness: "Right" }).letter, "T");

  // M (Libras): index, middle, ring straight pointing downward
  const mHand = makeHand({ index: "extended", middle: "extended", ring: "extended", pinky: "curled", thumb: "folded", spread: 0.0, rotation: Math.PI });
  assert.equal(classifyGesture(mHand, "libras", { handedness: "Right" }).letter, "M");

  // N (Libras): index, middle straight pointing downward (ring curled)
  const nHand = makeHand({ index: "extended", middle: "extended", ring: "curled", pinky: "curled", thumb: "folded", spread: 0.0, rotation: Math.PI });
  assert.equal(classifyGesture(nHand, "libras", { handedness: "Right" }).letter, "N");
});

test("Natural Libras L with upward-angled thumb and Ç wrist-pronation tremble", () => {
  // L with thumb angled ~40 deg upward-outward (real-world signing)
  const lHand = makeHand({ index: "extended", thumb: "extended", spread: 0.0 });
  lHand[3] = { x: lHand[2].x - 0.045, y: lHand[2].y - 0.032, z: -0.015 };
  lHand[4] = { x: lHand[2].x - 0.088, y: lHand[2].y - 0.068, z: -0.015 };
  assert.equal(classifyGesture(lHand, "libras", { handedness: "Right" }).letter, "L");

  // Ç wrist-tremble oscillation (palmNormal.x oscillating back and forth)
  const tracker = createTrajectoryTracker(30);
  const baseLms = makeHand({ index: "curved", middle: "curved", ring: "curved", pinky: "curved", thumb: "cOpen" });
  const baseFeatures = extractHandFeatures(baseLms, { handedness: "Right" });
  const normalSeq = [
    { x: 0.35, y: 0.03, z: -0.94 },
    { x: 0.85, y: 0.02, z: -0.52 },
    { x: 0.38, y: 0.04, z: -0.92 },
    { x: 0.82, y: 0.04, z: -0.57 },
    { x: 0.34, y: 0.05, z: -0.94 },
    { x: 0.80, y: 0.04, z: -0.60 }
  ];
  normalSeq.forEach((pn, i) => {
    tracker.push({ ...baseFeatures, palmNormal: pn }, 1000 + i * 200);
  });
  const motion = tracker.analyze();
  assert.equal(motion.isCedillaMotion, true, "Expected pronation-supination tremble to trigger isCedillaMotion");
});
