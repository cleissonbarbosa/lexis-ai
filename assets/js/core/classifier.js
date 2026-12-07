/**
 * Lexis AI — Scale- & Orientation-Invariant Hand Gesture Classifier
 * Supports:
 *  - Libras (A-Z + Ç, including dynamic trajectory detection for Ç, H, J, K, X, Z)
 *  - ASL (A-Z)
 *  - BSL (Two-hand vowel & baseline recognition)
 *  - Numbers Mode (0-9 for Libras & ASL)
 *  - Common Words / Expressions Mode
 *  - Optional Hands-Free Command Gestures
 *  - Per-finger corrective coaching for Practice Mode
 *  - Blending with lightweight client-side ML prototype classifier
 */

function dist3d(a, b) {
  return Math.hypot(
    (a.x || 0) - (b.x || 0),
    (a.y || 0) - (b.y || 0),
    (a.z || 0) - (b.z || 0)
  );
}

function vec(a, b) {
  return {
    x: (b.x || 0) - (a.x || 0),
    y: (b.y || 0) - (a.y || 0),
    z: (b.z || 0) - (a.z || 0)
  };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function angleBetweenVectors(v1, v2) {
  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const mag1 = Math.hypot(v1.x, v1.y, v1.z);
  const mag2 = Math.hypot(v2.x, v2.y, v2.z);
  if (mag1 < 1e-8 || mag2 < 1e-8) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot / (mag1 * mag2))));
}

function fingerJointAngle(mcp, pip, tip) {
  return angleBetweenVectors(vec(pip, mcp), vec(pip, tip));
}

/**
 * Orientation-invariant finger extension check.
 * Works whether the hand points up, sideways (P/G/H), or downward (Q/P-ASL).
 */
function isFingerExtended(wrist, mcp, pip, dip, tip, palmSize) {
  const pipAngle = fingerJointAngle(mcp, pip, dip);
  const dipAngle = fingerJointAngle(pip, dip, tip);
  const tipWrist = dist3d(tip, wrist);
  const pipWrist = dist3d(pip, wrist);
  const mcpTip = dist3d(tip, mcp);
  const mcpPip = dist3d(pip, mcp);

  const straightByAngle = pipAngle > 2.42 && dipAngle > 2.35;
  const extendedRadially = tipWrist > pipWrist * 1.14 && mcpTip > mcpPip * 1.45;
  const straightHorizontalOrDown = pipAngle > 2.60 && dipAngle > 2.55 && tipWrist > palmSize * 1.05 && mcpTip > mcpPip * 1.55;

  return (straightByAngle && extendedRadially) || straightHorizontalOrDown;
}

/**
 * Extracts scale-normalized, orientation-aware features from 21 hand landmarks.
 */
export function extractHandFeatures(lms, options = {}) {
  const { handedness = null } = options;

  const wrist = lms[0];
  const thumbCmc = lms[1], thumbMcp = lms[2], thumbIp = lms[3], thumbTip = lms[4];
  const indexMcp = lms[5], indexPip = lms[6], indexDip = lms[7], indexTip = lms[8];
  const middleMcp = lms[9], middlePip = lms[10], middleDip = lms[11], middleTip = lms[12];
  const ringMcp = lms[13], ringPip = lms[14], ringDip = lms[15], ringTip = lms[16];
  const pinkyMcp = lms[17], pinkyPip = lms[18], pinkyDip = lms[19], pinkyTip = lms[20];

  // Canonical hand scale reference — makes ALL thresholds distance-invariant!
  const rawPalmWidth = dist3d(indexMcp, pinkyMcp);
  const rawPalmLength = dist3d(wrist, middleMcp);
  const palmScale = Math.max(rawPalmWidth, rawPalmLength * 0.72, 1e-4);
  const norm = (d) => d / palmScale;

  // Handedness: prefer MediaPipe's real classification, fallback to palm geometry
  let isRightHand;
  if (handedness === "Right" || handedness === "Left") {
    isRightHand = handedness === "Right";
  } else {
    isRightHand = indexMcp.x < pinkyMcp.x;
  }

  // Palm normal (for detecting palm rotation in H vs K and palm-facing direction)
  const vWristIndex = vec(wrist, indexMcp);
  const vWristPinky = vec(wrist, pinkyMcp);
  const palmNormal = cross(vWristIndex, vWristPinky);
  const normalMag = Math.hypot(palmNormal.x, palmNormal.y, palmNormal.z) || 1;
  palmNormal.x /= normalMag;
  palmNormal.y /= normalMag;
  palmNormal.z /= normalMag;

  // Orientation-invariant finger extension
  const indexExtended = isFingerExtended(wrist, indexMcp, indexPip, indexDip, indexTip, rawPalmLength);
  const middleExtended = isFingerExtended(wrist, middleMcp, middlePip, middleDip, middleTip, rawPalmLength);
  const ringExtended = isFingerExtended(wrist, ringMcp, ringPip, ringDip, ringTip, rawPalmLength);
  const pinkyExtended = isFingerExtended(wrist, pinkyMcp, pinkyPip, pinkyDip, pinkyTip, rawPalmLength);

  // Thumb extension (scale-normalized & handedness-aware)
  const thumbCurl = fingerJointAngle(thumbCmc, thumbMcp, thumbTip);
  const thumbIpAngle = fingerJointAngle(thumbMcp, thumbIp, thumbTip);
  const thumbDistFromPalm = norm(dist3d(thumbTip, middleMcp));
  const thumbDistFromIndexMcp = norm(dist3d(thumbTip, indexMcp));
  const thumbDistFromPinkyMcp = norm(dist3d(thumbTip, pinkyMcp));
  const thumbOutward = thumbDistFromIndexMcp > 0.52 && thumbDistFromPinkyMcp > 1.05;
  const thumbExtended = thumbCurl > 2.25 && thumbIpAngle > 2.1 && (thumbOutward || thumbDistFromPalm > 0.95);

  // Finger joint angles (radians: ~PI = straight, < 1.8 = curled)
  const indexCurl = fingerJointAngle(indexMcp, indexPip, indexTip);
  const middleCurl = fingerJointAngle(middleMcp, middlePip, middleTip);
  const ringCurl = fingerJointAngle(ringMcp, ringPip, ringTip);
  const pinkyCurl = fingerJointAngle(pinkyMcp, pinkyPip, pinkyTip);
  const indexDipAngle = fingerJointAngle(indexPip, indexDip, indexTip);

  // Hooked index (X in Libras/ASL): PIP raised relative to curled middle/ring, DIP bent into a hook
  const indexHooked = !indexExtended
    && indexCurl > 1.0 && indexCurl < 2.55
    && indexDipAngle < 2.25
    && norm(dist3d(indexPip, wrist)) > norm(dist3d(indexMcp, wrist)) * 1.05;

  // Scale-normalized pairwise distances (ratios relative to palmScale)
  const thumbIndex = norm(dist3d(thumbTip, indexTip));
  const thumbMiddle = norm(dist3d(thumbTip, middleTip));
  const thumbRing = norm(dist3d(thumbTip, ringTip));
  const thumbPinky = norm(dist3d(thumbTip, pinkyTip));
  const indexMiddle = norm(dist3d(indexTip, middleTip));
  const middleRing = norm(dist3d(middleTip, ringTip));
  const ringPinky = norm(dist3d(ringTip, pinkyTip));
  const thumbPalm = norm(dist3d(thumbTip, middleMcp));
  const thumbToIndexMcp = norm(dist3d(thumbTip, indexMcp));
  const thumbToIndexPip = norm(dist3d(thumbTip, indexPip));
  const thumbToMiddlePip = norm(dist3d(thumbTip, middlePip));
  const indexTipToPalm = norm(dist3d(indexTip, wrist));
  const thumbTipToWrist = norm(dist3d(thumbTip, wrist));

  // Directional vectors & normalized downward reach (orientation-aware for M, N, P, Q)
  const indexDir = vec(indexMcp, indexTip);
  const indexLen = Math.hypot(indexDir.x, indexDir.y) || 1e-4;
  const indexPointingSideways = Math.abs(indexDir.x) / indexLen > 0.72 && Math.abs(indexDir.y) / indexLen < 0.65;
  const indexPointingDown = indexDir.y / indexLen > 0.62;
  const indexPointingUp = indexDir.y / indexLen < -0.58;
  const indexDy = indexDir.y / palmScale;

  const middleDir = vec(middleMcp, middleTip);
  const middleLen = Math.hypot(middleDir.x, middleDir.y) || 1e-4;
  const middlePointingSideways = Math.abs(middleDir.x) / middleLen > 0.72 && Math.abs(middleDir.y) / middleLen < 0.65;
  const middlePointingDown = middleDir.y / middleLen > 0.62;
  const middleDy = middleDir.y / palmScale;

  const ringDir = vec(ringMcp, ringTip);
  const ringLen = Math.hypot(ringDir.x, ringDir.y) || 1e-4;
  const ringPointingDown = ringDir.y / ringLen > 0.62;
  const ringDy = ringDir.y / palmScale;

  const pinkyDir = vec(pinkyMcp, pinkyTip);
  const pinkyDy = pinkyDir.y / palmScale;

  const thumbDir = vec(thumbMcp, thumbTip);
  const thumbLen = Math.hypot(thumbDir.x, thumbDir.y) || 1e-4;
  const thumbPointingUp = thumbDir.y / thumbLen < -0.58;
  const thumbPointingSideways = Math.abs(thumbDir.x) / thumbLen > 0.68;
  const thumbPointingDown = thumbDir.y / thumbLen > 0.55;

  // Thumb positioned between index and middle fingers (scale-normalized)
  const minIMX = Math.min(indexMcp.x, middleMcp.x);
  const maxIMX = Math.max(indexMcp.x, middleMcp.x);
  const thumbBetweenX = thumbTip.x >= minIMX - palmScale * 0.15 && thumbTip.x <= maxIMX + palmScale * 0.15;
  const thumbBetweenY = thumbTip.y >= Math.min(indexPip.y, middlePip.y) - palmScale * 0.25
    && thumbTip.y <= Math.max(indexMcp.y, middleMcp.y) + palmScale * 0.25;
  const thumbBetweenIndexMiddle = thumbBetweenX && thumbBetweenY && thumbToIndexPip < 0.68 && thumbToMiddlePip < 0.72;

  const thumbTouchingIndex = thumbIndex < 0.44;
  const thumbTouchingMiddle = thumbMiddle < 0.46;
  const thumbTouchingRing = thumbRing < 0.46;
  const thumbTouchingPinky = thumbPinky < 0.48;

  // Crossed fingers detection for R (index & middle tips swapped horizontally relative to MCPs)
  const mcpOrder = Math.sign(indexMcp.x - middleMcp.x);
  const tipOrder = Math.sign(indexTip.x - middleTip.x);
  const indexMiddleCrossed = (mcpOrder !== 0 && tipOrder !== 0 && mcpOrder !== tipOrder) || indexMiddle < 0.13;

  // Thumb position relative to knuckles (S posture vs tucked)
  const minKnuckleY = Math.min(indexMcp.y, middleMcp.y, ringMcp.y, pinkyMcp.y);
  const thumbAboveKnuckles = thumbTip.y < minKnuckleY + palmScale * 0.12;
  const thumbBelowPips = thumbTip.y > Math.min(indexPip.y, middlePip.y);

  // Fingers tight vs spread (normalized)
  const fingersTight = indexMiddle < 0.42 && middleRing < 0.42 && ringPinky < 0.45;
  const extCount = [thumbExtended, indexExtended, middleExtended, ringExtended, pinkyExtended].filter(Boolean).length;

  // Framing quality metrics (for camera framing guide)
  const handCenterX = (wrist.x + middleMcp.x) / 2;
  const handCenterY = (wrist.y + middleMcp.y) / 2;

  return {
    thumb: {
      extended: thumbExtended,
      curl: thumbCurl,
      tip: thumbTip,
      mcp: thumbMcp,
      ip: thumbIp,
      pointingUp: thumbPointingUp,
      pointingSideways: thumbPointingSideways,
      pointingDown: thumbPointingDown
    },
    index: {
      extended: indexExtended,
      curl: indexCurl,
      tip: indexTip,
      pip: indexPip,
      dip: indexDip,
      mcp: indexMcp,
      hooked: indexHooked,
      dipAngle: indexDipAngle,
      pointingSideways: indexPointingSideways,
      pointingDown: indexPointingDown,
      pointingUp: indexPointingUp,
      dy: indexDy
    },
    middle: {
      extended: middleExtended,
      curl: middleCurl,
      tip: middleTip,
      pip: middlePip,
      mcp: middleMcp,
      pointingSideways: middlePointingSideways,
      pointingDown: middlePointingDown,
      dy: middleDy
    },
    ring: { extended: ringExtended, curl: ringCurl, tip: ringTip, mcp: ringMcp, pip: ringPip, pointingDown: ringPointingDown, dy: ringDy },
    pinky: { extended: pinkyExtended, curl: pinkyCurl, tip: pinkyTip, mcp: pinkyMcp, pip: pinkyPip, dy: pinkyDy },
    distances: {
      thumbIndex,
      thumbMiddle,
      thumbRing,
      thumbPinky,
      indexMiddle,
      middleRing,
      ringPinky,
      thumbPalm,
      thumbToIndexMcp,
      thumbToIndexPip,
      thumbToMiddlePip,
      indexTipToPalm,
      thumbTipToWrist,
      palmWidth: rawPalmWidth,
      palmScale
    },
    thumbBetweenIndexMiddle,
    thumbTouchingIndex,
    thumbTouchingMiddle,
    thumbTouchingRing,
    thumbTouchingPinky,
    indexMiddleCrossed,
    thumbAboveKnuckles,
    thumbBelowPips,
    thumbPointingUp,
    fingersTight,
    extCount,
    isRightHand,
    palmNormal,
    handCenter: { x: handCenterX, y: handCenterY },
    wrist,
    landmarks: lms
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Temporal Trajectory Tracker for Dynamic Signs (Ç, H, J, K, X, Z + Words)
// ─────────────────────────────────────────────────────────────────────────────
export function createTrajectoryTracker(maxFrames = 30) {
  let history = [];

  function push(features, timestamp = Date.now()) {
    if (!features) {
      return;
    }
    history.push({
      ts: timestamp,
      indexTip: { ...features.index.tip },
      pinkyTip: { ...features.pinky.tip },
      wrist: { ...features.wrist },
      palmNormal: { ...features.palmNormal },
      palmScale: features.distances.palmScale
    });

    // Keep recent 2.0s window and cap by maxFrames
    const cutoff = timestamp - 2000;
    while (history.length > maxFrames || (history.length > 0 && history[0].ts < cutoff)) {
      history.shift();
    }
  }

  function reset() {
    history = [];
  }

  function analyze() {
    if (history.length < 5) {
      return {
        frames: history.length,
        dxIndex: 0, dyIndex: 0,
        dxPinky: 0, dyPinky: 0,
        dxWrist: 0, dyWrist: 0,
        dzWrist: 0,
        indexReversalsX: 0,
        wristReversalsX: 0,
        wristReversalsY: 0,
        palmRotationDelta: 0,
        isJMotion: false,
        isZMotion: false,
        isCedillaMotion: false,
        isHRotation: false,
        isKUpward: false,
        isXPull: false,
        isWave: false,
        isNod: false,
        isIndexShake: false,
        isForwardSweep: false,
        isCircular: false,
        trail: []
      };
    }

    const first = history[0];
    const last = history[history.length - 1];
    const scale = Math.max(last.palmScale, 1e-4);

    const dxIndex = (last.indexTip.x - first.indexTip.x) / scale;
    const dyIndex = (last.indexTip.y - first.indexTip.y) / scale;
    const dxPinky = (last.pinkyTip.x - first.pinkyTip.x) / scale;
    const dyPinky = (last.pinkyTip.y - first.pinkyTip.y) / scale;
    const dxWrist = (last.wrist.x - first.wrist.x) / scale;
    const dyWrist = (last.wrist.y - first.wrist.y) / scale;
    const dzWrist = ((last.wrist.z || 0) - (first.wrist.z || 0)) / scale;

    // Count horizontal/vertical direction reversals (zig-zag, wave, shake, cedilla)
    let indexReversalsX = 0;
    let wristReversalsX = 0;
    let wristReversalsY = 0;
    let palmRotReversals = 0;
    let lastDirIndexX = 0;
    let lastDirWristX = 0;
    let lastDirWristY = 0;
    let lastDirNormalX = 0;
    let totalIndexPathX = 0;
    let totalWristPathX = 0;
    let totalPalmRotPath = 0;
    let minPinkyY = Infinity;
    let maxPinkyY = -Infinity;
    let maxPinkyYIdx = 0;
    let maxPalmRotFromFirst = 0;

    for (let i = 1; i < history.length; i++) {
      const prev = history[i - 1];
      const curr = history[i];

      const stepIdxX = (curr.indexTip.x - prev.indexTip.x) / scale;
      if (Math.abs(stepIdxX) > 0.08) {
        totalIndexPathX += Math.abs(stepIdxX);
        const dir = Math.sign(stepIdxX);
        if (lastDirIndexX !== 0 && dir !== lastDirIndexX) indexReversalsX++;
        lastDirIndexX = dir;
      }

      const stepWx = (curr.wrist.x - prev.wrist.x) / scale;
      if (Math.abs(stepWx) > 0.07) {
        totalWristPathX += Math.abs(stepWx);
        const dir = Math.sign(stepWx);
        if (lastDirWristX !== 0 && dir !== lastDirWristX) wristReversalsX++;
        lastDirWristX = dir;
      }

      const stepWy = (curr.wrist.y - prev.wrist.y) / scale;
      if (Math.abs(stepWy) > 0.06) {
        const dir = Math.sign(stepWy);
        if (lastDirWristY !== 0 && dir !== lastDirWristY) wristReversalsY++;
        lastDirWristY = dir;
      }

      // Track pronation/supination wrist tremble (crucial for Libras Ç!)
      const stepDot = Math.max(
        -1,
        Math.min(
          1,
          prev.palmNormal.x * curr.palmNormal.x +
          prev.palmNormal.y * curr.palmNormal.y +
          prev.palmNormal.z * curr.palmNormal.z
        )
      );
      totalPalmRotPath += Math.acos(stepDot);
      const stepNx = curr.palmNormal.x - prev.palmNormal.x;
      if (Math.abs(stepNx) > 0.14) {
        const dir = Math.sign(stepNx);
        if (lastDirNormalX !== 0 && dir !== lastDirNormalX) palmRotReversals++;
        lastDirNormalX = dir;
      }

      const fromFirstDot = Math.max(
        -1,
        Math.min(
          1,
          first.palmNormal.x * curr.palmNormal.x +
          first.palmNormal.y * curr.palmNormal.y +
          first.palmNormal.z * curr.palmNormal.z
        )
      );
      const rotFromFirst = Math.acos(fromFirstDot);
      if (rotFromFirst > maxPalmRotFromFirst) maxPalmRotFromFirst = rotFromFirst;

      if (curr.pinkyTip.y < minPinkyY) minPinkyY = curr.pinkyTip.y;
      if (curr.pinkyTip.y > maxPinkyY) {
        maxPinkyY = curr.pinkyTip.y;
        maxPinkyYIdx = i;
      }
    }

    // Palm normal rotation delta (for H & J)
    const dotN = Math.max(
      -1,
      Math.min(
        1,
        first.palmNormal.x * last.palmNormal.x +
        first.palmNormal.y * last.palmNormal.y +
        first.palmNormal.z * last.palmNormal.z
      )
    );
    const palmRotationDelta = Math.max(Math.acos(dotN), maxPalmRotFromFirst);

    // Specific dynamic motion signatures
    // J: pinky moves down then curves sideways/upward OR rotates wrist sharply while tracing hook
    const pinkyDrop = (maxPinkyY - first.pinkyTip.y) / scale;
    const pinkySpanY = (maxPinkyY - minPinkyY) / scale;
    const pinkyCurveAfterDrop = maxPinkyYIdx > 1 && maxPinkyYIdx < history.length - 1
      && (Math.abs(last.pinkyTip.x - history[maxPinkyYIdx].pinkyTip.x) / scale > 0.25
        || (maxPinkyY - last.pinkyTip.y) / scale > 0.12);
    const isJMotion = (pinkyDrop > 0.42 && (Math.abs(dxPinky) > 0.30 || pinkyCurveAfterDrop))
      || (dyPinky > 0.55 && Math.abs(dxPinky) > 0.35)
      || (palmRotationDelta > 0.65 && pinkySpanY > 0.35);

    // Z: index zig-zags horizontally while descending
    const isZMotion = (indexReversalsX >= 2 && totalIndexPathX > 0.90 && dyIndex > 0.18)
      || (indexReversalsX >= 1 && totalIndexPathX > 1.25 && dyIndex > 0.35);

    // Ç: C handshape with quick lateral shake, wrist pronation-supination tremble, OR downward drop
    const isCedillaMotion = (wristReversalsX >= 2 && totalWristPathX > 0.55)
      || (palmRotReversals >= 1 && totalPalmRotPath > 0.55)
      || (totalPalmRotPath > 0.95)
      || (dyWrist > 0.55 && Math.abs(dxWrist) < 0.45);

    // H: clear wrist rotation without big upward thrust
    const isHRotation = palmRotationDelta > 0.42 && dyWrist > -0.45;

    // K: clear upward lift of wrist/hand without wrist rotation
    const isKUpward = dyWrist < -0.45 || (dyWrist < -0.10 && palmRotationDelta < 0.30);

    // X: pulling backward (positive z or horizontal retract)
    const isXPull = dzWrist > 0.25 || Math.abs(dxWrist) > 0.45;

    // Word motions
    const isWave = wristReversalsX >= 2 && totalWristPathX > 0.9;
    const isNod = wristReversalsY >= 2;
    const isIndexShake = indexReversalsX >= 2 && Math.abs(dyIndex) < 0.35;
    const isForwardSweep = dyWrist > 0.45 && dzWrist < -0.15;
    const isCircular = wristReversalsX >= 1 && wristReversalsY >= 1 && totalWristPathX > 0.7;

    return {
      frames: history.length,
      dxIndex, dyIndex,
      dxPinky, dyPinky,
      dxWrist, dyWrist,
      dzWrist,
      indexReversalsX,
      wristReversalsX,
      wristReversalsY,
      palmRotationDelta,
      isJMotion,
      isZMotion,
      isCedillaMotion,
      isHRotation,
      isKUpward,
      isXPull,
      isWave,
      isNod,
      isIndexShake,
      isForwardSweep,
      isCircular,
      trail: history.map((h) => ({ x: h.indexTip.x, y: h.indexTip.y }))
    };
  }

  return { push, reset, analyze, getLength: () => history.length };
}

// ─────────────────────────────────────────────────────────────────────────────
// Libras Alphabet Classifier (Scale- & Orientation-Normalized + Dynamic)
// ─────────────────────────────────────────────────────────────────────────────
function classifyLibras(f, motion = null) {
  const results = [];
  const add = (letter, conf) => results.push({ letter, conf: Math.min(0.98, Math.max(0.1, conf)) });

  const noFingersUp = !f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const twoFingersUp = f.index.extended && f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const threeFingersUp = f.index.extended && f.middle.extended && f.ring.extended && !f.pinky.extended;
  const fourFingersUp = f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended;
  const onlyIndex = f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const onlyPinky = !f.index.extended && !f.middle.extended && !f.ring.extended && f.pinky.extended;

  const avgFourCurl = (f.index.curl + f.middle.curl + f.ring.curl + f.pinky.curl) / 4;
  const isCProfileArc = !f.thumb.extended
    && !f.thumbTouchingIndex
    && f.distances.thumbIndex > 0.65 && f.distances.thumbIndex < 1.65
    && f.distances.thumbPalm > 0.58
    && Math.abs(f.distances.thumbIndex - f.distances.thumbMiddle) < 0.22
    && f.distances.indexMiddle < 0.26 && f.distances.middleRing < 0.26
    && avgFourCurl > 1.55 && avgFourCurl < 2.72
    && f.middle.curl > 1.45 && f.ring.curl > 1.45;

  const indexFoldedForFT = !f.index.extended
    || (f.distances.thumbIndex < 0.40 && f.distances.indexMiddle > 0.85 && f.index.dy > f.middle.dy + 0.55);

  // ── B ──────────────────────────────────────────────────────────────
  // 4 dedos retos e estendidos com polegar dobrado na palma (diferente do arco em C/Ç e do F)
  if (fourFingersUp && !f.thumb.extended && !isCProfileArc && !indexFoldedForFT && avgFourCurl > 2.70 && f.distances.thumbPalm < 0.65) {
    add("B", f.fingersTight ? 0.94 : 0.82);
  } else if (fourFingersUp && f.thumb.extended && f.fingersTight && !indexFoldedForFT && avgFourCurl > 2.75) {
    add("B", 0.64);
  }

  // ── C / Ç ──────────────────────────────────────────────────────────
  {
    const noFullyExtended = !f.index.extended && !f.middle.extended;
    const thumbIndexOk = f.distances.thumbIndex > 0.55 && f.distances.thumbIndex < 1.85;
    const indexCurlOk = f.index.curl > 1.20 && f.index.curl < 2.65;
    const middleCurlOk = f.middle.curl > 1.25 && f.middle.curl < 2.65;
    const notO = !f.thumbTouchingIndex;
    const notA = !(f.thumb.extended && f.thumbAboveKnuckles && f.index.curl < 1.1);
    const classicC = noFullyExtended && thumbIndexOk && indexCurlOk && middleCurlOk && notO && notA && f.extCount <= 1;
    if (isCProfileArc || classicC) {
      if (motion?.isCedillaMotion) {
        add("Ç", 0.92);
        add("C", 0.72);
      } else {
        add("C", 0.87);
        add("Ç", 0.70);
      }
    }
  }

  // ── D / Z ──────────────────────────────────────────────────────────
  const indexActiveForZ = !f.middle.extended && !f.ring.extended && !f.pinky.extended && !f.thumb.extended
    && (f.index.extended || (f.index.curl > 2.0 && f.distances.indexMiddle > 0.55));
  if (motion?.isZMotion && indexActiveForZ && !f.index.pointingDown) {
    add("Z", 0.94);
    add("D", 0.60);
  } else if (onlyIndex && !f.index.pointingDown && !f.index.pointingSideways && !f.thumb.extended) {
    const looksLikeG = f.thumb.curl > 2.45 && f.thumb.pointingUp
      && f.distances.thumbToIndexPip < 0.64 && f.distances.thumbMiddle > 0.70;
    if (!looksLikeG) {
      if (f.thumbTouchingMiddle || f.distances.thumbMiddle < 0.55) add("D", 0.90);
      else if (f.distances.thumbIndex < 0.75) add("D", 0.79);
      else add("D", 0.71);
      add("Z", 0.52);
    }
  }

  // ── F / T (Libras) ─────────────────────────────────────────────────
  // Em Libras, tanto F quanto T têm médio, anelar e mindinho estendidos e indicador dobrado:
  //  - F: polegar encostado no LADO EXTERNO do indicador (mais afastado do centro da palma)
  //  - T: polegar enfiado pelo LADO INTERNO do indicador (próximo ao middleMcp / entre indicador e médio)
  if (f.middle.extended && f.ring.extended && f.pinky.extended && indexFoldedForFT) {
    const thumbNearIndexSide = f.distances.thumbToIndexPip < 0.75 || f.distances.thumbToIndexMcp < 0.82 || f.distances.thumbIndex < 0.85;
    if (thumbNearIndexSide) {
      const thumbInside = f.distances.thumbPalm < 0.43 || (f.thumbBetweenIndexMiddle && f.distances.thumbToIndexMcp < 0.42);
      if (thumbInside) {
        add("T", 0.92);
        add("F", 0.65);
      } else {
        add("F", 0.93);
        add("T", 0.62);
      }
    }
  }

  // ── G ──────────────────────────────────────────────────────────────
  // Em Libras: indicador para cima e polegar reto apontando para cima, colado ao lado do indicador (diferente de L e D)
  if (onlyIndex && !f.index.pointingDown && !f.index.pointingSideways) {
    const thumbParallelUp = f.thumb.curl > 2.45 && f.thumb.pointingUp
      && f.distances.thumbToIndexPip < 0.66
      && f.distances.thumbMiddle > 0.68
      && f.distances.thumbIndex < 1.40;
    if (thumbParallelUp || (f.thumb.extended && f.thumb.pointingUp && !f.thumb.pointingSideways && f.distances.thumbIndex < 1.25)) {
      add("G", 0.90);
    }
  }

  // ── H / K ──────────────────────────────────────────────────────────
  // Mesma postura base em V com polegar encaixado entre indicador e médio (polegar pode não disparar thumb.extended).
  // H gira o pulso (palmRotationDelta / palma lateral); K mantém a palma frontal e sobe levemente.
  const hasHKThumb = f.thumbBetweenIndexMiddle
    || f.distances.thumbToMiddlePip < 0.36
    || (f.thumb.extended && f.distances.indexMiddle > 0.38);
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && hasHKThumb) {
    const palmRotatedSideways = Math.abs(f.palmNormal.x) > 0.55;
    const middleTiltedForward = Math.abs(f.index.dy) - Math.abs(f.middle.dy) > 0.42;
    if (motion?.isHRotation || palmRotatedSideways) {
      add("H", 0.93);
      add("K", 0.72);
    } else if (motion?.isKUpward || middleTiltedForward) {
      add("K", motion?.isKUpward ? 0.92 : 0.88);
      add("H", 0.76);
    } else {
      add("H", 0.84);
      add("K", 0.80);
    }
  }

  // ── I / J ──────────────────────────────────────────────────────────
  if (onlyPinky && !f.thumb.extended) {
    if (motion?.isJMotion) {
      add("J", 0.92);
      add("I", 0.68);
    } else {
      const pinkyStraight = f.pinky.curl > 2.4;
      add("I", pinkyStraight ? 0.92 : 0.70);
      add("J", 0.52);
    }
  }

  // ── L ──────────────────────────────────────────────────────────────
  // Indicador para cima, polegar aberto para o lado (mesmo levemente inclinado para cima)
  if (onlyIndex && f.thumb.extended && !f.index.pointingSideways && !f.index.pointingDown) {
    const thumbSplayedOut = f.distances.thumbToIndexPip > 0.68 || f.thumb.pointingSideways;
    if (f.distances.thumbIndex > 0.78 && thumbSplayedOut) {
      add("L", 0.92);
    }
  }

  // ── M / N (Libras autêntica: dedos retos apontando para BAIXO) ────
  // Em Libras: M = 3 dedos (indicador, médio, anelar) para baixo; N = 2 dedos (indicador, médio) para baixo.
  const downCluster = !f.thumb.extended
    && !f.pinky.extended
    && f.index.pointingDown && f.middle.pointingDown
    && f.index.curl > 2.50 && f.middle.curl > 2.50
    && f.index.dy > 0.55 && f.middle.dy > 0.70
    && f.distances.indexMiddle < 0.60;
  if (downCluster) {
    const ringReachesDown = (f.ring.extended && f.ring.pointingDown)
      || (f.ring.dy >= f.index.dy + 0.04 && f.ring.dy > 0.75);
    if (ringReachesDown) {
      add("M", 0.91);
      add("N", 0.66);
    } else {
      add("N", 0.90);
      add("M", 0.65);
    }
  }

  // ── O ──────────────────────────────────────────────────────────────
  if (!f.index.extended && !f.middle.extended && !f.ring.extended && !downCluster
    && f.thumbTouchingIndex && f.distances.thumbPalm > 0.45 && !f.thumb.extended) {
    add("O", 0.90);
  }

  // ── P ──────────────────────────────────────────────────────────────
  // Em Libras: indicador horizontal para o lado e médio para baixo/horizontal com polegar encostado na falange do médio
  const librasSideP = f.index.extended && f.index.pointingSideways && !f.ring.extended && !f.pinky.extended
    && f.middle.pointingDown && f.middle.curl > 2.15 && f.distances.thumbToMiddlePip < 0.45;
  if ((twoFingersUp && f.index.pointingSideways && (f.thumb.extended || f.thumbBetweenIndexMiddle)) || librasSideP) {
    add("P", 0.90);
  }

  // ── Q ──────────────────────────────────────────────────────────────
  // Em Libras: apenas indicador apontando para BAIXO (distinto de M/N onde médio acompanha junto para baixo)
  if (onlyIndex && f.index.pointingDown && !downCluster) {
    add("Q", f.thumb.extended || f.thumb.pointingDown ? 0.89 : 0.80);
  }

  // ── R ──────────────────────────────────────────────────────────────
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && f.indexMiddleCrossed
    && !f.thumb.extended && !hasHKThumb && !motion?.isHRotation) {
    add("R", 0.91);
  }

  // ── U ──────────────────────────────────────────────────────────────
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && !f.thumb.extended
    && !f.indexMiddleCrossed && !hasHKThumb) {
    if (f.distances.indexMiddle < 0.40) {
      add("U", 0.89);
    }
  }

  // ── V ──────────────────────────────────────────────────────────────
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && !f.thumb.extended
    && !f.indexMiddleCrossed && !hasHKThumb) {
    if (f.distances.indexMiddle >= 0.40) {
      add("V", 0.90);
    }
  }

  // ── W ──────────────────────────────────────────────────────────────
  if (threeFingersUp && !f.index.pointingDown) {
    const spread = f.distances.indexMiddle > 0.28 && f.distances.middleRing > 0.28;
    add("W", spread ? 0.90 : 0.78);
  }

  // ── X ──────────────────────────────────────────────────────────────
  const indexRaisedOverMiddle = f.index.dy < f.middle.dy - 0.15;
  if (f.index.hooked && !f.middle.extended && !f.ring.extended && !f.pinky.extended
    && !f.thumb.extended && indexRaisedOverMiddle) {
    add("X", motion?.isXPull ? 0.92 : 0.86);
  }

  // ── Y ──────────────────────────────────────────────────────────────
  if (f.thumb.extended && onlyPinky) {
    add("Y", 0.93);
  }

  // ── Punho fechado: A / E / S (+ fallback fechado para M / N / T) ──
  if (noFingersUp && !downCluster) {
    // A: punho fechado, polegar estendido ao lado do indicador
    if (f.thumb.extended && !f.thumbBetweenIndexMiddle) {
      add("A", f.distances.thumbPalm > 0.55 ? 0.90 : 0.78);
    }

    if (!f.thumb.extended) {
      const ti = f.distances.thumbIndex;
      const tm = f.distances.thumbMiddle;
      const tr = f.distances.thumbRing;

      // S: punho bem fechado (dedos totalmente enrolados) com polegar cruzado na frente dos dedos
      const tightFist = f.index.curl < 0.75 && f.middle.curl < 0.60 && f.ring.curl < 0.55;
      if (tightFist && (f.thumbAboveKnuckles || f.distances.thumbPalm < 0.45)) {
        add("S", 0.90);
      } else if (!f.thumbBetweenIndexMiddle && f.thumbAboveKnuckles && ti >= 0.40 && f.distances.thumbPalm < 1.15) {
        add("S", 0.87);
      } else if (!f.thumbBetweenIndexMiddle && ti >= 0.48 && tm >= 0.50 && f.distances.thumbPalm < 0.95 && f.middle.curl < 0.85) {
        add("S", 0.76);
      }

      // E: dedos curvados em garra sobre a palma (curl intermediário, mais aberto que S e mais fechado que C; distinto de O onde polegar toca indicador)
      const clawCurledE = !f.thumbTouchingIndex
        && f.index.curl >= 0.65 && f.index.curl < 1.50
        && f.middle.curl >= 0.45 && f.middle.curl < 1.25
        && f.ring.curl < 1.15
        && !f.thumbAboveKnuckles
        && tm < 0.75 && tr < 0.75;
      if (clawCurledE || (!f.thumbTouchingIndex && !f.thumbBetweenIndexMiddle && ti < 0.48 && tm < 0.58 && tr < 0.80 && f.middle.curl >= 0.55)) {
        add("E", 0.88);
      }

      // Fallback fechado para M / N (estilo alternativo / ASL) quando não é punho S nem garra E
      if (!tightFist && !clawCurledE && !f.thumbBetweenIndexMiddle && f.thumbBelowPips) {
        if (tm < 0.78 && tr < 0.95 && ti < 0.85) add("M", 0.78);
        if (tm < 0.78 && tr >= 0.80 && ti < 0.85) add("N", 0.74);
      }
    }
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// ASL / Generic Alphabet Classifier (Scale- & Orientation-Normalized + Dynamic)
// ─────────────────────────────────────────────────────────────────────────────
function classifyASL(f, motion = null) {
  const results = [];
  const add = (letter, conf) => results.push({ letter, conf: Math.min(0.98, Math.max(0.1, conf)) });

  const noFingersUp = !f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const twoFingersUp = f.index.extended && f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const threeFingersUp = f.index.extended && f.middle.extended && f.ring.extended && !f.pinky.extended;
  const fourFingersUp = f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended;
  const onlyIndex = f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const onlyPinky = !f.index.extended && !f.middle.extended && !f.ring.extended && f.pinky.extended;

  if (fourFingersUp && !f.thumb.extended) add("B", f.fingersTight ? 0.93 : 0.82);

  // C
  if (!f.index.extended && !f.middle.extended && f.distances.thumbIndex > 0.55 && f.distances.thumbIndex < 1.85
      && f.index.curl > 0.65 && f.index.curl < 2.55 && !f.thumbTouchingIndex && f.extCount <= 1) {
    add("C", 0.84);
  }

  // D / Z
  if (onlyIndex && !f.index.pointingSideways && !f.index.pointingDown && !f.thumb.extended) {
    if (motion?.isZMotion) {
      add("Z", 0.92);
      add("D", 0.62);
    } else {
      add("D", f.thumbTouchingMiddle || f.distances.thumbMiddle < 0.55 ? 0.90 : 0.76);
      add("Z", 0.52);
    }
  }

  // F (ASL: thumb & index form circle, other 3 extended)
  if (f.middle.extended && f.ring.extended && f.pinky.extended && !f.index.extended) {
    if (f.thumbTouchingIndex || f.distances.thumbIndex < 0.52) add("F", 0.92);
    else if (f.distances.thumbIndex < 0.75) add("F", 0.81);
  }

  // G (ASL: index and thumb pointing sideways)
  if (onlyIndex && f.index.pointingSideways && f.thumb.extended && !f.index.pointingDown) {
    add("G", 0.87);
  }

  // H (ASL: index and middle pointing sideways)
  if (twoFingersUp && f.index.pointingSideways && f.middle.pointingSideways) {
    add("H", 0.89);
  }

  // I / J
  if (onlyPinky && !f.thumb.extended) {
    if (motion?.isJMotion) {
      add("J", 0.92);
      add("I", 0.68);
    } else {
      add("I", 0.91);
      add("J", 0.52);
    }
  }

  // K (ASL: index & middle V up, thumb between)
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && f.thumb.extended) {
    if (f.thumbBetweenIndexMiddle || f.distances.indexMiddle > 0.38) add("K", 0.86);
  }

  // L
  if (onlyIndex && f.thumb.extended && !f.index.pointingSideways && !f.index.pointingDown) {
    if (f.distances.thumbIndex > 0.75) add("L", 0.91);
  }

  // O
  if ((noFingersUp || f.extCount <= 1) && f.thumbTouchingIndex && f.distances.thumbPalm > 0.30 && !f.thumb.extended) {
    add("O", 0.86);
  }

  // P (ASL: like K pointing downward)
  if (twoFingersUp && f.index.pointingDown) add("P", 0.86);

  // Q (ASL: like G pointing downward)
  if (onlyIndex && f.index.pointingDown && f.thumb.extended) add("Q", 0.87);

  // R
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && f.indexMiddleCrossed && !f.thumb.extended) {
    add("R", 0.88);
  }

  // U / V
  if (twoFingersUp && !f.index.pointingSideways && !f.index.pointingDown && !f.thumb.extended && !f.indexMiddleCrossed) {
    if (f.distances.indexMiddle < 0.42) add("U", 0.87);
    else add("V", 0.89);
  }

  // W
  if (threeFingersUp && !f.index.pointingDown) {
    add("W", f.distances.indexMiddle > 0.28 && f.distances.middleRing > 0.28 ? 0.90 : 0.78);
  }

  // X
  if (f.index.hooked && !f.middle.extended && !f.ring.extended && !f.pinky.extended) {
    add("X", 0.84);
  }

  // Y
  if (f.thumb.extended && onlyPinky) add("Y", 0.92);

  // Closed fist cluster: A, E, M, N, S, T (ASL T = thumb between index & middle)
  if (noFingersUp) {
    if (f.thumbBetweenIndexMiddle) add("T", 0.88);
    if (f.thumb.extended && !f.thumbBetweenIndexMiddle) add("A", f.distances.thumbPalm > 0.55 ? 0.90 : 0.78);

    if (!f.thumb.extended && !f.thumbBetweenIndexMiddle) {
      const ti = f.distances.thumbIndex;
      const tm = f.distances.thumbMiddle;
      const tr = f.distances.thumbRing;
      if (ti < 0.48 && tm < 0.58 && tr < 0.80) add("E", 0.86);
      if (tm < 0.78 && tr < 0.95 && ti < 0.85) add("M", 0.79);
      if (tm < 0.78 && tr >= 0.80 && ti < 0.85) add("N", 0.74);
      if (f.thumbAboveKnuckles && ti >= 0.40) add("S", 0.87);
      else if (ti >= 0.48 && tm >= 0.50 && f.distances.thumbPalm < 0.95) add("S", 0.75);
    }
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// Two-Hand BSL Baseline Classifier (vowels A/E/I/O/U + two-hand letters)
// ─────────────────────────────────────────────────────────────────────────────
function classifyTwoHandBSL(primary, secondary) {
  const results = [];
  const add = (letter, conf) => results.push({ letter, conf: Math.min(0.95, conf) });

  if (!secondary) {
    // Single-hand fallback for C, O
    if (!primary.index.extended && !primary.middle.extended && primary.distances.thumbIndex > 0.55 && primary.distances.thumbIndex < 1.85) {
      add("C", 0.80);
    }
    return results;
  }

  // Determine which hand is open (base) and which is pointing (dominant)
  const [pointer, base] = primary.extCount <= secondary.extCount
    ? [primary, secondary]
    : [secondary, primary];

  const baseScale = Math.max(base.distances.palmScale, 1e-4);
  const pTip = pointer.index.tip;

  if (pointer.index.extended && base.extCount >= 4) {
    const dThumb = dist3d(pTip, base.thumb.tip) / baseScale;
    const dIndex = dist3d(pTip, base.index.tip) / baseScale;
    const dMiddle = dist3d(pTip, base.middle.tip) / baseScale;
    const dRing = dist3d(pTip, base.ring.tip) / baseScale;
    const dPinky = dist3d(pTip, base.pinky.tip) / baseScale;

    const minDist = Math.min(dThumb, dIndex, dMiddle, dRing, dPinky);
    if (minDist < 0.55) {
      if (minDist === dThumb) add("A", 0.88);
      else if (minDist === dIndex) add("E", 0.88);
      else if (minDist === dMiddle) add("I", 0.88);
      else if (minDist === dRing) add("O", 0.88);
      else if (minDist === dPinky) add("U", 0.88);
    }
  }

  // Crossed hands (X) or flat palms together (H)
  const palmsDist = dist3d(primary.middle.mcp, secondary.middle.mcp) / baseScale;
  if (primary.extCount >= 4 && secondary.extCount >= 4 && palmsDist < 0.9) {
    add("H", 0.82);
  }
  if (primary.index.extended && secondary.index.extended && primary.extCount <= 2 && secondary.extCount <= 2) {
    const tipsCross = dist3d(primary.index.pip, secondary.index.pip) / baseScale;
    if (tipsCross < 0.65) add("X", 0.84);
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// Numbers Classifier (0-9 in Libras & ASL)
// ─────────────────────────────────────────────────────────────────────────────
export function classifyNumbers(f, signLanguageId = "libras") {
  const results = [];
  const add = (digit, conf) => results.push({ letter: digit, conf: Math.min(0.97, conf) });

  const noFingersUp = !f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const onlyIndex = f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const twoUp = f.index.extended && f.middle.extended && !f.ring.extended && !f.pinky.extended;
  const threeUp = f.index.extended && f.middle.extended && f.ring.extended && !f.pinky.extended;
  const fourUp = f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended;

  // 0: O shape (all fingertips touching thumb)
  if ((noFingersUp || f.extCount <= 1) && f.thumbTouchingIndex && !f.thumb.extended) {
    add("0", 0.90);
  }

  // 1: Only index up
  if (onlyIndex && !f.thumb.extended && !f.index.pointingDown) {
    add("1", 0.93);
  }

  // 2: Index + Middle up (V)
  if (twoUp && !f.thumb.extended && !f.index.pointingDown) {
    add("2", 0.93);
  }

  if (signLanguageId === "libras") {
    // 3 (Libras): Index + Middle + Ring up (or Thumb + Index + Middle)
    if (threeUp && !f.thumb.extended) add("3", 0.92);
    if (twoUp && f.thumb.extended) add("3", 0.80);

    // 4: 4 fingers up, thumb folded
    if (fourUp && !f.thumb.extended) add("4", 0.93);

    // 5 (Libras): Hooked index + middle or open hand (5 fingers)
    if (fourUp && f.thumb.extended) add("5", 0.89);
    if (f.index.hooked && f.middle.extended && !f.ring.extended && !f.pinky.extended) add("5", 0.86);

    // 6 (Libras): Thumb extended upward/outward with fist (like thumbs-up / curled)
    if (noFingersUp && f.thumb.extended && f.thumb.pointingUp) add("6", 0.87);

    // 7 (Libras): Index pointing sideways/down + thumb extended (L-tilted)
    if (onlyIndex && f.thumb.extended && (f.index.pointingSideways || f.index.pointingDown)) add("7", 0.86);

    // 8 (Libras): Fist closed (like S)
    if (noFingersUp && !f.thumb.extended && f.thumbAboveKnuckles) add("8", 0.84);

    // 9 (Libras): Index curved touching thumb (circle) with other fingers curled downward
    if (!f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended && f.thumbTouchingIndex) {
      add("9", 0.88);
    }
  } else {
    // ASL Numbers
    if (twoUp && f.thumb.extended) add("3", 0.93);
    if (fourUp && !f.thumb.extended) add("4", 0.93);
    if (fourUp && f.thumb.extended) add("5", 0.93);
    if (threeUp && f.thumbTouchingPinky) add("6", 0.91);
    if (f.index.extended && f.middle.extended && f.pinky.extended && !f.ring.extended && f.thumbTouchingRing) add("7", 0.91);
    if (f.index.extended && f.ring.extended && f.pinky.extended && !f.middle.extended && f.thumbTouchingMiddle) add("8", 0.91);
    if (f.middle.extended && f.ring.extended && f.pinky.extended && !f.index.extended && f.thumbTouchingIndex) add("9", 0.92);
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// Common Words / Expressions Classifier (Static + Temporal Motion)
// ─────────────────────────────────────────────────────────────────────────────
export function classifyWords(f, motion = null, secondary = null, signLanguageId = "libras") {
  const results = [];
  const isPt = signLanguageId === "libras" || signLanguageId === "lgp";
  const add = (word, conf) => results.push({ letter: word, conf: Math.min(0.96, conf) });

  const openHand = f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended && f.thumb.extended;
  const flatHand = f.index.extended && f.middle.extended && f.ring.extended && f.pinky.extended;
  const fist = !f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended;

  // OLÁ / HELLO: Open hand waving
  if (openHand && motion?.isWave) {
    add(isPt ? "OLÁ" : "HELLO", 0.92);
  } else if (openHand) {
    add(isPt ? "OLÁ" : "HELLO", 0.70);
  }

  // EU TE AMO / I LOVE YOU: Thumb + Index + Pinky extended
  if (f.thumb.extended && f.index.extended && !f.middle.extended && !f.ring.extended && f.pinky.extended) {
    add(isPt ? "EU TE AMO" : "I LOVE YOU", 0.94);
  }

  // TUDO BEM / OK: Thumbs up (only thumb extended pointing up)
  if (fist && f.thumb.extended && f.thumb.pointingUp) {
    add(isPt ? "TUDO BEM" : "OK", 0.90);
  }

  // SIM / YES: Closed fist nodding
  if (fist && !f.thumb.extended && motion?.isNod) {
    add(isPt ? "SIM" : "YES", 0.90);
  }

  // NÃO / NO: Index finger shaking horizontally
  if (f.index.extended && !f.middle.extended && !f.ring.extended && !f.pinky.extended && motion?.isIndexShake) {
    add(isPt ? "NÃO" : "NO", 0.91);
  }

  // OBRIGADO / THANK YOU: Flat hand sweeping forward/downward
  if (flatHand && f.fingersTight && motion?.isForwardSweep) {
    add(isPt ? "OBRIGADO" : "THANK YOU", 0.89);
  }

  // POR FAVOR / PLEASE: Flat hand moving in circle
  if (flatHand && motion?.isCircular) {
    add(isPt ? "POR FAVOR" : "PLEASE", 0.87);
  }

  // DESCULPA / SORRY: Y handshape or fist circular
  if (f.thumb.extended && f.pinky.extended && !f.index.extended && !f.middle.extended && !f.ring.extended && motion?.isCircular) {
    add(isPt ? "DESCULPA" : "SORRY", 0.88);
  }

  // AJUDA / HELP: Two hands — closed fist resting above open flat palm
  if (secondary) {
    const scale = Math.max(f.distances.palmScale, 1e-4);
    const handsClose = dist3d(f.middle.mcp, secondary.middle.mcp) / scale < 1.3;
    const oneFistOneFlat = (fist && secondary.extCount >= 4) || (f.extCount >= 4 && secondary.extCount <= 1);
    if (handsClose && oneFistOneFlat) {
      add(isPt ? "AJUDA" : "HELP", 0.88);
    }
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// Optional Hands-Free Command Gesture Detector (Second hand / swipe)
// ─────────────────────────────────────────────────────────────────────────────
export function detectCommandGesture(primaryFeatures, secondaryFeatures, motion = null) {
  // Non-dominant hand open with all 5 fingers spread while primary hand is relaxed -> SPACE
  if (secondaryFeatures && secondaryFeatures.extCount === 5 && !secondaryFeatures.fingersTight) {
    return { command: "space", confidence: 0.88 };
  }

  // Quick horizontal swipe left with open hand (no steady letter) -> BACKSPACE
  if (primaryFeatures && primaryFeatures.extCount >= 4 && motion && motion.dxWrist < -1.15 && Math.abs(motion.dyWrist) < 0.4) {
    return { command: "backspace", confidence: 0.85 };
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-Finger Corrective Coaching for Practice Mode
// ─────────────────────────────────────────────────────────────────────────────
const LETTER_FINGER_TARGETS = {
  A: { thumb: true, index: false, middle: false, ring: false, pinky: false },
  B: { thumb: false, index: true, middle: true, ring: true, pinky: true },
  D: { thumb: false, index: true, middle: false, ring: false, pinky: false },
  E: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  F: { thumb: false, index: false, middle: true, ring: true, pinky: true },
  G: { thumb: true, index: true, middle: false, ring: false, pinky: false },
  H: { thumb: true, index: true, middle: true, ring: false, pinky: false },
  I: { thumb: false, index: false, middle: false, ring: false, pinky: true },
  J: { thumb: false, index: false, middle: false, ring: false, pinky: true },
  K: { thumb: true, index: true, middle: true, ring: false, pinky: false },
  L: { thumb: true, index: true, middle: false, ring: false, pinky: false },
  M: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  N: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  O: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  P: { thumb: true, index: true, middle: true, ring: false, pinky: false },
  Q: { thumb: true, index: true, middle: false, ring: false, pinky: false },
  R: { thumb: false, index: true, middle: true, ring: false, pinky: false },
  S: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  T: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  U: { thumb: false, index: true, middle: true, ring: false, pinky: false },
  V: { thumb: false, index: true, middle: true, ring: false, pinky: false },
  W: { thumb: false, index: true, middle: true, ring: true, pinky: false },
  X: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  Y: { thumb: true, index: false, middle: false, ring: false, pinky: true },
  Z: { thumb: false, index: true, middle: false, ring: false, pinky: false }
};

export function getGestureFeedback(lms, targetLetter, signLanguageId = "libras", locale = "pt-BR", options = {}) {
  const isEn = locale === "en";
  if (!lms || lms.length < 21 || !targetLetter) {
    return isEn ? "Place your hand inside the frame." : "Mostre a mão dentro do quadro.";
  }

  const f = extractHandFeatures(lms, options);
  const target = LETTER_FINGER_TARGETS[targetLetter.toUpperCase()];

  // Distance/framing feedback first
  if (f.distances.palmScale < 0.08) {
    return isEn ? "Bring your hand a bit closer." : "Aproxime um pouco mais a mão da câmera.";
  }
  if (f.distances.palmScale > 0.36) {
    return isEn ? "Pull your hand slightly back." : "Afaste um pouco a mão da câmera.";
  }

  if (target) {
    const names = isEn
      ? { thumb: "thumb", index: "index finger", middle: "middle finger", ring: "ring finger", pinky: "pinky" }
      : { thumb: "polegar", index: "indicador", middle: "dedo médio", ring: "anelar", pinky: "mindinho" };

    for (const finger of ["index", "middle", "ring", "pinky", "thumb"]) {
      const expected = target[finger];
      const actual = f[finger].extended;
      if (expected && !actual) {
        return isEn ? `Lift your ${names[finger]}.` : `Levante o ${names[finger]}.`;
      }
      if (!expected && actual) {
        return isEn ? `Fold down your ${names[finger]}.` : `Dobre o ${names[finger]}.`;
      }
    }
  }

  // Specific refinements for tricky pairs
  const upper = targetLetter.toUpperCase();
  if (upper === "U" && f.distances.indexMiddle >= 0.42) {
    return isEn ? "Keep your index and middle fingers together." : "Junte bem o indicador e o dedo médio.";
  }
  if (upper === "V" && f.distances.indexMiddle < 0.42) {
    return isEn ? "Open your index and middle fingers into a V." : "Abra um pouco o indicador e o dedo médio em V.";
  }
  if (upper === "R" && !f.indexMiddleCrossed) {
    return isEn ? "Cross your index and middle fingers." : "Cruze o indicador com o dedo médio.";
  }
  if (upper === "O" && !f.thumbTouchingIndex) {
    return isEn ? "Touch your thumb and index fingertips to close the O." : "Encoste a ponta do polegar no indicador para fechar o O.";
  }
  if (upper === "C" && f.thumbTouchingIndex) {
    return isEn ? "Leave a small gap between thumb and index for C." : "Abra um espacinho entre o polegar e o indicador.";
  }
  if (upper === "Ç") {
    return isEn ? "Hold C and shake gently or move slightly down." : "Mantenha o C e faça um leve tremor para os lados ou para baixo.";
  }
  if (upper === "J") {
    return isEn ? "Draw a J curve in the air with your pinky." : "Desenhe a curva de um J no ar com o mindinho.";
  }
  if (upper === "Z") {
    return isEn ? "Trace a Z in the air with your index finger." : "Desenhe um Z no ar com o indicador.";
  }
  if (upper === "H" && signLanguageId === "libras") {
    return isEn ? "Give your wrist a gentle turn with fingers in a V." : "Gire o pulso de leve com os dedos em V.";
  }
  if (upper === "K" && signLanguageId === "libras") {
    return isEn ? "Move your hand slightly upward." : "Suba um pouco a mão.";
  }
  if (upper === "Q" && !f.index.pointingDown) {
    return isEn ? "Point your index finger downward." : "Aponte o indicador para baixo.";
  }
  if (upper === "P" && signLanguageId === "libras" && !f.index.pointingSideways) {
    return isEn ? "Turn your hand sideways." : "Deite a mão de lado na horizontal.";
  }

  return isEn ? "Almost there! Adjust the angle slightly and hold." : "Quase lá! Gire um pouco a mão e segure firme.";
}

// ─────────────────────────────────────────────────────────────────────────────
// Public Entry Point
// ─────────────────────────────────────────────────────────────────────────────
export function classifyGesture(lms, signLanguageId = "libras", options = {}) {
  if (!lms || lms.length < 21) {
    return { letter: null, confidence: 0, candidates: [], features: null };
  }

  const {
    handedness = null,
    mode = "alphabet", // "alphabet" | "numbers" | "words"
    motion = null,
    secondaryLandmarks = null,
    secondaryHandedness = null,
    mlClassifier = null
  } = options;

  const f = extractHandFeatures(lms, { handedness });
  const secondary = secondaryLandmarks && secondaryLandmarks.length >= 21
    ? extractHandFeatures(secondaryLandmarks, { handedness: secondaryHandedness })
    : null;

  let results = [];

  if (mode === "numbers") {
    results = classifyNumbers(f, signLanguageId);
  } else if (mode === "words") {
    results = classifyWords(f, motion, secondary, signLanguageId);
  } else if (signLanguageId === "bsl") {
    results = classifyTwoHandBSL(f, secondary);
    if (!results.length) {
      results = classifyASL(f, motion);
    }
  } else if (signLanguageId === "libras") {
    results = classifyLibras(f, motion);
  } else {
    results = classifyASL(f, motion);
  }

  // Blend lightweight ML prototype predictions (if user calibrated samples exist)
  if (mlClassifier && typeof mlClassifier.predict === "function" && mlClassifier.hasSamples?.()) {
    const mlResults = mlClassifier.predict(lms, {
      lang: signLanguageId,
      mode,
      isLeftHand: !f.isRightHand
    });
    for (const mr of mlResults) {
      const existing = results.find((r) => r.letter === mr.letter);
      if (existing) {
        existing.conf = Math.min(0.98, existing.conf * 0.55 + mr.conf * 0.45 + 0.05);
      } else {
        results.push({ letter: mr.letter, conf: mr.conf });
      }
    }
  }

  if (!results.length) {
    return { letter: null, confidence: 0, candidates: [], features: f };
  }

  results.sort((a, b) => b.conf - a.conf);

  // Deduplicate keeping highest confidence per label
  const seen = new Set();
  const unique = [];
  for (const r of results) {
    if (!seen.has(r.letter)) {
      seen.add(r.letter);
      unique.push(r);
    }
  }

  const top = unique.slice(0, 5).map((r) => ({ letter: r.letter, confidence: r.conf }));
  return {
    letter: unique[0].letter,
    confidence: unique[0].conf,
    candidates: top,
    features: f
  };
}
