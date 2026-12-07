/**
 * Interactive Practice & Quiz Mode:
 * - Alphabet Flashcards & Word Spelling Challenges
 * - Real-time camera validation + per-finger corrective coaching
 * - Persistent per-letter mastery tracking in localStorage
 */

import { MASTERY_STORAGE_KEY } from "./constants.js";
import { SIGN_GESTURES } from "../data/sign-gestures.js";
import { getGestureFeedback } from "./classifier.js";

const PRACTICE_WORDS_PT = [
  "SOL", "LUZ", "PAZ", "MAR", "COR", "VOZ", "BEM", "DIA", "VIDA", "CASA",
  "AMOR", "AGUA", "AMIGO", "LIBRAS", "ESCOLA", "FELIZ", "OBRIGADO"
];

const PRACTICE_WORDS_EN = [
  "SUN", "DAY", "YES", "HOME", "LOVE", "LIFE", "HAND", "SIGN", "GOOD",
  "HELP", "HELLO", "PEACE", "WATER", "FRIEND", "SCHOOL", "THANKS"
];

export function createPracticeController({
  state,
  ui,
  t,
  playSuccessChord,
  spawnConfetti,
  onMasteryUpdated
}) {
  let mode = "letters"; // "letters" | "words"
  let showHint = true;
  let score = 0;
  let streak = 0;
  let currentTarget = "A";
  let currentWord = "CASA";
  let wordIndex = 0;
  let holdStart = null;
  const HOLD_REQUIRED_MS = 850;
  let mastery = loadMastery();

  function loadMastery() {
    try {
      const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveMastery() {
    try {
      localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(mastery));
    } catch {
      // Ignore
    }
    onMasteryUpdated?.(mastery);
  }

  function getMastery() {
    return mastery;
  }

  function getAlphabetKeys() {
    const lang = SIGN_GESTURES[state.signLanguageId] || SIGN_GESTURES.libras;
    // Focus on reliable letters (plus all available)
    return Object.keys(lang.alphabet);
  }

  function pickNextChallenge() {
    holdStart = null;

    if (mode === "letters") {
      const letters = getAlphabetKeys();
      // Adaptive selection: bias toward least-practiced letters
      const sorted = [...letters].sort((a, b) => (mastery[a] || 0) - (mastery[b] || 0));
      const pool = sorted.slice(0, Math.min(8, sorted.length));
      let next = pool[Math.floor(Math.random() * pool.length)];
      if (next === currentTarget && pool.length > 1) {
        next = pool[(pool.indexOf(next) + 1) % pool.length];
      }
      currentTarget = next;
    } else {
      const words = state.signLanguageId === "asl" ? PRACTICE_WORDS_EN : PRACTICE_WORDS_PT;
      currentWord = words[Math.floor(Math.random() * words.length)];
      wordIndex = 0;
      currentTarget = currentWord[0];
    }

    render();
  }

  function render() {
    if (!ui.practiceTargetLetter) return;

    ui.practiceTargetLetter.textContent = currentTarget;
    if (ui.practiceScoreValue) ui.practiceScoreValue.textContent = String(score);
    if (ui.practiceStreakValue) ui.practiceStreakValue.textContent = String(streak);
    if (ui.practiceProgressFill) ui.practiceProgressFill.style.width = "0%";

    // Word progress pills
    if (ui.practiceWordTrack) {
      if (mode === "words") {
        ui.practiceWordTrack.hidden = false;
        ui.practiceWordTrack.innerHTML = Array.from(currentWord)
          .map((ch, idx) => {
            const cls = idx < wordIndex ? "done" : idx === wordIndex ? "current" : "";
            return `<span class="practice-word-char ${cls}">${ch}</span>`;
          })
          .join("");
      } else {
        ui.practiceWordTrack.hidden = true;
        ui.practiceWordTrack.innerHTML = "";
      }
    }

    // Visual hint
    if (ui.practiceHintBox) {
      const langData = SIGN_GESTURES[state.signLanguageId] || SIGN_GESTURES.libras;
      const info = langData.alphabet[currentTarget] || SIGN_GESTURES.libras.alphabet[currentTarget];
      if (showHint && info) {
        ui.practiceHintBox.hidden = false;
        const visual = info.icon
          ? `<img class="practice-hint-svg hand-icon" src="${info.icon}" alt="${currentTarget}">`
          : `<span class="practice-hint-emoji">${info.emoji || "✋"}</span>`;
        ui.practiceHintBox.innerHTML = `${visual}<p>${info.desc}</p>`;
      } else {
        ui.practiceHintBox.hidden = true;
      }
    }

    // Hide/dim sidebar reference card when practicing without hints so it doesn't spoil the quiz
    const refPanel = document.querySelector(".side-panel-featured");
    if (refPanel) {
      refPanel.classList.toggle("practice-hidden-ref", state.activeTab === "practice" && !showHint);
    }
  }

  function handleDetectionFrame({ letter, confidence, landmarks, handedness }) {
    if (state.activeTab !== "practice" || !state.isRunning) return;

    const now = Date.now();
    const isMatch = letter && letter.toUpperCase() === currentTarget.toUpperCase() && confidence >= 0.62;

    if (isMatch) {
      if (!holdStart) holdStart = now;
      const progress = Math.min(1, (now - holdStart) / HOLD_REQUIRED_MS);
      if (ui.practiceProgressFill) {
        ui.practiceProgressFill.style.width = `${Math.round(progress * 100)}%`;
      }
      if (ui.practiceCoaching) {
        ui.practiceCoaching.textContent = t("practiceCorrect");
        ui.practiceCoaching.className = "practice-coaching is-success";
      }

      if (progress >= 1) {
        score += 10 + streak * 2;
        streak += 1;
        mastery[currentTarget] = (mastery[currentTarget] || 0) + 1;
        saveMastery();
        playSuccessChord();

        if (mode === "words") {
          wordIndex += 1;
          if (wordIndex >= currentWord.length) {
            spawnConfetti();
            pickNextChallenge();
          } else {
            currentTarget = currentWord[wordIndex];
            holdStart = null;
            render();
          }
        } else {
          if (streak % 5 === 0) spawnConfetti();
          pickNextChallenge();
        }
      }
    } else {
      holdStart = null;
      if (ui.practiceProgressFill) ui.practiceProgressFill.style.width = "0%";
      if (ui.practiceCoaching) {
        const tip = getGestureFeedback(landmarks, currentTarget, state.signLanguageId, state.locale, { handedness });
        ui.practiceCoaching.textContent = tip;
        ui.practiceCoaching.className = "practice-coaching";
      }
    }
  }

  function bindEvents() {
    ui.btnPracticeModeLetters?.addEventListener("click", () => {
      mode = "letters";
      ui.btnPracticeModeLetters.classList.add("active");
      ui.btnPracticeModeWords?.classList.remove("active");
      pickNextChallenge();
    });

    ui.btnPracticeModeWords?.addEventListener("click", () => {
      mode = "words";
      ui.btnPracticeModeWords.classList.add("active");
      ui.btnPracticeModeLetters?.classList.remove("active");
      pickNextChallenge();
    });

    ui.practiceHintToggle?.addEventListener("change", (e) => {
      showHint = e.target.checked;
      render();
    });

    ui.btnPracticeSkip?.addEventListener("click", () => {
      streak = 0;
      pickNextChallenge();
    });
  }

  return {
    init: () => {
      bindEvents();
      pickNextChallenge();
    },
    handleDetectionFrame,
    getMastery,
    render
  };
}
