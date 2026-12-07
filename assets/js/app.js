import {
  STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  FALLBACK_LOCALE,
  DEFAULT_SETTINGS,
  SIGN_LANGUAGES,
  UI_LOCALES
} from "./core/constants.js";
import { createInitialState } from "./core/state.js";
import { getUIRefs } from "./core/ui.js";
import {
  classifyGesture,
  createTrajectoryTracker,
  detectCommandGesture
} from "./core/classifier.js";
import { createMLClassifier } from "./core/ml-classifier.js";
import { smoothDetection } from "./core/detection-smoothing.js";
import { createHandTracker } from "./core/hand-tracker.js";
import { createCanvasRenderer } from "./core/canvas-renderer.js";
import { createTimelineController } from "./core/timeline.js";
import { createAudioController } from "./core/audio.js";
import { createFeedbackController } from "./core/feedback.js";
import { createSessionController } from "./core/session.js";
import { createFullscreenController } from "./core/fullscreen.js";
import { createTextOutputController } from "./core/text-output.js";
import { createSettingsController } from "./core/settings.js";
import { createGestureController } from "./core/gestures.js";
import { createCameraController } from "./core/camera-controller.js";
import { createVideoController } from "./core/video-controller.js";
import { createReverseTranslator } from "./core/reverse-translator.js";
import { createPracticeController } from "./core/practice-mode.js";
import { createConversationController } from "./core/conversation-mode.js";
import { createCalibrationController } from "./core/calibration-debug.js";
import { renderAllIcons } from "./core/icons.js";
import { SIGN_GESTURES, SIGN_NUMBERS, SIGN_WORDS } from "./data/sign-gestures.js";
import { suggestWords, applyWordSuggestion } from "./data/pt-dictionary.js";
import { I18N } from "./data/i18n.js";

// ─── Local Offline-Proof SVG Icons Helper ─────────────────────
function refreshIcons(root = document) {
  renderAllIcons(root || document);
}

const state = createInitialState(DEFAULT_SETTINGS);
const ui = getUIRefs(document);
const metaDescription = document.querySelector('meta[name="description"]');

const feedbackController = createFeedbackController(ui);
const audioController = createAudioController(state);
const { playTone, playAutoAddSound, playDetectionSound, playSuccessChord, vibrate } = audioController;
const sessionController = createSessionController(state, ui);
const { startSessionTimer, stopSessionTimer, resetSessionStats, getSessionSummary } = sessionController;
const { exitFullscreen, toggleFullscreen } = createFullscreenController(state, document);
const mlClassifier = createMLClassifier();
const trajectoryTracker = createTrajectoryTracker(24);
const timelineController = createTimelineController(ui.detectionTimeline);

let settingsController = null;
let cameraController = null;
let videoController = null;
let reverseTranslator = null;
let practiceController = null;
let conversationController = null;
let calibrationController = null;

function interpolate(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (fullMatch, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : fullMatch
  );
}

function dictionary(locale) {
  return I18N[locale] || I18N[FALLBACK_LOCALE];
}

function t(key, vars = {}) {
  const scoped = dictionary(state.locale);
  const fallback = dictionary(FALLBACK_LOCALE);
  const text = scoped[key] ?? fallback[key] ?? key;
  return interpolate(text, vars);
}

const renderer = createCanvasRenderer(ui.canvas, state, t);

function getSignLanguageById(id) {
  return SIGN_LANGUAGES.find((item) => item.id === id) || SIGN_LANGUAGES[0];
}

function getActiveSignLanguage() {
  return getSignLanguageById(state.signLanguageId);
}

function resolveActiveLocale() {
  if (state.uiLocale && state.uiLocale !== "auto" && I18N[state.uiLocale]) {
    return state.uiLocale;
  }
  return getActiveSignLanguage().locale;
}

function readStoredSignLanguage() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value && SIGN_LANGUAGES.some((item) => item.id === value && item.available !== false)) {
      return value;
    }
  } catch {
    // Ignore
  }
  return SIGN_LANGUAGES[0].id;
}

function saveSignLanguage(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore
  }
}

function writeSettingsStorage(settings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

function showToast(message) {
  feedbackController.showToast(message);
}

function showToastKey(key, vars = {}) {
  showToast(t(key, vars));
}

function spawnConfetti() {
  feedbackController.spawnConfetti(document);
}

function flashCameraConfirm() {
  ui.cameraWrapper?.classList.remove("confirm-flash");
  void ui.cameraWrapper?.offsetWidth;
  ui.cameraWrapper?.classList.add("confirm-flash");
}

function formatCharacterCount(count) {
  const unit = count === 1 ? t("characterSingular") : t("characterPlural");
  return `${count} ${unit}`;
}

function setLoad(progress, key, vars = {}) {
  state.loadingProgress = progress;
  state.loadStatusKey = key;
  state.loadStatusVars = vars;

  if (ui.loadFill) ui.loadFill.style.width = `${progress}%`;
  ui.loadingOverlay?.querySelector(".loading-bar")?.setAttribute("aria-valuenow", String(progress));
  if (ui.loadStatus) ui.loadStatus.textContent = t(key, vars);
}

function hideLoading() {
  if (!state.loadingVisible) return;
  state.loadingVisible = false;
  ui.loadingOverlay?.classList.add("hidden");
  setTimeout(() => ui.loadingOverlay?.remove(), 320);
}

function renderStatus() {
  const text = t(state.statusKey, state.statusVars);
  if (ui.statusText) ui.statusText.textContent = text;
  if (ui.statusDot) {
    ui.statusDot.className = "dot";
    if (state.statusMode === "live") ui.statusDot.classList.add("live");
    if (state.statusMode === "loading") ui.statusDot.classList.add("loading");
  }
}

function setStatus(mode, key, vars = {}) {
  state.statusMode = mode;
  state.statusKey = key;
  state.statusVars = vars;
  renderStatus();
}

function updateStartButtonLabel() {
  if (!ui.btnStart) return;
  if (state.isStartingCamera) {
    ui.btnStart.innerHTML = `<span class="btn-icon"><i data-lucide="loader" class="lucide-icon lucide-spin"></i></span> ${t("btnStarting")}`;
  } else if (state.isRunning && !state.isVideoMode) {
    ui.btnStart.innerHTML = `<span class="btn-icon"><i data-lucide="square" class="lucide-icon"></i></span> ${t("btnStop")}`;
  } else {
    ui.btnStart.innerHTML = `<span class="btn-icon"><i data-lucide="play" class="lucide-icon"></i></span> ${t("btnStart")}`;
  }
  refreshIcons();
}

// ─── Text Output & Saved Phrases ──────────────────────────────
const textOutput = createTextOutputController({
  state,
  getActiveSignLanguage,
  showToastKey,
  t,
  onSpeakingChange: (speaking) => {
    if (ui.btnSpeakText) {
      ui.btnSpeakText.textContent = speaking ? t("btnStopSpeak") : t("btnSpeak");
    }
    ui.btnSpeak?.classList.toggle("is-speaking", speaking);
  }
});

function populateTtsVoices() {
  if (!ui.settingTtsVoice) return;
  const voices = textOutput.getAvailableVoices();
  const current = state.ttsVoice;
  ui.settingTtsVoice.innerHTML = `<option value="">${t("ttsDefaultVoice")}</option>`;
  voices.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.name;
    opt.textContent = `${v.name} (${v.lang})`;
    ui.settingTtsVoice.appendChild(opt);
  });
  ui.settingTtsVoice.value = current || "";
}

function renderSavedPhrases() {
  if (!ui.savedPhrasesRow || !ui.savedPhrasesBox) return;
  const phrases = textOutput.loadSavedPhrases();
  ui.savedPhrasesBox.hidden = phrases.length === 0;
  ui.savedPhrasesRow.innerHTML = "";

  phrases.forEach((phrase, idx) => {
    const wrap = document.createElement("div");
    wrap.className = "saved-phrase-chip";

    const btnLoad = document.createElement("button");
    btnLoad.type = "button";
    btnLoad.className = "saved-phrase-text";
    btnLoad.textContent = phrase;
    btnLoad.addEventListener("click", () => {
      pushUndoState();
      state.sentence = phrase;
      updateSentenceDisplay();
    });

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "saved-phrase-del";
    btnDel.textContent = "×";
    btnDel.setAttribute("aria-label", "Remover frase salva");
    btnDel.addEventListener("click", () => {
      textOutput.deleteSavedPhrase(idx);
      renderSavedPhrases();
    });

    wrap.appendChild(btnLoad);
    wrap.appendChild(btnDel);
    ui.savedPhrasesRow.appendChild(wrap);
  });
}

// ─── Sentence Editor, Undo/Redo & Word Autocomplete ───────────
function pushUndoState() {
  state.undoStack.push(state.sentence);
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
}

function undoSentence() {
  if (!state.undoStack.length) return;
  state.redoStack.push(state.sentence);
  state.sentence = state.undoStack.pop();
  updateSentenceDisplay();
}

function redoSentence() {
  if (!state.redoStack.length) return;
  state.undoStack.push(state.sentence);
  state.sentence = state.redoStack.pop();
  updateSentenceDisplay();
}

function renderWordSuggestions() {
  if (!ui.suggestionsBar) return;
  const suggestions = suggestWords(state.sentence, state.locale, 5);
  if (!suggestions.length) {
    ui.suggestionsBar.hidden = true;
    ui.suggestionsBar.innerHTML = "";
    return;
  }

  ui.suggestionsBar.hidden = false;
  ui.suggestionsBar.innerHTML = "";
  suggestions.forEach((word) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "suggestion-chip";
    chip.textContent = word;
    chip.addEventListener("click", () => {
      pushUndoState();
      state.sentence = applyWordSuggestion(state.sentence, word);
      updateSentenceDisplay();
      playDetectionSound();
      if (state.autoSpeakWord) {
        textOutput.speakText(word);
      }
    });
    ui.suggestionsBar.appendChild(chip);
  });
}

function updateSentenceDisplay() {
  const text = state.sentence || "";
  if (ui.sentenceInput && ui.sentenceInput.value !== text) {
    ui.sentenceInput.value = text;
  }
  if (ui.sentenceCount) {
    ui.sentenceCount.textContent = formatCharacterCount(text.length);
  }
  renderWordSuggestions();
  syncActionButtons();
  conversationController?.syncToolbarState?.();
}

function syncActionButtons() {
  const hasText = state.sentence.trim().length > 0;
  const anyText = state.sentence.length > 0;

  if (ui.btnAdd) ui.btnAdd.disabled = !state.isRunning || !state.currentLetter;
  if (ui.btnSpace) ui.btnSpace.disabled = !state.isRunning && !anyText;
  if (ui.btnBackspace) ui.btnBackspace.disabled = !anyText;
  if (ui.btnUndo) ui.btnUndo.disabled = state.undoStack.length === 0;
  if (ui.btnClear) ui.btnClear.disabled = !anyText;
  if (ui.btnCopy) ui.btnCopy.disabled = !hasText;
  if (ui.btnSpeak) ui.btnSpeak.disabled = !hasText;
  if (ui.btnGiantDisplay) ui.btnGiantDisplay.disabled = !hasText;
  if (ui.btnSavePhrase) ui.btnSavePhrase.disabled = !hasText;
  if (ui.btnExportImg) ui.btnExportImg.disabled = !hasText;
  if (ui.btnExportBilingual) ui.btnExportBilingual.disabled = !hasText;
  if (ui.btnExportTxt) ui.btnExportTxt.disabled = !hasText;
  if (ui.btnShare) ui.btnShare.disabled = !hasText;
}

function updateStats() {
  if (ui.statLetters) ui.statLetters.textContent = String(state.totalDetections);
  const avg = state.totalDetections > 0
    ? Math.round((state.totalConfidence / state.totalDetections) * 100)
    : 0;
  if (ui.statConf) ui.statConf.textContent = `${avg}%`;
  if (ui.statLpm) ui.statLpm.textContent = String(sessionController.getSignsPerMinute());
}

function updateHistoryDisplay() {
  if (!ui.historyRow) return;
  if (state.detectionHistory.length === 0) {
    ui.historyRow.innerHTML = `<span class="muted">${t("historyEmpty")}</span>`;
    return;
  }
  ui.historyRow.innerHTML = "";
  state.detectionHistory.forEach((value, index) => {
    const chip = document.createElement("span");
    chip.className = `history-chip${index === 0 ? " recent" : ""}`;
    chip.textContent = value;
    ui.historyRow.appendChild(chip);
  });
}

function addToHistory(sign) {
  state.detectionHistory.unshift(sign);
  if (state.detectionHistory.length > 14) state.detectionHistory.pop();
  updateHistoryDisplay();
}

function addLetterToSentence(sign, confidence = state.confidence, source = "manual") {
  if (!sign) return;

  pushUndoState();
  const isWord = sign.length > 1;
  if (isWord && state.sentence.length > 0 && !state.sentence.endsWith(" ")) {
    state.sentence += " ";
  }
  state.sentence += isWord ? `${sign} ` : sign;

  state.totalDetections += 1;
  state.totalConfidence += confidence;
  if (!state.letterStats[sign]) {
    state.letterStats[sign] = { count: 0, totalConf: 0 };
  }
  state.letterStats[sign].count += 1;
  state.letterStats[sign].totalConf += confidence;

  updateSentenceDisplay();
  updateStats();
  addToHistory(sign);
  flashCameraConfirm();

  if (source === "auto") {
    playAutoAddSound();
    showToastKey("toastAutoAdded", { letter: sign });
  } else {
    playDetectionSound();
  }

  if (isWord && state.autoSpeakWord) {
    textOutput.speakText(sign);
  }

  if (state.totalDetections > 0 && state.totalDetections % 10 === 0) {
    spawnConfetti();
  }
}

function addSpaceToSentence({ silent = false } = {}) {
  const trimmed = state.sentence.trim();
  const hasWord = trimmed.length > 0 && !state.sentence.endsWith(" ");
  if (!hasWord) return;

  pushUndoState();
  const words = trimmed.split(/\s+/);
  const lastWord = words[words.length - 1];

  state.sentence += " ";
  updateSentenceDisplay();

  if (!silent) {
    playTone(523, 90, "sine");
    vibrate(25);
  }
  if (state.autoSpeakWord && lastWord) {
    textOutput.speakText(lastWord);
  }
}

function removeLastChar() {
  if (!state.sentence.length) return;
  pushUndoState();
  state.sentence = state.sentence.slice(0, -1);
  updateSentenceDisplay();
}

function removeLastWord() {
  if (!state.sentence.length) return;
  pushUndoState();
  state.sentence = state.sentence.replace(/\S+\s*$/, "");
  updateSentenceDisplay();
}

function clearSentence({ silent = false } = {}) {
  if (!state.sentence.length) return;
  pushUndoState();
  state.sentence = "";
  updateSentenceDisplay();
  if (!silent) {
    showToastKey("toastTextCleared");
  }
}

function renderSessionSummary() {
  if (!ui.sessionSummaryBox) return;
  const summary = getSessionSummary();
  if (summary.totalDetections === 0) {
    ui.sessionSummaryBox.hidden = true;
    return;
  }

  const topList = summary.topSigns
    .map((s) => `<span class="summary-chip">${s.letter} ×${s.count} (${s.avgConfidence}%)</span>`)
    .join("");

  ui.sessionSummaryBox.hidden = false;
  ui.sessionSummaryBox.innerHTML = `
    <div class="summary-head"><strong>${t("sessionSummaryTitle")}</strong> · ${summary.signsPerMinute} ${t("statLpmLabel")}</div>
    <div class="summary-chips">${topList}</div>
  `;
}

// ─── Reference Grid (Alphabet / Numbers / Words + Mastery) ────
function getCurrentReferenceMap() {
  if (state.recognitionMode === "numbers") {
    return SIGN_NUMBERS[state.signLanguageId] || SIGN_NUMBERS.libras;
  }
  if (state.recognitionMode === "words") {
    return SIGN_WORDS[state.signLanguageId] || SIGN_WORDS.libras;
  }
  return (SIGN_GESTURES[state.signLanguageId] || SIGN_GESTURES.libras).alphabet;
}

function buildReferenceGrid() {
  if (!ui.alphabetGrid) return;
  const activeKey = ui.refLetter?.textContent || "A";
  const map = getCurrentReferenceMap();
  const keys = Object.keys(map);
  const mastery = practiceController?.getMastery() || {};

  ui.alphabetGrid.innerHTML = "";
  ui.alphabetGrid.classList.toggle("is-words-grid", state.recognitionMode === "words");

  for (const key of keys) {
    const info = map[key];
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "letter-chip";
    chip.dataset.letter = key;
    chip.title = info.desc || key;

    const practicedCount = mastery[key] || 0;
    if (practicedCount >= 3) chip.classList.add("mastered");
    else if (practicedCount >= 1) chip.classList.add("practiced");

    if (info.icon) {
      chip.innerHTML = `<span class="chip-letter">${key}</span><img class="chip-icon hand-icon" src="${info.icon}" alt="${key}" aria-hidden="true">`;
    } else if (info.emoji) {
      chip.innerHTML = `<span class="chip-letter">${key}</span><span class="chip-emoji" aria-hidden="true">${info.emoji}</span>`;
    } else {
      chip.textContent = key;
    }

    if (info.dynamic) {
      const dot = document.createElement("span");
      dot.className = "chip-dynamic-dot";
      dot.title = t("dynamicBadge");
      chip.appendChild(dot);
    }

    chip.classList.toggle("active", key === activeKey);
    chip.addEventListener("click", () => {
      state.manualRefLocked = true;
      showReference(key);
    });
    ui.alphabetGrid.appendChild(chip);
  }
}

function showReference(key) {
  const map = getCurrentReferenceMap();
  const info = map[key];
  if (!key || !info || !ui.referenceCard) return;

  state.lastDisplayedRef = key;
  ui.referenceCard.hidden = false;
  ui.refLetter.textContent = key;

  if (ui.refDynamicBadge) {
    ui.refDynamicBadge.hidden = !info.dynamic;
    ui.refDynamicBadge.textContent = t("dynamicBadge");
  }

  if (info.icon) {
    ui.refEmoji.innerHTML = `<img class="ref-svg-img hand-icon" src="${info.icon}" alt="${key}">`;
  } else {
    ui.refEmoji.textContent = info.emoji || "✋";
  }
  ui.refDesc.textContent = info.desc || t("referenceDescription", { letter: key, language: getActiveSignLanguage().label });

  ui.alphabetGrid?.querySelectorAll(".letter-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.letter === key);
  });
}

// ─── Unified Detection Display & Auto-Add (Bug-fixed!) ────────
function updateDetectedDisplay(letter, confidence, holdProgress = 0, holdMessage = t("holdToAutoAdd"), candidates = []) {
  ui.detectedDisplay.hidden = false;

  if (ui.detectedLetter.textContent !== (letter || "?")) {
    ui.detectedLetter.style.transform = "scale(1.14)";
    setTimeout(() => {
      ui.detectedLetter.style.transform = "scale(1)";
    }, 140);
  }

  const confPct = Math.round((confidence || 0) * 100);
  const holdPct = Math.round((holdProgress || 0) * 100);

  ui.detectedLetter.textContent = letter || "?";
  ui.detectedWord.textContent = letter
    ? t("confidencePattern", { value: confPct })
    : t("detectedNoDetection");

  ui.confFill.style.width = `${confPct}%`;
  ui.confProgressBar?.setAttribute("aria-valuenow", String(confPct));

  ui.holdFill.style.width = `${holdPct}%`;
  ui.holdProgressBar?.setAttribute("aria-valuenow", String(holdPct));
  ui.holdLabel.textContent = holdMessage;

  if (candidates.length > 1) {
    ui.candidatesPanel.hidden = false;
    ui.candidatesList.innerHTML = candidates
      .map((c) => {
        const pct = Math.round(c.confidence * 100);
        const isTop = c.letter === letter;
        return `<div class="candidate-row${isTop ? " candidate-top" : ""}">
          <span class="candidate-letter">${c.letter}</span>
          <div class="candidate-bar-track"><div class="candidate-bar-fill" style="width:${pct}%"></div></div>
          <span class="candidate-pct">${pct}%</span>
        </div>`;
      })
      .join("");
  } else {
    ui.candidatesPanel.hidden = true;
  }

  // Only update reference card when letter changes and user hasn't manually locked another letter
  if (letter && !state.manualRefLocked && letter !== state.lastDisplayedRef) {
    showReference(letter);
  }
}

function clearDetectedDisplay() {
  ui.detectedLetter.textContent = "?";
  ui.detectedWord.textContent = t("detectedNoHand");
  ui.confFill.style.width = "0%";
  ui.confProgressBar?.setAttribute("aria-valuenow", "0");
  ui.holdFill.style.width = "0%";
  ui.holdProgressBar?.setAttribute("aria-valuenow", "0");
  ui.holdLabel.textContent = t("holdToAutoAdd");
  ui.candidatesPanel.hidden = true;
  ui.candidatesList.innerHTML = "";
}

function resetAutoAdd() {
  state.holdStart = null;
  state.holdLetter = null;
  ui.holdFill.style.width = "0%";
  ui.holdProgressBar?.setAttribute("aria-valuenow", "0");
  ui.holdLabel.textContent = t("holdToAutoAdd");
}

function computeHoldState(letter, confidence) {
  const now = Date.now();
  if (state.activeTab === "practice") {
    return { progress: 0, message: t("practiceTitle") };
  }

  if (!letter || confidence < state.minConfidence || now < state.holdCooldownUntil) {
    state.holdStart = null;
    state.holdLetter = null;
    return { progress: 0, message: t("holdToAutoAdd") };
  }

  if (state.holdLetter !== letter) {
    state.holdLetter = letter;
    state.holdStart = now;
    return { progress: 0, message: t("holdSignalDetected") };
  }

  const elapsed = now - state.holdStart;
  const progress = Math.min(elapsed / state.holdDurationMs, 1);
  const secondsLeft = Math.max((state.holdDurationMs - elapsed) / 1000, 0);
  const message = progress >= 1
    ? t("holdConfirming")
    : t("holdAutoIn", { seconds: secondsLeft.toFixed(1) });

  if (progress >= 1 && confidence >= state.autoAddConfidence) {
    addLetterToSentence(letter, confidence, "auto");
    state.holdCooldownUntil = now + state.cooldownMs;
    state.holdStart = null;
    state.holdLetter = null;
    return { progress: 1, message: t("holdConfirming") };
  }

  return { progress, message };
}

function pickPrimaryAndSecondaryHands(multiLandmarks, handednesses) {
  if (!multiLandmarks.length) {
    return { primaryIdx: -1, secondaryIdx: -1 };
  }
  if (multiLandmarks.length === 1 || state.dominantHand === "auto") {
    return { primaryIdx: 0, secondaryIdx: multiLandmarks.length > 1 ? 1 : -1 };
  }

  const preferredIdx = handednesses.findIndex((h) => h === state.dominantHand);
  if (preferredIdx !== -1) {
    return { primaryIdx: preferredIdx, secondaryIdx: preferredIdx === 0 ? 1 : 0 };
  }
  return { primaryIdx: 0, secondaryIdx: 1 };
}

// ─── Unified Hand Tracking Results Callback ───────────────────
function onHandResults(results) {
  state.frameCount += 1;
  const now = Date.now();

  if (now - state.lastFpsTime >= 1000) {
    state.fps = state.frameCount;
    state.frameCount = 0;
    state.lastFpsTime = now;
  }

  const allHands = results.multiHandLandmarks || [];
  const handednesses = results.handednesses || [];
  const handCount = allHands.length;

  const { primaryIdx, secondaryIdx } = pickPrimaryAndSecondaryHands(allHands, handednesses);

  if (primaryIdx >= 0) {
    state.lastHandSeenAt = now;
    state.autoSpaceInsertedForGap = false;

    const primaryLms = allHands[primaryIdx];
    const primaryHandedness = handednesses[primaryIdx] || null;
    const secondaryLms = secondaryIdx >= 0 ? allHands[secondaryIdx] : null;
    const secondaryHandedness = secondaryIdx >= 0 ? handednesses[secondaryIdx] || null : null;

    // Step 1: initial feature extraction for trajectory push
    const rawPre = classifyGesture(primaryLms, state.signLanguageId, {
      handedness: primaryHandedness,
      mode: state.recognitionMode,
      secondaryLandmarks: secondaryLms,
      secondaryHandedness,
      mlClassifier
    });

    trajectoryTracker.push(rawPre.features, now);
    const motion = trajectoryTracker.analyze();

    // Step 2: full classification with temporal motion signature
    const raw = classifyGesture(primaryLms, state.signLanguageId, {
      handedness: primaryHandedness,
      mode: state.recognitionMode,
      motion,
      secondaryLandmarks: secondaryLms,
      secondaryHandedness,
      mlClassifier
    });

    const { letter, confidence } = smoothDetection(state, raw.letter, raw.confidence);

    state.currentLetter = letter;
    state.currentCandidates = raw.candidates || [];
    state.confidence = confidence;
    state.lastLandmarks = primaryLms;
    state.lastHandedness = primaryHandedness;
    state.lastFeatures = raw.features;
    state.lastMotion = motion;

    // Render skeleton, framing guide & dynamic trail
    renderer.renderFrame({
      videoWidth: ui.video.videoWidth,
      videoHeight: ui.video.videoHeight,
      hands: allHands,
      handednesses,
      features: raw.features,
      motion
    });

    // Optional hands-free command gestures (Space / Backspace)
    if (state.handsFreeGestures && state.activeTab === "recognize" && now > state.commandCooldownUntil) {
      const secFeatures = secondaryLms ? classifyGesture(secondaryLms, state.signLanguageId).features : null;
      const cmd = detectCommandGesture(raw.features, secFeatures, motion);
      if (cmd?.command === "space") {
        addSpaceToSentence();
        showToastKey("toastHandsFreeSpace");
        state.commandCooldownUntil = now + 1500;
      } else if (cmd?.command === "backspace") {
        removeLastChar();
        showToastKey("toastHandsFreeBackspace");
        state.commandCooldownUntil = now + 1300;
      }
    }

    // Practice tab evaluation
    if (state.activeTab === "practice") {
      practiceController?.handleDetectionFrame({
        letter,
        confidence,
        landmarks: primaryLms,
        handedness: primaryHandedness
      });
    }

    // Video transcript recording
    if (state.isVideoMode) {
      videoController?.recordTranscriptFrame(letter, confidence);
    }

    // Single unified display update (fixes candidatesPanel disappearing bug!)
    const hold = computeHoldState(letter, confidence);
    updateDetectedDisplay(letter, confidence, hold.progress, hold.message, state.currentCandidates);
    timelineController.push(letter, confidence);

    ui.fpsText.textContent = handCount > 1
      ? `${state.fps} ${t("fpsUnit")} · ${handCount} ${t("handsUnit")}`
      : `${state.fps} ${t("fpsUnit")}`;

    calibrationController?.updateTelemetry({
      features: raw.features,
      handedness: primaryHandedness,
      motion,
      backend: state.trackerBackend
    });
  } else {
    state.lastLandmarks = null;
    state.lastFeatures = null;

    const smoothed = smoothDetection(state, null, 0);
    renderer.renderFrame({
      videoWidth: ui.video.videoWidth,
      videoHeight: ui.video.videoHeight,
      hands: [],
      handednesses: [],
      features: null,
      motion: null
    });

    if (!smoothed.inGraceWindow) {
      trajectoryTracker.reset();
      state.currentLetter = null;
      state.currentCandidates = [];
      state.confidence = 0;
      resetAutoAdd();
      clearDetectedDisplay();
      timelineController.push(null, 0);

      // Hands-free auto-space when hand leaves frame for configured duration
      if (
        state.handsFreeSpaceMs > 0 &&
        state.activeTab === "recognize" &&
        state.lastHandSeenAt > 0 &&
        !state.autoSpaceInsertedForGap &&
        now - state.lastHandSeenAt >= state.handsFreeSpaceMs
      ) {
        state.autoSpaceInsertedForGap = true;
        if (state.sentence.trim().length > 0 && !state.sentence.endsWith(" ")) {
          addSpaceToSentence();
          showToastKey("toastHandsFreeSpace");
        }
      }
    }

    ui.fpsText.textContent = `${state.fps} ${t("fpsUnit")}`;
    calibrationController?.updateTelemetry({ features: null, backend: state.trackerBackend });
  }

  syncActionButtons();
}

const handTracker = createHandTracker({
  onResults: onHandResults,
  onProgress: (progress, key) => setLoad(progress, key)
});

async function initHandTracking() {
  setStatus("loading", "statusLoadingModel");
  try {
    state.trackerBackend = await handTracker.init();
    setStatus("off", "statusReady");
    hideLoading();
  } catch {
    setLoad(100, "loadingLibFail");
    setStatus("off", "statusLoadFailed");
    showToastKey("toastMediaPipeFailed");
    hideLoading();
  }
}

// ─── Tabs & Recognition Sub-Modes ─────────────────────────────
function updateFullscreenTitle() {
  if (!ui.fullscreenTitle) return;
  const tabKeyMap = {
    recognize: "tabRecognize",
    translate: "tabTranslate",
    practice: "tabPractice",
    conversation: "tabConversation"
  };
  const activeLabel = t(tabKeyMap[state.activeTab] || "tabRecognize");
  ui.fullscreenTitle.textContent = `${t("fullscreenTitle")} · ${activeLabel}`;
}

function switchTab(tabId) {
  state.activeTab = tabId;
  const card = document.querySelector(".camera-card");
  if (card) card.dataset.activeTab = tabId;

  const tabs = [ui.tabRecognize, ui.tabTranslate, ui.tabPractice, ui.tabConversation];
  tabs.forEach((btn) => {
    if (!btn) return;
    const isActive = btn.dataset.tab === tabId;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  const showCamera = tabId === "recognize" || tabId === "practice";
  if (ui.cameraSection) ui.cameraSection.hidden = !showCamera;
  if (ui.practicePanel) ui.practicePanel.hidden = tabId !== "practice";
  if (ui.sentenceBox) ui.sentenceBox.hidden = tabId !== "recognize";
  if (ui.recognitionSubmodes) ui.recognitionSubmodes.hidden = tabId !== "recognize";
  if (ui.translatePanel) ui.translatePanel.hidden = tabId !== "translate";
  if (ui.conversationPanel) ui.conversationPanel.hidden = tabId !== "conversation";

  updateFullscreenTitle();

  if (tabId === "practice") {
    state.recognitionMode = "alphabet";
    syncRecognitionSubmodeUI();
    practiceController?.render();
  } else {
    document.querySelector(".side-panel-featured")?.classList.remove("practice-hidden-ref");
  }
  if (tabId === "translate") {
    reverseTranslator?.refresh();
  }
  if (tabId === "conversation") {
    conversationController?.renderMessages();
  }
}

function syncRecognitionSubmodeUI() {
  document.querySelectorAll("[data-rec-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.recMode === state.recognitionMode);
  });
  state.manualRefLocked = false;
  buildReferenceGrid();
}

function setRecognitionMode(mode) {
  state.recognitionMode = mode;
  state.smoothingBuffer = [];
  trajectoryTracker.reset();
  syncRecognitionSubmodeUI();
}

// ─── Translations, Theme, Contrast & Font Size ────────────────
function updateDynamicHoldCopy() {
  const secs = (state.holdDurationMs / 1000).toFixed(1);
  if (ui.cameraCardSubtitle) ui.cameraCardSubtitle.textContent = t("cameraCardSubtitle", { seconds: secs });
  if (ui.inst3) ui.inst3.textContent = t("inst3", { seconds: secs });
}

function updateModeNote() {
  const signLanguage = getActiveSignLanguage();
  const langData = SIGN_GESTURES[signLanguage.id];
  const key = signLanguage.support === "core" ? "modeNoteCore" : "modeNoteExperimental";
  let noteText = t(key, { language: signLanguage.label });
  if (langData?.system === "two-hand") {
    noteText += " " + t("twoHandNote", { language: signLanguage.label });
  }
  if (ui.modeNote) ui.modeNote.textContent = noteText;
}

function applyTranslations() {
  state.locale = resolveActiveLocale();
  document.documentElement.lang = state.locale;
  document.documentElement.dir = state.locale === "ur" ? "rtl" : "ltr";
  document.title = t("pageTitle");
  metaDescription?.setAttribute("content", t("pageDescription"));

  const setText = (el, key, vars) => {
    if (el) el.textContent = t(key, vars);
  };

  setText(ui.skipToContent, "skipToContent");
  setText(ui.privacyBadgeText, "privacyBadge");
  setText(ui.loadingSubtitle, "loadingSubtitle");
  setText(ui.brandTagline, "brandTagline");
  setText(ui.tabRecognizeText, "tabRecognize");
  setText(ui.tabTranslateText, "tabTranslate");
  setText(ui.tabPracticeText, "tabPractice");
  setText(ui.tabConversationText, "tabConversation");
  setText(ui.btnModeAlphabet, "modeAlphabet");
  setText(ui.btnModeNumbers, "modeNumbers");
  setText(ui.btnModeWords, "modeWords");

  setText(ui.cameraCardTitle, "cameraCardTitle");
  updateDynamicHoldCopy();
  setText(ui.signLanguageLabel, "signLanguageLabel");
  ui.signLanguageSelect?.setAttribute("aria-label", t("signLanguageAria"));

  if (ui.cameraPlaceholderText) {
    ui.cameraPlaceholderText.innerHTML = t("cameraPlaceholderTemplate", {
      action: `<strong>${t("btnStart")}</strong>`
    });
  }

  ui.controlsGroup?.setAttribute("aria-label", t("controlsAriaLabel"));
  if (ui.btnAdd) ui.btnAdd.innerHTML = `<span class="btn-icon"><i data-lucide="plus" class="lucide-icon"></i></span> ${t("btnAdd")}`;
  if (ui.btnBackspace) ui.btnBackspace.innerHTML = `<span class="btn-icon"><i data-lucide="delete" class="lucide-icon"></i></span> ${t("btnBackspace")}`;
  if (ui.btnSpace) ui.btnSpace.innerHTML = `<span class="btn-icon"><i data-lucide="space" class="lucide-icon"></i></span> ${t("btnSpace")}`;
  if (ui.btnClear) ui.btnClear.innerHTML = `<span class="btn-icon"><i data-lucide="trash-2" class="lucide-icon"></i></span> ${t("btnClear")}`;
  if (ui.btnFullscreen) {
    ui.btnFullscreen.setAttribute("title", t("btnFullscreen"));
    ui.btnFullscreen.setAttribute("aria-label", t("btnFullscreen"));
  }
  if (ui.btnExitFullscreen) {
    ui.btnExitFullscreen.innerHTML = `<span class="btn-icon"><i data-lucide="minimize-2" class="lucide-icon"></i></span> ${t("btnExitFullscreen")}`;
  }

  updateFullscreenTitle();
  setText(ui.btnUndoText, "btnUndo");
  setText(ui.btnCopyText, "btnCopy");
  setText(ui.btnSpeakText, state.isSpeaking ? "btnStopSpeak" : "btnSpeak");
  setText(ui.btnGiantDisplayText, "btnGiantDisplay");
  setText(ui.btnExportMenuText, "btnExportMenu");
  setText(ui.btnSavePhraseText, "btnSavePhrase");
  setText(ui.btnExportImgText, "btnExportImg");
  setText(ui.btnExportBilingualText, "btnExportBilingual");
  setText(ui.btnExportTxtText, "btnExportTxt");
  setText(ui.btnShareText, "btnShare");
  setText(ui.savedPhrasesTitle, "savedPhrasesTitle");

  videoController?.updateVideoButtonLabel();
  updateStartButtonLabel();

  setText(ui.sentenceTitle, "sentenceTitle");
  if (ui.sentenceInput) ui.sentenceInput.placeholder = t("sentencePlaceholder");
  if (ui.shortcutHint) ui.shortcutHint.innerHTML = t("shortcutHint");

  // Reverse translator, Practice, Conversation, Stats
  setText(ui.reverseTitle, "reverseTitle");
  setText(ui.reverseSubtitle, "reverseSubtitle");
  if (ui.reverseInput) ui.reverseInput.placeholder = t("reversePlaceholder");
  setText(ui.btnReverseVoiceText, "reverseSpeakInput");
  setText(ui.optReverseSlow, "reverseSpeedSlow");
  setText(ui.optReverseNormal, "reverseSpeedNormal");
  setText(ui.optReverseFast, "reverseSpeedFast");
  setText(ui.reverseLoopLabel, "reverseLoop");
  if (ui.reverseActiveDesc && !ui.reverseInput?.value) {
    ui.reverseActiveDesc.textContent = t("reverseEmptyDesc");
  }

  setText(ui.btnPracticeModeLetters, "practiceModeLetters");
  setText(ui.btnPracticeModeWords, "practiceModeWords");
  setText(ui.practiceScoreLabel, "practiceScore");
  setText(ui.practiceStreakLabel, "practiceStreak");
  setText(ui.practiceShowHintLabel, "practiceShowHint");
  setText(ui.btnPracticeSkip, "practiceSkip");
  if (ui.practiceCoaching && !state.isRunning) {
    ui.practiceCoaching.textContent = t("practiceInitialCoaching");
  }

  setText(ui.conversationTitle, "conversationTitle");
  setText(ui.conversationSubtitle, "conversationSubtitle");
  setText(ui.btnConvAddSignedText, "conversationAddSigned");
  setText(ui.btnConvClearText, "btnConvClear");
  if (ui.convReplyInput) ui.convReplyInput.placeholder = t("conversationReplyPlaceholder");
  setText(ui.btnConvSendReplyText, "conversationSendReply");
  if (ui.btnDisplayRotate) {
    ui.btnDisplayRotate.innerHTML = `<span class="btn-icon"><i data-lucide="rotate-cw" class="lucide-icon"></i></span> ${t("displayRotate")}`;
  }
  if (ui.btnDisplaySpeak) {
    ui.btnDisplaySpeak.innerHTML = `<span class="btn-icon"><i data-lucide="volume-2" class="lucide-icon"></i></span> ${t("btnSpeak")}`;
  }
  setText(ui.btnDisplayClose, "displayClose");

  setText(ui.panelStatsTitle, "panelStatsTitle");
  setText(ui.btnResetStats, "btnResetStats");
  setText(ui.statLettersLabel, "statLettersLabel");
  setText(ui.statConfLabel, "statConfLabel");
  setText(ui.statLpmLabel, "statLpmLabel");
  setText(ui.sessionTimerLabel, "sessionLabel");
  setText(ui.panelHistoryTitle, "panelHistoryTitle");
  setText(ui.panelReferenceTitle, "panelReferenceTitle");
  setText(ui.calibrationTitle, "calibrationTitle");
  if (ui.calibrationLabelInput) ui.calibrationLabelInput.placeholder = t("calibrationPlaceholder");
  if (ui.calibrationTelemetry && !state.isRunning) ui.calibrationTelemetry.textContent = t("calibrationWaiting");
  setText(ui.btnCalibrationCapture, "calibrationCapture");
  setText(ui.btnCalibrationExport, "calibrationExport");
  setText(ui.btnCalibrationImport, "calibrationImport");
  setText(ui.btnCalibrationClear, "calibrationClear");
  setText(ui.panelHowToTitle, "panelHowToTitle");
  setText(ui.inst1, "inst1");
  setText(ui.inst2, "inst2");
  setText(ui.inst4, "inst4");
  setText(ui.footerText, "footerText");

  // Settings Modal labels
  setText(ui.settingsModalTitle, "settingsTitle");
  ui.btnCloseSettings?.setAttribute("aria-label", t("settingsClose"));
  setText(ui.settingsSecRecognition, "settingsSecRecognition");
  setText(ui.settingsSecCamera, "settingsSecCamera");
  setText(ui.settingsSecHandsFree, "settingsSecHandsFree");
  setText(ui.settingsSecAppearance, "settingsSecAppearance");
  setText(ui.settingsSecAdvanced, "settingsSecAdvanced");
  setText(ui.settingPresetsLabel, "settingPresets");
  setText(ui.settingsFineTuningLabel, "settingsFineTuning");
  setText(ui.btnPresetBeginner, "presetBeginner");
  setText(ui.btnPresetBalanced, "presetBalanced");
  setText(ui.btnPresetFast, "presetFast");
  setText(ui.settingUiLanguageLabel, "settingUiLanguage");
  setText(ui.settingDominantHandLabel, "settingDominantHand");
  setText(ui.optDominantAuto, "dominantAuto");
  setText(ui.optDominantRight, "dominantRight");
  setText(ui.optDominantLeft, "dominantLeft");
  setText(ui.settingCameraQualityLabel, "settingCameraQuality");
  setText(ui.optQualityEco, "qualityEco");
  setText(ui.optQualityBalanced, "qualityBalanced");
  setText(ui.optQualityHigh, "qualityHigh");
  setText(ui.settingDarkModeLabel, "settingDarkMode");
  setText(ui.settingHighContrastLabel, "settingHighContrast");
  setText(ui.settingSentenceFontSizeLabel, "settingSentenceFontSize");
  setText(ui.settingSoundFeedbackLabel, "settingSoundFeedback");
  setText(ui.settingSoundFeedbackHint, "settingSoundFeedbackHint");
  setText(ui.settingHapticFeedbackLabel, "settingHapticFeedback");
  setText(ui.settingHapticFeedbackHint, "settingHapticFeedbackHint");
  setText(ui.settingMirrorCameraLabel, "settingMirrorCamera");
  setText(ui.settingShowSkeletonLabel, "settingShowSkeleton");
  setText(ui.settingShowFramingGuideLabel, "settingShowFramingGuide");
  setText(ui.settingHoldDurationLabel, "settingHoldDuration");
  setText(ui.settingHoldDurationHint, "settingHoldDurationHint");
  setText(ui.settingMinConfidenceLabel, "settingMinConfidence");
  setText(ui.settingMinConfidenceHint, "settingMinConfidenceHint");
  setText(ui.settingAutoAddConfidenceLabel, "settingAutoAddConfidence");
  setText(ui.settingAutoAddConfidenceHint, "settingAutoAddConfidenceHint");
  setText(ui.settingCooldownLabel, "settingCooldown");
  setText(ui.settingCooldownHint, "settingCooldownHint");
  setText(ui.settingDetectionSmoothingLabel, "settingSmoothing");
  setText(ui.settingDetectionSmoothingHint, "settingSmoothingHint");
  setText(ui.settingHandsFreeSpaceLabel, "settingHandsFreeSpace");
  setText(ui.settingHandsFreeSpaceHint, "settingHandsFreeSpaceHint");
  setText(ui.settingHandsFreeGesturesLabel, "settingHandsFreeGestures");
  setText(ui.settingHandsFreeGesturesHint, "settingHandsFreeGesturesHint");
  setText(ui.settingAutoSpeakWordLabel, "settingAutoSpeakWord");
  setText(ui.settingTtsVoiceLabel, "settingTtsVoice");
  setText(ui.settingTtsRateLabel, "settingTtsRate");
  setText(ui.settingDebugModeLabel, "settingDebugMode");
  setText(ui.settingDebugModeHint, "settingDebugModeHint");
  setText(ui.btnResetSettings, "settingReset");

  ui.btnSettings?.setAttribute("title", t("settingsTitle"));
  ui.btnThemeToggle?.setAttribute("title", t("themeToggle"));
  ui.btnSwitchCamera?.setAttribute("title", t("btnSwitchCamera"));

  populateUiLocaleSelect();
  populateSignLanguageSelect();
  populateTtsVoices();
  updateModeNote();
  updateSentenceDisplay();
  updateStats();
  updateHistoryDisplay();
  buildReferenceGrid();
  renderStatus();
  settingsController?.renderSettingsValues();
  calibrationController?.renderStats();
  refreshIcons();
}

function populateSignLanguageSelect() {
  if (!ui.signLanguageSelect) return;
  ui.signLanguageSelect.innerHTML = "";
  for (const signLanguage of SIGN_LANGUAGES) {
    const option = document.createElement("option");
    option.value = signLanguage.id;
    if (signLanguage.available === false) {
      option.textContent = `${signLanguage.label} (${t("comingSoon")})`;
      option.disabled = true;
    } else {
      option.textContent = signLanguage.label;
    }
    ui.signLanguageSelect.appendChild(option);
  }
  ui.signLanguageSelect.value = state.signLanguageId;
}

function populateUiLocaleSelect() {
  if (!ui.settingUiLanguage) return;
  const current = state.uiLocale || "auto";
  ui.settingUiLanguage.innerHTML = "";
  for (const item of UI_LOCALES) {
    const opt = document.createElement("option");
    opt.value = item.id;
    opt.textContent = item.id === "auto" ? t("uiLocaleAuto") : item.label;
    ui.settingUiLanguage.appendChild(opt);
  }
  ui.settingUiLanguage.value = current;
}

function applySignLanguage(signLanguageId, { persist = true, notify = true } = {}) {
  let selected = getSignLanguageById(signLanguageId);
  if (selected.available === false) {
    selected = SIGN_LANGUAGES.find((item) => item.available !== false) || SIGN_LANGUAGES[0];
  }

  state.signLanguageId = selected.id;
  state.manualRefLocked = false;
  if (persist) saveSignLanguage(selected.id);

  applyTranslations();
  if (notify) {
    showToastKey("toastLanguageChanged", { language: selected.label });
  }
}

function applyTheme(isDark) {
  state.darkMode = isDark;
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  if (ui.btnThemeToggle) {
    ui.btnThemeToggle.innerHTML = isDark
      ? '<i data-lucide="sun" class="lucide-icon"></i>'
      : '<i data-lucide="moon" class="lucide-icon"></i>';
    refreshIcons();
  }
  if (ui.settingDarkMode) ui.settingDarkMode.checked = isDark;
}

function applyHighContrast(enabled) {
  state.highContrast = enabled;
  document.documentElement.setAttribute("data-contrast", enabled ? "high" : "normal");
}

function applySentenceFontSize(pct) {
  document.documentElement.style.setProperty("--sentence-font-scale", String((pct || 100) / 100));
}

function toggleCamera() {
  audioController.ensureContext();
  if (state.isVideoMode) {
    videoController.stopVideoDetection();
    cameraController.startCamera();
    return;
  }
  if (state.isRunning) {
    cameraController.stopCamera();
  } else {
    cameraController.startCamera();
  }
}

// ─── Safe Keyboard Hotkeys (Ignores Modals & Focused Inputs!) ─
function isTypingElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function handleHotkeys(event) {
  // Never fire global shortcuts when a modal is open or user is typing in a field
  if (state.settingsOpen || state.displayModalOpen) return;

  const isCtrlOrMeta = event.ctrlKey || event.metaKey;
  if (isCtrlOrMeta && event.key.toLowerCase() === "z" && !isTypingElement(document.activeElement)) {
    event.preventDefault();
    if (event.shiftKey) redoSentence();
    else undoSentence();
    return;
  }
  if (isCtrlOrMeta && event.key === "Backspace" && !isTypingElement(document.activeElement)) {
    event.preventDefault();
    removeLastWord();
    return;
  }

  if (isTypingElement(document.activeElement) || document.activeElement?.tagName === "BUTTON") {
    return;
  }

  if (isCtrlOrMeta || event.altKey) return;
  if (state.activeTab !== "recognize" && state.activeTab !== "practice") return;

  if (event.key === "Enter") {
    event.preventDefault();
    toggleCamera();
  } else if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    addLetterToSentence(state.currentLetter, state.confidence);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    removeLastChar();
  } else if (event.key === " ") {
    event.preventDefault();
    if (state.isRunning) addSpaceToSentence();
  }
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

function bindEvents() {
  // Tabs
  [ui.tabRecognize, ui.tabTranslate, ui.tabPractice, ui.tabConversation].forEach((btn) => {
    btn?.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Recognition Sub-Modes
  document.querySelectorAll("[data-rec-mode]").forEach((btn) => {
    btn.addEventListener("click", () => setRecognitionMode(btn.dataset.recMode));
  });

  // Camera & Controls
  ui.btnStart?.addEventListener("click", toggleCamera);
  ui.btnSwitchCamera?.addEventListener("click", () => cameraController.switchCamera());
  ui.btnAdd?.addEventListener("click", () => addLetterToSentence(state.currentLetter, state.confidence));
  ui.btnBackspace?.addEventListener("click", removeLastChar);
  ui.btnSpace?.addEventListener("click", () => addSpaceToSentence());
  ui.btnUndo?.addEventListener("click", undoSentence);
  ui.btnClear?.addEventListener("click", clearSentence);
  ui.btnFullscreen?.addEventListener("click", toggleFullscreen);
  ui.btnExitFullscreen?.addEventListener("click", exitFullscreen);
  ui.btnThemeToggle?.addEventListener("click", () => {
    applyTheme(!state.darkMode);
    settingsController.persistSettings();
  });

  // Direct Sentence Editing
  ui.sentenceInput?.addEventListener("input", (e) => {
    state.sentence = e.target.value;
    if (ui.sentenceCount) ui.sentenceCount.textContent = formatCharacterCount(state.sentence.length);
    renderWordSuggestions();
    syncActionButtons();
  });

  // Text Outputs
  ui.btnCopy?.addEventListener("click", () => textOutput.copySentence());
  ui.btnSpeak?.addEventListener("click", () => textOutput.speakText());
  ui.btnSavePhrase?.addEventListener("click", () => {
    textOutput.saveCurrentPhrase(state.sentence);
    renderSavedPhrases();
  });
  ui.btnExportImg?.addEventListener("click", () => textOutput.exportAsImage({ bilingual: false }));
  ui.btnExportBilingual?.addEventListener("click", () => textOutput.exportAsImage({ bilingual: true }));
  ui.btnExportTxt?.addEventListener("click", () => textOutput.exportAsText());
  ui.btnShare?.addEventListener("click", () => textOutput.shareSentence());

  // Stats Reset
  ui.btnResetStats?.addEventListener("click", () => {
    resetSessionStats();
    timelineController.clear();
    if (ui.sessionSummaryBox) ui.sessionSummaryBox.hidden = true;
    updateStats();
    updateHistoryDisplay();
  });

  // Sign language switcher
  ui.signLanguageSelect?.addEventListener("change", (event) => {
    applySignLanguage(event.target.value);
  });

  // Video upload
  ui.btnVideoUpload?.addEventListener("click", () => {
    if (state.isVideoMode) {
      videoController.stopVideoDetection();
    } else {
      ui.videoFileInput?.click();
    }
  });

  ui.videoFileInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) videoController.startVideoDetection(file);
    event.target.value = "";
  });

  // Auto-close Export/More disclosure menu on item click or outside click
  const exportMenu = document.getElementById("exportActionMenu");
  if (exportMenu) {
    exportMenu.querySelectorAll(".menu-item").forEach((item) => {
      item.addEventListener("click", () => {
        exportMenu.open = false;
      });
    });
    document.addEventListener("click", (e) => {
      if (exportMenu.open && !exportMenu.contains(e.target)) {
        exportMenu.open = false;
      }
    });
  }

  window.addEventListener("keydown", handleHotkeys);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.isFullscreen) exitFullscreen();
  });

  if (window.speechSynthesis) {
    populateTtsVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", populateTtsVoices);
  }
}

function init() {
  populateUiLocaleSelect();

  cameraController = createCameraController({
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
    onSessionStopped: renderSessionSummary
  });

  videoController = createVideoController({
    state,
    ui,
    handTracker,
    renderer,
    stopCamera: cameraController.stopCamera,
    applyMirroring: cameraController.applyMirroring,
    t,
    setStatus,
    showToastKey,
    updateStartButtonLabel,
    syncActionButtons,
    resetAutoAdd,
    clearDetectedDisplay,
    startSessionTimer,
    stopSessionTimer
  });

  reverseTranslator = createReverseTranslator({ state, ui, t, showToast });
  practiceController = createPracticeController({
    state,
    ui,
    t,
    playSuccessChord,
    spawnConfetti,
    onMasteryUpdated: () => buildReferenceGrid()
  });
  conversationController = createConversationController({
    state,
    ui,
    t,
    speakText: (txt) => textOutput.speakText(txt),
    clearSentenceSilent: () => clearSentence({ silent: true }),
    showToast
  });
  calibrationController = createCalibrationController({
    state,
    ui,
    mlClassifier,
    t,
    showToast
  });

  settingsController = createSettingsController({
    state,
    ui,
    defaultSettings: DEFAULT_SETTINGS,
    settingsStorageKey: SETTINGS_STORAGE_KEY,
    t,
    showToastKey,
    applyTheme,
    applyHighContrast,
    applySentenceFontSize,
    applyUiLocale: () => applyTranslations(),
    applyMirroring: cameraController.applyMirroring,
    onHoldDurationChanged: updateDynamicHoldCopy,
    onDebugModeChanged: (v) => calibrationController.updateVisibility(v),
    saveSettings: writeSettingsStorage,
    playDetectionSound
  });

  const storedSignLanguage = readStoredSignLanguage();
  const storedSettings = settingsController.readStoredSettings();

  if (!localStorage.getItem(SETTINGS_STORAGE_KEY)) {
    storedSettings.darkMode = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  }

  // Support URL params (?debug=1, ?tab=translate|practice|conversation)
  const params = new URLSearchParams(window.location.search);
  if (params.get("debug") === "1") {
    storedSettings.debugMode = true;
  }

  state.signLanguageId = storedSignLanguage;
  settingsController.applySettings(storedSettings);
  applySignLanguage(storedSignLanguage, { persist: false, notify: false });

  bindEvents();
  settingsController.bindSettingsEvents();
  videoController.bindVideoEvents();
  reverseTranslator.bindEvents();
  practiceController.init();
  conversationController.bindEvents();
  calibrationController.bindEvents();
  renderSavedPhrases();

  const initialTab = params.get("tab");
  if (initialTab && ["recognize", "translate", "practice", "conversation"].includes(initialTab)) {
    switchTab(initialTab);
  }

  const gestureController = createGestureController(ui);
  gestureController.init();

  cameraController.refreshCameraDevices();
  refreshIcons();
  registerServiceWorker();
  initHandTracking();
}

init();
