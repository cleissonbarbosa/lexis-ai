/**
 * Canvas Renderer for hand skeletons, framing guide, motion trails, and debug HUD.
 * Avoids per-frame canvas reallocation and properly un-mirrors text when mirrored.
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17]
];

const PALETTES = [
  {
    thumb: "rgba(226, 232, 240, 0.55)",
    index: "rgba(45, 212, 191, 0.85)",
    middle: "rgba(14, 165, 233, 0.78)",
    ring: "rgba(249, 115, 22, 0.82)",
    pinky: "rgba(244, 114, 182, 0.76)",
    tip: "#2dd4bf",
    joint: "rgba(241, 245, 249, 0.8)"
  },
  {
    thumb: "rgba(196, 181, 253, 0.55)",
    index: "rgba(167, 139, 250, 0.85)",
    middle: "rgba(139, 92, 246, 0.78)",
    ring: "rgba(236, 72, 153, 0.82)",
    pinky: "rgba(251, 146, 60, 0.76)",
    tip: "#a78bfa",
    joint: "rgba(233, 213, 255, 0.8)"
  }
];

function getSegmentColor(pal, a, b) {
  if (a <= 4 && b <= 4) return pal.thumb;
  if ((a >= 5 && a <= 8) || (b >= 5 && b <= 8)) return pal.index;
  if ((a >= 9 && a <= 12) || (b >= 9 && b <= 12)) return pal.middle;
  if ((a >= 13 && a <= 16) || (b >= 13 && b <= 16)) return pal.ring;
  return pal.pinky;
}

export function createCanvasRenderer(canvas, state, t) {
  const ctx = canvas.getContext("2d");

  function syncSize(width, height) {
    const w = width || 640;
    const h = height || 480;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function clear() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function isMirrored() {
    return canvas.classList.contains("mirrored");
  }

  function drawReadableText(text, x, y, { font = "bold 13px Sora, sans-serif", color = "#fff", align = "center" } = {}) {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;

    if (isMirrored()) {
      ctx.translate(x, y);
      ctx.scale(-1, 1);
      ctx.fillText(text, 0, 0);
    } else {
      ctx.fillText(text, x, y);
    }
    ctx.restore();
  }

  function drawFramingGuide(features) {
    if (!state.showFramingGuide) return;

    const w = canvas.width;
    const h = canvas.height;
    const boxW = w * 0.56;
    const boxH = h * 0.72;
    const bx = (w - boxW) / 2;
    const by = (h - boxH) / 2;
    const corner = Math.min(boxW, boxH) * 0.1;

    let statusKey = null;
    let color = "rgba(148, 163, 184, 0.45)";

    if (features) {
      const scale = features.distances.palmScale;
      const cx = features.handCenter.x;
      const cy = features.handCenter.y;
      const centered = cx > 0.22 && cx < 0.78 && cy > 0.16 && cy < 0.84;

      if (scale < 0.08) {
        statusKey = "framingMoveCloser";
        color = "rgba(251, 146, 60, 0.85)";
      } else if (scale > 0.36) {
        statusKey = "framingMoveBack";
        color = "rgba(251, 146, 60, 0.85)";
      } else if (!centered) {
        statusKey = "framingCenter";
        color = "rgba(251, 191, 36, 0.85)";
      } else {
        statusKey = "framingGood";
        color = "rgba(45, 212, 191, 0.65)";
      }
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";

    // Draw corner brackets
    const drawCorner = (x, y, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * corner, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * corner);
      ctx.stroke();
    };
    drawCorner(bx, by, 1, 1);
    drawCorner(bx + boxW, by, -1, 1);
    drawCorner(bx, by + boxH, 1, -1);
    drawCorner(bx + boxW, by + boxH, -1, -1);
    ctx.restore();

    if (statusKey && statusKey !== "framingGood") {
      drawReadableText(t(statusKey), w / 2, by + 22, {
        font: "600 13px Sora, sans-serif",
        color
      });
    }
  }

  function drawMotionTrail(motion) {
    if (!state.showSkeleton || !motion?.trail || motion.trail.length < 4) return;
    if (!motion.isJMotion && !motion.isZMotion && !motion.isCedillaMotion && !motion.isWave) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.save();
    ctx.beginPath();
    motion.trail.forEach((pt, idx) => {
      const px = pt.x * w;
      const py = pt.y * h;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "rgba(251, 146, 60, 0.7)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  function drawHandSkeleton(lms, handIndex = 0, handedness = null) {
    if (!state.showSkeleton || !lms) return;

    const width = canvas.width;
    const height = canvas.height;
    const toCanvas = (lm) => ({ x: lm.x * width, y: lm.y * height });
    const pal = PALETTES[handIndex % 2];

    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = toCanvas(lms[a]);
      const pb = toCanvas(lms[b]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = getSegmentColor(pal, a, b);
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    lms.forEach((lm, idx) => {
      const pt = toCanvas(lm);
      const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isTip ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? pal.tip : pal.joint;
      ctx.fill();
    });

    if (lms.length >= 1) {
      const wrist = toCanvas(lms[0]);
      const tag = handedness ? `${handIndex + 1} (${handedness[0]})` : String(handIndex + 1);
      drawReadableText(tag, wrist.x, Math.min(height - 10, wrist.y + 20), {
        font: "bold 12px Sora, sans-serif",
        color: pal.tip
      });
    }
  }

  function renderFrame({ videoWidth, videoHeight, hands = [], handednesses = [], features = null, motion = null }) {
    syncSize(videoWidth, videoHeight);
    clear();

    drawFramingGuide(features);
    drawMotionTrail(motion);

    for (let i = 0; i < hands.length; i++) {
      drawHandSkeleton(hands[i], i, handednesses[i] || null);
    }
  }

  return {
    syncSize,
    clear,
    renderFrame
  };
}
