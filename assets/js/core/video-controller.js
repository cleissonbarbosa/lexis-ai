/**
 * Video Upload Detection Controller:
 * - Properly revokes ObjectURL (no memory leak)
 * - Disables mirroring for uploaded videos
 * - Updates Upload/Stop button label cleanly
 * - Full playback controls: Play/Pause, seek bar, speed (0.25x-1.5x), step frame
 * - Drag & Drop support over the camera area
 * - Timestamped transcript collector with export to .srt, .txt, and .json
 */

import { renderAllIcons } from "./icons.js";

function formatSrtTime(sec) {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600).toString().padStart(2, "0");
  const mins = Math.floor((s % 3600) / 60).toString().padStart(2, "0");
  const secs = Math.floor(s % 60).toString().padStart(2, "0");
  const ms = Math.floor((s % 1) * 1000).toString().padStart(3, "0");
  return `${hrs}:${mins}:${secs},${ms}`;
}

function formatClock(sec) {
  if (!Number.isFinite(sec)) return "00:00";
  const mins = Math.floor(sec / 60).toString().padStart(2, "0");
  const secs = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createVideoController({
  state,
  ui,
  handTracker,
  renderer,
  stopCamera,
  applyMirroring,
  t,
  setStatus,
  showToastKey,
  updateStartButtonLabel,
  syncActionButtons,
  resetAutoAdd,
  clearDetectedDisplay,
  startSessionTimer,
  stopSessionTimer
}) {
  let activeObjectUrl = null;
  let rafId = null;
  let processing = false;
  let transcript = []; // [{ start, end, letter, confidence }]

  function updateVideoButtonLabel() {
    if (ui.btnVideoUploadText) {
      ui.btnVideoUploadText.textContent = state.isVideoMode ? t("btnVideoStop") : t("btnVideoUpload");
    }
    if (ui.btnVideoUpload) {
      ui.btnVideoUpload.classList.toggle("is-active", state.isVideoMode);
    }
  }

  function updatePlaybackUI() {
    if (!ui.videoControlsBar) return;
    const v = ui.video;
    if (ui.videoSeek && Number.isFinite(v.duration) && v.duration > 0) {
      ui.videoSeek.max = String(v.duration);
      ui.videoSeek.value = String(v.currentTime);
    }
    if (ui.videoTimeDisplay) {
      ui.videoTimeDisplay.textContent = `${formatClock(v.currentTime)} / ${formatClock(v.duration)}`;
    }
    if (ui.btnVideoPlayPause) {
      const iconName = v.paused ? "play" : "pause";
      ui.btnVideoPlayPause.innerHTML = `<i data-lucide="${iconName}" class="lucide-icon"></i>`;
      ui.btnVideoPlayPause.setAttribute("aria-label", v.paused ? t("reversePlay") : t("reversePause"));
      renderAllIcons(ui.btnVideoPlayPause);
    }
  }

  function recordTranscriptFrame(letter, confidence) {
    if (!state.isVideoMode || !letter || confidence < state.minConfidence) return;
    const now = ui.video.currentTime || 0;
    const last = transcript[transcript.length - 1];
    if (last && last.letter === letter && now - last.end < 0.7) {
      last.end = now;
      last.confidence = Math.max(last.confidence, confidence);
    } else {
      transcript.push({ start: now, end: now + 0.2, letter, confidence });
    }
  }

  function scheduleVideoLoop() {
    if (!state.isVideoMode) return;
    const videoEl = ui.video;

    rafId = requestAnimationFrame(async (ts) => {
      if (!state.isVideoMode) return;

      updatePlaybackUI();

      if (videoEl.ended) {
        showToastKey("toastVideoEnded");
        updatePlaybackUI();
        return;
      }

      if (!videoEl.paused && !processing) {
        processing = true;
        try {
          await handTracker.processFrame(videoEl, ts);
        } catch {
          // Continue on frame error
        } finally {
          processing = false;
        }
      }

      scheduleVideoLoop();
    });
  }

  async function startVideoDetection(file) {
    if (!file) return;
    if (!handTracker.isReady()) {
      showToastKey("toastModelLoading");
      return;
    }

    if (state.isVideoMode) {
      stopVideoDetection();
    } else if (state.isRunning) {
      stopCamera({ notifySummary: false });
    }

    activeObjectUrl = URL.createObjectURL(file);
    transcript = [];

    const videoEl = ui.video;
    videoEl.srcObject = null;
    videoEl.src = activeObjectUrl;
    videoEl.muted = true;
    videoEl.loop = false;
    videoEl.playbackRate = Number(ui.videoSpeedSelect?.value || 1);

    state.isVideoMode = true;
    state.isRunning = true;
    applyMirroring();
    updateVideoButtonLabel();

    ui.placeholder.hidden = true;
    ui.cameraWrapper.classList.add("active");
    ui.fpsDisplay.hidden = false;
    ui.detectedDisplay.hidden = false;
    if (ui.videoControlsBar) ui.videoControlsBar.hidden = false;

    setStatus("live", "statusVideoMode");
    updateStartButtonLabel();
    syncActionButtons();
    startSessionTimer();

    try {
      await videoEl.play();
      updatePlaybackUI();
      scheduleVideoLoop();
    } catch {
      showToastKey("toastCameraError", { error: "Video playback failed" });
      stopVideoDetection();
    }
  }

  function stopVideoDetection() {
    state.isVideoMode = false;
    state.isRunning = false;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    ui.video.pause();
    ui.video.removeAttribute("src");
    ui.video.load();

    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }

    applyMirroring();
    updateVideoButtonLabel();

    if (ui.videoControlsBar) ui.videoControlsBar.hidden = true;
    ui.placeholder.hidden = false;
    ui.cameraWrapper.classList.remove("active");
    ui.fpsDisplay.hidden = true;
    ui.detectedDisplay.hidden = true;

    state.currentLetter = null;
    state.currentCandidates = [];
    state.confidence = 0;

    updateStartButtonLabel();
    resetAutoAdd();
    clearDetectedDisplay();
    setStatus("off", "statusReady");
    syncActionButtons();
    stopSessionTimer();
    renderer.clear();
  }

  function exportTranscriptSRT() {
    if (!transcript.length) return;
    const srt = transcript
      .map((item, idx) => `${idx + 1}\n${formatSrtTime(item.start)} --> ${formatSrtTime(item.end)}\n${item.letter} (${Math.round(item.confidence * 100)}%)\n`)
      .join("\n");
    downloadBlob(srt, `lexis-ai-transcript-${Date.now()}.srt`, "text/plain;charset=utf-8");
    showToastKey("toastExported");
  }

  function exportTranscriptJSON() {
    if (!transcript.length) return;
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      signLanguage: state.signLanguageId,
      mode: state.recognitionMode,
      sentence: state.sentence,
      segments: transcript
    }, null, 2);
    downloadBlob(payload, `lexis-ai-transcript-${Date.now()}.json`, "application/json;charset=utf-8");
    showToastKey("toastExported");
  }

  function bindVideoEvents() {
    ui.btnVideoPlayPause?.addEventListener("click", async () => {
      if (!state.isVideoMode) return;
      if (ui.video.paused || ui.video.ended) {
        if (ui.video.ended) ui.video.currentTime = 0;
        await ui.video.play().catch(() => {});
        scheduleVideoLoop();
      } else {
        ui.video.pause();
      }
      updatePlaybackUI();
    });

    ui.videoSeek?.addEventListener("input", () => {
      if (!state.isVideoMode) return;
      ui.video.currentTime = Number(ui.videoSeek.value);
      updatePlaybackUI();
      if (ui.video.paused) {
        ui.video.addEventListener("seeked", async () => {
          if (state.isVideoMode) {
            await handTracker.processFrame(ui.video, performance.now());
          }
        }, { once: true });
      }
    });

    ui.videoSpeedSelect?.addEventListener("change", () => {
      ui.video.playbackRate = Number(ui.videoSpeedSelect.value) || 1;
    });

    ui.btnVideoStepFrame?.addEventListener("click", async () => {
      if (!state.isVideoMode) return;
      ui.video.pause();
      ui.video.currentTime = Math.min(ui.video.duration || 0, ui.video.currentTime + 1 / 24);
      updatePlaybackUI();
      setTimeout(async () => {
        await handTracker.processFrame(ui.video, performance.now());
      }, 60);
    });

    ui.btnVideoExportSrt?.addEventListener("click", exportTranscriptSRT);
    ui.btnVideoExportJson?.addEventListener("click", exportTranscriptJSON);

    // Drag & Drop support over camera wrapper
    if (ui.cameraWrapper) {
      ui.cameraWrapper.addEventListener("dragover", (e) => {
        e.preventDefault();
        ui.cameraWrapper.classList.add("drag-over");
      });
      ui.cameraWrapper.addEventListener("dragleave", () => {
        ui.cameraWrapper.classList.remove("drag-over");
      });
      ui.cameraWrapper.addEventListener("drop", (e) => {
        e.preventDefault();
        ui.cameraWrapper.classList.remove("drag-over");
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith("video/")) {
          startVideoDetection(file);
        }
      });
    }
  }

  return {
    startVideoDetection,
    stopVideoDetection,
    recordTranscriptFrame,
    updateVideoButtonLabel,
    bindVideoEvents,
    exportTranscriptSRT,
    exportTranscriptJSON
  };
}
