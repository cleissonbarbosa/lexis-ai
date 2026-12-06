/**
 * Unified Hand Tracking Adapter:
 * Prefers modern @mediapipe/tasks-vision (HandLandmarker with GPU/WebGL + worldLandmarks),
 * and gracefully falls back to legacy @mediapipe/hands if needed.
 */

const TASKS_VISION_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
const TASKS_VISION_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const HAND_LANDMARKER_MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const LEGACY_HANDS_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915";

export function createHandTracker({ onResults, onProgress } = {}) {
  let backend = null; // "tasks-vision" | "legacy-hands"
  let handLandmarker = null;
  let legacyHands = null;
  let lastVideoTimestamp = -1;

  async function initTasksVision() {
    onProgress?.(25, "loadingInitHands");
    const importExternal = (url) => (new Function("u", "return import(u)"))(url);
    const vision = await importExternal(TASKS_VISION_ESM);
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(TASKS_VISION_WASM);

    onProgress?.(60, "loadingApplyConfig");

    const createWithDelegate = async (delegate) => {
      return vision.HandLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: HAND_LANDMARKER_MODEL,
          delegate
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.65,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.50
      });
    };

    try {
      handLandmarker = await createWithDelegate("GPU");
    } catch {
      handLandmarker = await createWithDelegate("CPU");
    }

    backend = "tasks-vision";
  }

  async function initLegacyHands() {
    if (!window.Hands) {
      throw new Error("MediaPipe Hands library unavailable");
    }

    onProgress?.(45, "loadingInitHands");
    legacyHands = new window.Hands({
      locateFile: (file) => `${LEGACY_HANDS_BASE}/${file}`
    });

    legacyHands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,
      minDetectionConfidence: 0.68,
      minTrackingConfidence: 0.50
    });

    legacyHands.onResults((res) => {
      const handednesses = (res.multiHandedness || []).map((h) => h?.label || null);
      onResults?.({
        multiHandLandmarks: res.multiHandLandmarks || [],
        multiHandWorldLandmarks: res.multiHandWorldLandmarks || [],
        handednesses
      });
    });

    backend = "legacy-hands";
  }

  async function init() {
    onProgress?.(10, "loadingCheckEnvironment");

    // Try modern @mediapipe/tasks-vision first, fall back to legacy @mediapipe/hands
    try {
      await initTasksVision();
    } catch {
      await initLegacyHands();
    }

    onProgress?.(100, "loadingReady");
    return backend;
  }

  async function processFrame(videoEl, timestampMs = performance.now()) {
    if (!videoEl || videoEl.readyState < 2) {
      return;
    }

    if (backend === "tasks-vision" && handLandmarker) {
      const safeTs = timestampMs <= lastVideoTimestamp ? lastVideoTimestamp + 1 : timestampMs;
      lastVideoTimestamp = safeTs;
      const result = handLandmarker.detectForVideo(videoEl, safeTs);
      const handednesses = (result.handednesses || []).map((list) => list?.[0]?.categoryName || null);

      onResults?.({
        multiHandLandmarks: result.landmarks || [],
        multiHandWorldLandmarks: result.worldLandmarks || [],
        handednesses
      });
      return;
    }

    if (backend === "legacy-hands" && legacyHands) {
      await legacyHands.send({ image: videoEl });
    }
  }

  function isReady() {
    return backend !== null;
  }

  function getBackend() {
    return backend;
  }

  return {
    init,
    processFrame,
    isReady,
    getBackend
  };
}
