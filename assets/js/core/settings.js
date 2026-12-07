import { SETTING_PRESETS } from "./constants.js";

const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function createSettingsController({
  state,
  ui,
  defaultSettings,
  settingsStorageKey,
  t,
  showToastKey,
  applyTheme,
  applyHighContrast,
  applySentenceFontSize,
  applyUiLocale,
  applyMirroring,
  onHoldDurationChanged,
  onDebugModeChanged,
  saveSettings,
  playDetectionSound
}) {
  let previouslyFocusedEl = null;

  function readStoredSettings() {
    try {
      const raw = localStorage.getItem(settingsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaultSettings, ...parsed };
      }
    } catch {
      // Ignore
    }
    return { ...defaultSettings };
  }

  function persistSettings() {
    saveSettings({
      holdDurationMs: state.holdDurationMs,
      minConfidence: state.minConfidence,
      autoAddConfidence: state.autoAddConfidence,
      cooldownMs: state.cooldownMs,
      detectionSmoothing: state.detectionSmoothing,
      darkMode: state.darkMode,
      highContrast: state.highContrast,
      soundFeedback: state.soundFeedback,
      hapticFeedback: state.hapticFeedback,
      uiLocale: state.uiLocale,
      dominantHand: state.dominantHand,
      mirrorCamera: state.mirrorCamera,
      showSkeleton: state.showSkeleton,
      showFramingGuide: state.showFramingGuide,
      cameraQuality: state.cameraQuality,
      handsFreeSpaceMs: state.handsFreeSpaceMs,
      handsFreeGestures: state.handsFreeGestures,
      autoSpeakWord: state.autoSpeakWord,
      ttsVoice: state.ttsVoice,
      ttsRate: state.ttsRate,
      ttsPitch: state.ttsPitch,
      sentenceFontSize: state.sentenceFontSize,
      debugMode: state.debugMode
    });
  }

  function updateRangeFill(input) {
    if (!input) return;
    const min = parseFloat(input.min) || 0;
    const max = parseFloat(input.max) || 100;
    const val = parseFloat(input.value) || 0;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.setProperty("--range-fill", `${pct.toFixed(1)}%`);
  }

  function updateAllRangeFills() {
    [
      ui.settingHoldDuration,
      ui.settingMinConfidence,
      ui.settingAutoAddConfidence,
      ui.settingCooldown,
      ui.settingDetectionSmoothing,
      ui.settingHandsFreeSpace,
      ui.settingTtsRate,
      ui.settingSentenceFontSize
    ].forEach(updateRangeFill);
  }

  function syncActivePresetUI() {
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      const p = SETTING_PRESETS[btn.dataset.preset];
      const matches = Boolean(
        p &&
        state.holdDurationMs === p.holdDurationMs &&
        Math.round(state.minConfidence * 100) === Math.round(p.minConfidence * 100) &&
        Math.round(state.autoAddConfidence * 100) === Math.round(p.autoAddConfidence * 100) &&
        state.cooldownMs === p.cooldownMs &&
        state.detectionSmoothing === p.detectionSmoothing
      );
      btn.classList.toggle("active", matches);
      btn.setAttribute("aria-pressed", String(matches));
    });
  }

  function renderSettingsValues() {
    if (ui.settingHoldDurationValue) ui.settingHoldDurationValue.textContent = `${(state.holdDurationMs / 1000).toFixed(1)}s`;
    if (ui.settingMinConfidenceValue) ui.settingMinConfidenceValue.textContent = `${Math.round(state.minConfidence * 100)}%`;
    if (ui.settingAutoAddConfidenceValue) ui.settingAutoAddConfidenceValue.textContent = `${Math.round(state.autoAddConfidence * 100)}%`;
    if (ui.settingCooldownValue) ui.settingCooldownValue.textContent = `${(state.cooldownMs / 1000).toFixed(1)}s`;
    if (ui.settingDetectionSmoothingValue) ui.settingDetectionSmoothingValue.textContent = `${state.detectionSmoothing} ${t("framesUnit")}`;
    if (ui.settingHandsFreeSpaceValue) {
      ui.settingHandsFreeSpaceValue.textContent = state.handsFreeSpaceMs > 0
        ? `${(state.handsFreeSpaceMs / 1000).toFixed(1)}s`
        : t("offLabel");
    }
    if (ui.settingTtsRateValue) ui.settingTtsRateValue.textContent = `${Number(state.ttsRate).toFixed(2)}x`;
    if (ui.settingSentenceFontSizeValue) ui.settingSentenceFontSizeValue.textContent = `${state.sentenceFontSize}%`;
    syncActivePresetUI();
  }

  function applySettings(settings) {
    state.holdDurationMs = settings.holdDurationMs;
    state.minConfidence = settings.minConfidence;
    // Enforce invariant: autoAddConfidence >= minConfidence
    state.autoAddConfidence = Math.max(settings.autoAddConfidence, settings.minConfidence);
    state.cooldownMs = settings.cooldownMs;
    state.detectionSmoothing = settings.detectionSmoothing;
    state.darkMode = settings.darkMode ?? defaultSettings.darkMode;
    state.highContrast = settings.highContrast ?? defaultSettings.highContrast;
    state.soundFeedback = settings.soundFeedback ?? defaultSettings.soundFeedback;
    state.hapticFeedback = settings.hapticFeedback ?? defaultSettings.hapticFeedback;
    state.uiLocale = settings.uiLocale ?? defaultSettings.uiLocale;
    state.dominantHand = settings.dominantHand ?? defaultSettings.dominantHand;
    state.mirrorCamera = settings.mirrorCamera ?? defaultSettings.mirrorCamera;
    state.showSkeleton = settings.showSkeleton ?? defaultSettings.showSkeleton;
    state.showFramingGuide = settings.showFramingGuide ?? defaultSettings.showFramingGuide;
    state.cameraQuality = settings.cameraQuality ?? defaultSettings.cameraQuality;
    state.handsFreeSpaceMs = settings.handsFreeSpaceMs ?? defaultSettings.handsFreeSpaceMs;
    state.handsFreeGestures = settings.handsFreeGestures ?? defaultSettings.handsFreeGestures;
    state.autoSpeakWord = settings.autoSpeakWord ?? defaultSettings.autoSpeakWord;
    state.ttsVoice = settings.ttsVoice ?? defaultSettings.ttsVoice;
    state.ttsRate = settings.ttsRate ?? defaultSettings.ttsRate;
    state.ttsPitch = settings.ttsPitch ?? defaultSettings.ttsPitch;
    state.sentenceFontSize = settings.sentenceFontSize ?? defaultSettings.sentenceFontSize;
    state.debugMode = settings.debugMode ?? defaultSettings.debugMode;

    if (ui.settingHoldDuration) ui.settingHoldDuration.value = state.holdDurationMs;
    if (ui.settingMinConfidence) ui.settingMinConfidence.value = Math.round(state.minConfidence * 100);
    if (ui.settingAutoAddConfidence) ui.settingAutoAddConfidence.value = Math.round(state.autoAddConfidence * 100);
    if (ui.settingCooldown) ui.settingCooldown.value = state.cooldownMs;
    if (ui.settingDetectionSmoothing) ui.settingDetectionSmoothing.value = state.detectionSmoothing;
    if (ui.settingDarkMode) ui.settingDarkMode.checked = state.darkMode;
    if (ui.settingHighContrast) ui.settingHighContrast.checked = state.highContrast;
    if (ui.settingSoundFeedback) ui.settingSoundFeedback.checked = state.soundFeedback;
    if (ui.settingHapticFeedback) ui.settingHapticFeedback.checked = state.hapticFeedback;
    if (ui.settingUiLanguage) ui.settingUiLanguage.value = state.uiLocale;
    if (ui.settingDominantHand) ui.settingDominantHand.value = state.dominantHand;
    if (ui.settingCameraQuality) ui.settingCameraQuality.value = state.cameraQuality;
    if (ui.settingMirrorCamera) ui.settingMirrorCamera.checked = state.mirrorCamera;
    if (ui.settingShowSkeleton) ui.settingShowSkeleton.checked = state.showSkeleton;
    if (ui.settingShowFramingGuide) ui.settingShowFramingGuide.checked = state.showFramingGuide;
    if (ui.settingHandsFreeSpace) ui.settingHandsFreeSpace.value = state.handsFreeSpaceMs;
    if (ui.settingHandsFreeGestures) ui.settingHandsFreeGestures.checked = state.handsFreeGestures;
    if (ui.settingAutoSpeakWord) ui.settingAutoSpeakWord.checked = state.autoSpeakWord;
    if (ui.settingTtsVoice) ui.settingTtsVoice.value = state.ttsVoice;
    if (ui.settingTtsRate) ui.settingTtsRate.value = state.ttsRate;
    if (ui.settingSentenceFontSize) ui.settingSentenceFontSize.value = state.sentenceFontSize;
    if (ui.settingDebugMode) ui.settingDebugMode.checked = state.debugMode;

    applyTheme(state.darkMode);
    applyHighContrast?.(state.highContrast);
    applySentenceFontSize?.(state.sentenceFontSize);
    applyMirroring?.();
    onHoldDurationChanged?.();
    onDebugModeChanged?.(state.debugMode);
    renderSettingsValues();
    updateAllRangeFills();
  }

  function applyPreset(presetName) {
    const preset = SETTING_PRESETS[presetName];
    if (!preset) return;
    applySettings({ ...state, ...preset });
    persistSettings();
    showToastKey("settingSaved");
  }

  function resetSettings() {
    applySettings(defaultSettings);
    applyUiLocale?.(defaultSettings.uiLocale);
    persistSettings();
    showToastKey("settingsReset");
  }

  function handleModalTabTrap(e) {
    if (!state.settingsOpen || e.key !== "Tab") return;
    const modal = ui.settingsOverlay?.querySelector(".modal");
    if (!modal) return;

    const focusables = Array.from(modal.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => !el.disabled && el.offsetParent !== null
    );
    if (!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function openSettings() {
    previouslyFocusedEl = document.activeElement;
    state.settingsOpen = true;
    ui.settingsOverlay.hidden = false;
    requestAnimationFrame(() => {
      ui.settingsOverlay.classList.add("show");
      ui.btnCloseSettings?.focus();
    });
  }

  function closeSettings() {
    state.settingsOpen = false;
    ui.settingsOverlay.classList.remove("show");
    setTimeout(() => {
      ui.settingsOverlay.hidden = true;
      if (previouslyFocusedEl && typeof previouslyFocusedEl.focus === "function") {
        previouslyFocusedEl.focus();
      }
    }, 250);
  }

  function bindSettingsEvents() {
    ui.btnSettings?.addEventListener("click", openSettings);
    ui.btnCloseSettings?.addEventListener("click", closeSettings);
    ui.settingsOverlay?.addEventListener("click", (e) => {
      if (e.target === ui.settingsOverlay) closeSettings();
    });

    // Presets
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });

    ui.settingHoldDuration?.addEventListener("input", (e) => {
      state.holdDurationMs = parseInt(e.target.value, 10);
      updateRangeFill(e.target);
      renderSettingsValues();
      onHoldDurationChanged?.();
      persistSettings();
    });

    ui.settingMinConfidence?.addEventListener("input", (e) => {
      state.minConfidence = parseInt(e.target.value, 10) / 100;
      if (state.autoAddConfidence < state.minConfidence) {
        state.autoAddConfidence = state.minConfidence;
        if (ui.settingAutoAddConfidence) {
          ui.settingAutoAddConfidence.value = Math.round(state.autoAddConfidence * 100);
          updateRangeFill(ui.settingAutoAddConfidence);
        }
      }
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingAutoAddConfidence?.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10) / 100;
      state.autoAddConfidence = Math.max(val, state.minConfidence);
      e.target.value = Math.round(state.autoAddConfidence * 100);
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingCooldown?.addEventListener("input", (e) => {
      state.cooldownMs = parseInt(e.target.value, 10);
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingDetectionSmoothing?.addEventListener("input", (e) => {
      state.detectionSmoothing = parseInt(e.target.value, 10);
      state.smoothingBuffer = [];
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingHandsFreeSpace?.addEventListener("input", (e) => {
      state.handsFreeSpaceMs = parseInt(e.target.value, 10);
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingTtsRate?.addEventListener("input", (e) => {
      state.ttsRate = parseFloat(e.target.value);
      updateRangeFill(e.target);
      renderSettingsValues();
      persistSettings();
    });

    ui.settingSentenceFontSize?.addEventListener("input", (e) => {
      state.sentenceFontSize = parseInt(e.target.value, 10);
      updateRangeFill(e.target);
      renderSettingsValues();
      applySentenceFontSize?.(state.sentenceFontSize);
      persistSettings();
    });

    ui.settingUiLanguage?.addEventListener("change", (e) => {
      state.uiLocale = e.target.value;
      applyUiLocale?.(state.uiLocale);
      persistSettings();
    });

    ui.settingDominantHand?.addEventListener("change", (e) => {
      state.dominantHand = e.target.value;
      persistSettings();
    });

    ui.settingCameraQuality?.addEventListener("change", (e) => {
      state.cameraQuality = e.target.value;
      persistSettings();
    });

    ui.settingTtsVoice?.addEventListener("change", (e) => {
      state.ttsVoice = e.target.value;
      persistSettings();
    });

    ui.settingDarkMode?.addEventListener("change", (e) => {
      applyTheme(e.target.checked);
      persistSettings();
    });

    ui.settingHighContrast?.addEventListener("change", (e) => {
      state.highContrast = e.target.checked;
      applyHighContrast?.(state.highContrast);
      persistSettings();
    });

    ui.settingSoundFeedback?.addEventListener("change", (e) => {
      state.soundFeedback = e.target.checked;
      persistSettings();
      if (e.target.checked) playDetectionSound();
    });

    ui.settingHapticFeedback?.addEventListener("change", (e) => {
      state.hapticFeedback = e.target.checked;
      persistSettings();
    });

    ui.settingMirrorCamera?.addEventListener("change", (e) => {
      state.mirrorCamera = e.target.checked;
      applyMirroring?.();
      persistSettings();
    });

    ui.settingShowSkeleton?.addEventListener("change", (e) => {
      state.showSkeleton = e.target.checked;
      persistSettings();
    });

    ui.settingShowFramingGuide?.addEventListener("change", (e) => {
      state.showFramingGuide = e.target.checked;
      persistSettings();
    });

    ui.settingHandsFreeGestures?.addEventListener("change", (e) => {
      state.handsFreeGestures = e.target.checked;
      persistSettings();
    });

    ui.settingAutoSpeakWord?.addEventListener("change", (e) => {
      state.autoSpeakWord = e.target.checked;
      persistSettings();
    });

    ui.settingDebugMode?.addEventListener("change", (e) => {
      state.debugMode = e.target.checked;
      onDebugModeChanged?.(state.debugMode);
      persistSettings();
    });

    ui.btnResetSettings?.addEventListener("click", resetSettings);

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.settingsOpen) {
        closeSettings();
      } else {
        handleModalTabTrap(e);
      }
    });
  }

  return {
    readStoredSettings,
    persistSettings,
    applySettings,
    renderSettingsValues,
    resetSettings,
    openSettings,
    closeSettings,
    bindSettingsEvents
  };
}
