/**
 * Developer Telemetry & Personal Calibration Mode:
 * - Displays real-time normalized hand features (scale, curls, distances, handedness, motion)
 * - Records anonymized 21-landmark samples (zero video saved) into the local ML prototype classifier
 * - Exports / Imports calibration dataset JSON
 */

export function createCalibrationController({ state, ui, mlClassifier, t, showToast }) {
  function updateVisibility(visible) {
    if (ui.calibrationCard) {
      ui.calibrationCard.hidden = !visible;
    }
    if (visible) {
      renderStats();
    }
  }

  function renderStats() {
    if (!ui.calibrationStats) return;
    const stats = mlClassifier.getStats();
    ui.calibrationStats.textContent = t("calibrationSamplesCount", {
      count: stats.totalSamples,
      classes: stats.classes
    });
  }

  function updateTelemetry({ features, handedness, motion, backend }) {
    if (!state.debugMode || !ui.calibrationTelemetry) return;

    if (!features) {
      ui.calibrationTelemetry.textContent = `Backend: ${backend || "—"} | ${t("detectedNoHand")}`;
      return;
    }

    const d = features.distances;
    const lines = [
      `Backend: ${backend || "—"} | Hand: ${handedness || (features.isRightHand ? "Right*" : "Left*")}`,
      `palmScale: ${d.palmScale.toFixed(3)} | extCount: ${features.extCount} | tight: ${features.fingersTight}`,
      `ext [T,I,M,R,P]: ${[
        features.thumb.extended,
        features.index.extended,
        features.middle.extended,
        features.ring.extended,
        features.pinky.extended
      ].map((v) => (v ? "1" : "0")).join("")}`,
      `normDist TI:${d.thumbIndex.toFixed(2)} IM:${d.indexMiddle.toFixed(2)} TP:${d.thumbPalm.toFixed(2)}`,
      `curl I:${features.index.curl.toFixed(2)} M:${features.middle.curl.toFixed(2)} | dir I(down:${features.index.pointingDown ? 1 : 0},side:${features.index.pointingSideways ? 1 : 0})`,
      motion
        ? `motion: J:${motion.isJMotion ? 1 : 0} Z:${motion.isZMotion ? 1 : 0} Ç:${motion.isCedillaMotion ? 1 : 0} H:${motion.isHRotation ? 1 : 0} K:${motion.isKUpward ? 1 : 0}`
        : "motion: —"
    ];
    ui.calibrationTelemetry.textContent = lines.join("\n");
  }

  function bindEvents() {
    ui.btnCalibrationCapture?.addEventListener("click", () => {
      const label = (ui.calibrationLabelInput?.value || "").trim().toUpperCase();
      if (!label) {
        showToast(t("calibrationNeedLabel"));
        return;
      }
      if (!state.lastLandmarks) {
        showToast(t("detectedNoHand"));
        return;
      }

      const isLeft = state.lastHandedness
        ? state.lastHandedness === "Left"
        : !(state.lastFeatures?.isRightHand ?? true);

      const ok = mlClassifier.addSample(label, state.lastLandmarks, {
        lang: state.signLanguageId,
        mode: state.recognitionMode,
        isLeftHand: isLeft
      });

      if (ok) {
        renderStats();
        showToast(t("calibrationSaved", { label }));
      }
    });

    ui.btnCalibrationExport?.addEventListener("click", () => {
      const json = mlClassifier.exportJSON();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lexis-ai-landmarks-dataset-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(t("toastExported"));
    });

    ui.btnCalibrationImport?.addEventListener("click", () => {
      ui.calibrationImportInput?.click();
    });

    ui.calibrationImportInput?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const count = mlClassifier.importJSON(text);
        renderStats();
        showToast(t("calibrationImported", { count }));
      } catch {
        showToast(t("calibrationInvalidJson"));
      }
      e.target.value = "";
    });

    ui.btnCalibrationClear?.addEventListener("click", () => {
      mlClassifier.clearSamples();
      renderStats();
      showToast(t("calibrationCleared"));
    });
  }

  return {
    updateVisibility,
    updateTelemetry,
    renderStats,
    bindEvents
  };
}
