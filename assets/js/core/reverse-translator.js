/**
 * Reverse Translator (Text / Voice -> Libras Fingerspelling Animation)
 * Reuses the 27 Libras SVG assets in assets/icons/libras/*.svg and supports
 * Web Speech API voice input so hearing users can speak and animate signs.
 */

import { SIGN_GESTURES } from "../data/sign-gestures.js";

function normalizeForFingerspelling(text) {
  // Keep Ç distinct while normalizing other accents (Á->A, Ã->A, É->E, etc.)
  const placeholder = "__CEDILLA__";
  return text
    .toUpperCase()
    .replace(/Ç/g, placeholder)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(new RegExp(placeholder, "g"), "Ç")
    .replace(/[^A-ZÇ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function createReverseTranslator({ state, ui, t, showToast }) {
  let sequence = [];
  let currentIndex = 0;
  let timer = null;
  let isPlaying = false;
  let speedMs = 900;
  let loop = false;
  let recognition = null;

  function getSignInfo(char) {
    const langData = SIGN_GESTURES[state.signLanguageId] || SIGN_GESTURES.libras;
    return langData.alphabet[char] || SIGN_GESTURES.libras.alphabet[char] || null;
  }

  function renderCurrentSign() {
    if (!ui.reverseStage) return;

    const item = sequence[currentIndex];
    if (!item) {
      ui.reverseActiveLetter.textContent = "—";
      ui.reverseActiveVisual.innerHTML = "";
      ui.reverseActiveDesc.textContent = t("reverseSubtitle");
      return;
    }

    if (item === " ") {
      ui.reverseActiveLetter.textContent = "␣";
      ui.reverseActiveVisual.innerHTML = `<span class="reverse-space-badge">${t("btnSpace")}</span>`;
      ui.reverseActiveDesc.textContent = "";
    } else {
      const info = getSignInfo(item);
      ui.reverseActiveLetter.textContent = item;
      if (info?.icon) {
        ui.reverseActiveVisual.innerHTML = `<img class="reverse-svg hand-icon" src="${info.icon}" alt="Sinal ${item}">`;
      } else {
        ui.reverseActiveVisual.innerHTML = `<span class="reverse-emoji">${info?.emoji || "✋"}</span>`;
      }
      ui.reverseActiveDesc.textContent = info?.desc || "";
    }

    // Highlight active chip in strip
    ui.reverseStrip?.querySelectorAll(".reverse-chip").forEach((chip, idx) => {
      chip.classList.toggle("active", idx === currentIndex);
    });
  }

  function renderStrip() {
    if (!ui.reverseStrip) return;
    ui.reverseStrip.innerHTML = "";

    sequence.forEach((ch, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `reverse-chip${idx === currentIndex ? " active" : ""}${ch === " " ? " is-space" : ""}`;

      if (ch === " ") {
        chip.textContent = "␣";
      } else {
        const info = getSignInfo(ch);
        if (info?.icon) {
          chip.innerHTML = `<img class="hand-icon" src="${info.icon}" alt="${ch}"><span>${ch}</span>`;
        } else {
          chip.innerHTML = `<span>${info?.emoji || ""}</span><span>${ch}</span>`;
        }
      }

      chip.addEventListener("click", () => {
        pause();
        currentIndex = idx;
        renderCurrentSign();
      });

      ui.reverseStrip.appendChild(chip);
    });
  }

  function setText(rawText, { autoPlay = false } = {}) {
    const clean = normalizeForFingerspelling(rawText || "");
    if (ui.reverseInput && ui.reverseInput.value !== rawText) {
      ui.reverseInput.value = rawText || "";
    }
    sequence = Array.from(clean);
    currentIndex = 0;
    pause();
    renderStrip();
    renderCurrentSign();
    if (autoPlay && sequence.length > 0) {
      play();
    }
  }

  function updatePlayBtn() {
    if (!ui.btnReversePlay) return;
    ui.btnReversePlay.textContent = isPlaying ? t("reversePause") : t("reversePlay");
  }

  function stepNext() {
    if (!sequence.length) return;
    if (currentIndex < sequence.length - 1) {
      currentIndex += 1;
      renderCurrentSign();
    } else if (loop) {
      currentIndex = 0;
      renderCurrentSign();
    } else {
      pause();
    }
  }

  function play() {
    if (!sequence.length) {
      setText(ui.reverseInput?.value || "");
      if (!sequence.length) return;
    }
    if (currentIndex >= sequence.length - 1) {
      currentIndex = 0;
    }
    isPlaying = true;
    updatePlayBtn();
    renderCurrentSign();

    if (timer) clearInterval(timer);
    timer = setInterval(stepNext, speedMs);
  }

  function pause() {
    isPlaying = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    updatePlayBtn();
  }

  function startVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast(t("toastSpeechUnavailable"));
      return;
    }

    if (recognition) {
      try { recognition.stop(); } catch { /* ignore */ }
    }

    recognition = new SpeechRec();
    recognition.lang = state.locale || "pt-BR";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    ui.btnReverseVoice?.classList.add("is-listening");

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setText(spoken, { autoPlay: true });
      }
    };

    recognition.onerror = () => {
      ui.btnReverseVoice?.classList.remove("is-listening");
    };

    recognition.onend = () => {
      ui.btnReverseVoice?.classList.remove("is-listening");
    };

    try {
      recognition.start();
    } catch {
      ui.btnReverseVoice?.classList.remove("is-listening");
    }
  }

  function bindEvents() {
    ui.reverseInput?.addEventListener("input", (e) => {
      setText(e.target.value, { autoPlay: false });
    });

    ui.btnReversePlay?.addEventListener("click", () => {
      if (isPlaying) pause();
      else play();
    });

    ui.btnReversePrev?.addEventListener("click", () => {
      pause();
      if (currentIndex > 0) {
        currentIndex -= 1;
        renderCurrentSign();
      }
    });

    ui.btnReverseNext?.addEventListener("click", () => {
      pause();
      if (currentIndex < sequence.length - 1) {
        currentIndex += 1;
        renderCurrentSign();
      }
    });

    ui.reverseSpeed?.addEventListener("change", (e) => {
      speedMs = parseInt(e.target.value, 10) || 900;
      if (isPlaying) {
        clearInterval(timer);
        timer = setInterval(stepNext, speedMs);
      }
    });

    ui.reverseLoop?.addEventListener("change", (e) => {
      loop = e.target.checked;
    });

    ui.btnReverseVoice?.addEventListener("click", startVoiceInput);
  }

  return {
    setText,
    play,
    pause,
    bindEvents,
    refresh: () => {
      renderStrip();
      renderCurrentSign();
      updatePlayBtn();
    }
  };
}
