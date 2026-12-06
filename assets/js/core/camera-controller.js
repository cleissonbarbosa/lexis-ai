/**
 * Camera Controller:
 * - Front/back camera toggle (facingMode) + multi-webcam device enumeration
 * - Quality presets (eco / balanced / high)
 * - Conditional mirroring (.mirrored on video/canvas)
 * - requestAnimationFrame inference loop using unified HandTracker
 */

const QUALITY_PROFILES = {
  eco: { width: 640, height: 480 },
  balanced: { width: 960, height: 720 },
  high: { width: 1280, height: 720 }
};

export function createCameraController({
  state,
  ui,
  handTracker,
  renderer,
  t,
  setStatus,
  showToastKey,
  updateStartButtonLabel,
  syncActionButtons,
  resetAutoAdd,
  clearDetectedDisplay,
  startSessionTimer,
  stopSessionTimer,
  exitFullscreen,
  onSessionStopped
}) {
  let rafId = null;
  let processing = false;
  let availableCameras = [];

  function applyMirroring() {
    const shouldMirror = !state.isVideoMode && state.mirrorCamera && state.facingMode === "user";
    ui.video?.classList.toggle("mirrored", shouldMirror);
    ui.canvas?.classList.toggle("mirrored", shouldMirror);
  }

  async function refreshCameraDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      availableCameras = devices.filter((d) => d.kind === "videoinput");
      if (ui.btnSwitchCamera) {
        ui.btnSwitchCamera.hidden = availableCameras.length < 2;
      }
      return availableCameras;
    } catch {
      return [];
    }
  }

  function scheduleLoop() {
    if (!state.isRunning || state.isVideoMode) return;

    rafId = requestAnimationFrame(async (ts) => {
      if (!state.isRunning || state.isVideoMode) return;
      if (!processing) {
        processing = true;
        try {
          await handTracker.processFrame(ui.video, ts);
        } catch {
          // Continue on transient frame error
        } finally {
          processing = false;
        }
      }
      scheduleLoop();
    });
  }

  async function startCamera() {
    if (!handTracker.isReady()) {
      showToastKey("toastModelLoading");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showToastKey("toastCameraUnsupported");
      return;
    }

    state.isStartingCamera = true;
    ui.btnStart.disabled = true;
    updateStartButtonLabel();
    setStatus("loading", "statusStartingCamera");

    let stream = null;
    const profile = QUALITY_PROFILES[state.cameraQuality] || QUALITY_PROFILES.balanced;

    const videoConstraints = {
      width: { ideal: profile.width },
      height: { ideal: profile.height }
    };

    if (state.selectedCameraId) {
      videoConstraints.deviceId = { exact: state.selectedCameraId };
    } else {
      videoConstraints.facingMode = state.facingMode;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });

      ui.video.srcObject = stream;
      ui.video.muted = true;
      await ui.video.play();

      state.isRunning = true;
      state.isVideoMode = false;
      state.isStartingCamera = false;

      applyMirroring();
      await refreshCameraDevices();

      ui.placeholder.hidden = true;
      ui.cameraWrapper.classList.add("active");
      ui.fpsDisplay.hidden = false;
      ui.detectedDisplay.hidden = false;

      setStatus("live", "statusLive");
      startSessionTimer();

      ui.btnStart.disabled = false;
      updateStartButtonLabel();
      syncActionButtons();
      scheduleLoop();
    } catch (error) {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        ui.video.srcObject = null;
      }

      // If exact deviceId failed, clear it and let user retry
      state.selectedCameraId = "";
      state.isRunning = false;
      state.isStartingCamera = false;

      setStatus("off", "statusWaitingCamera");
      ui.btnStart.disabled = false;
      updateStartButtonLabel();

      showToastKey("toastCameraError", { error: error.message });
    }
  }

  function stopCamera({ notifySummary = true } = {}) {
    const wasRunning = state.isRunning;
    state.isRunning = false;
    state.isStartingCamera = false;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    if (ui.video.srcObject) {
      ui.video.srcObject.getTracks().forEach((track) => track.stop());
      ui.video.srcObject = null;
    }

    ui.placeholder.hidden = false;
    ui.cameraWrapper.classList.remove("active");
    ui.fpsDisplay.hidden = true;
    ui.fpsText.textContent = `-- ${t("fpsUnit")}`;
    ui.detectedDisplay.hidden = true;

    state.currentLetter = null;
    state.currentCandidates = [];
    state.confidence = 0;

    updateStartButtonLabel();
    ui.btnStart.disabled = false;

    resetAutoAdd();
    clearDetectedDisplay();
    setStatus("off", "statusReady");
    syncActionButtons();
    stopSessionTimer();

    if (state.isFullscreen) {
      exitFullscreen();
    }

    renderer.clear();

    if (notifySummary && wasRunning && state.totalDetections >= 3) {
      onSessionStopped?.();
    }
  }

  async function switchCamera() {
    await refreshCameraDevices();
    if (availableCameras.length >= 2) {
      const currentIdx = availableCameras.findIndex((c) => c.deviceId === state.selectedCameraId);
      const nextIdx = (currentIdx + 1) % availableCameras.length;
      state.selectedCameraId = availableCameras[nextIdx].deviceId;
      state.facingMode = state.facingMode === "user" ? "environment" : "user";
    } else {
      state.selectedCameraId = "";
      state.facingMode = state.facingMode === "user" ? "environment" : "user";
    }

    if (state.isRunning && !state.isVideoMode) {
      stopCamera({ notifySummary: false });
      await startCamera();
    } else {
      applyMirroring();
    }
  }

  return {
    startCamera,
    stopCamera,
    switchCamera,
    applyMirroring,
    refreshCameraDevices
  };
}
