import { PHRASES_STORAGE_KEY } from "./constants.js";
import { SIGN_GESTURES } from "../data/sign-gestures.js";

function wrapWords(ctx, text, maxWidth) {
  const paragraphs = text.split("\n");
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(" ");
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break single super-long word gracefully
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current || !lines.length) lines.push(current);
  }
  return lines;
}

function loadSvgImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function createTextOutputController({
  state,
  getActiveSignLanguage,
  showToastKey,
  onSpeakingChange,
  t
}) {
  let savedPhrases = [];

  function loadSavedPhrases() {
    try {
      const raw = localStorage.getItem(PHRASES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      savedPhrases = Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      savedPhrases = [];
    }
    return savedPhrases;
  }

  function saveCurrentPhrase(text = state.sentence) {
    const clean = (text || "").trim();
    if (!clean) return savedPhrases;
    savedPhrases = [clean, ...savedPhrases.filter((p) => p !== clean)].slice(0, 12);
    try {
      localStorage.setItem(PHRASES_STORAGE_KEY, JSON.stringify(savedPhrases));
    } catch {
      // Ignore storage errors
    }
    showToastKey("toastPhraseSaved");
    return savedPhrases;
  }

  function deleteSavedPhrase(index) {
    savedPhrases.splice(index, 1);
    try {
      localStorage.setItem(PHRASES_STORAGE_KEY, JSON.stringify(savedPhrases));
    } catch {
      // Ignore
    }
    return savedPhrases;
  }

  async function copySentence() {
    if (!state.sentence) return;
    const text = state.sentence.trimEnd();
    try {
      await navigator.clipboard.writeText(text);
      showToastKey("toastTextCopied");
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
      showToastKey("toastTextCopied");
    }
  }

  function stopSpeaking() {
    const synth = window.speechSynthesis;
    if (synth) synth.cancel();
    state.isSpeaking = false;
    onSpeakingChange?.(false);
  }

  function getAvailableVoices() {
    const synth = window.speechSynthesis;
    return synth ? synth.getVoices() : [];
  }

  function speakText(customText = null) {
    const text = (customText ?? state.sentence)?.trim();
    if (!text) return;

    const synth = window.speechSynthesis;
    if (!synth || typeof window.SpeechSynthesisUtterance === "undefined") {
      showToastKey("toastSpeechUnavailable");
      return;
    }

    // If user clicked Speak button while already speaking the full sentence, stop it
    if (customText === null && state.isSpeaking) {
      stopSpeaking();
      return;
    }

    const langMap = {
      "pt-BR": "pt-BR",
      "pt-PT": "pt-PT",
      en: "en-US",
      ur: "ur",
      "zh-CN": "zh-CN",
      ja: "ja-JP"
    };
    const preferredLang = langMap[state.locale] || state.locale || "pt-BR";

    const pickVoice = (voices) => {
      if (state.ttsVoice) {
        const chosen = voices.find((v) => v.name === state.ttsVoice);
        if (chosen) return chosen;
      }
      const exact = voices.find((voice) => voice.lang === preferredLang);
      if (exact) return exact;
      const base = preferredLang.split("-")[0].toLowerCase();
      return (
        voices.find((voice) => voice.lang?.toLowerCase().startsWith(`${base}-`)) ||
        voices.find((voice) => voice.default) ||
        voices[0] ||
        null
      );
    };

    let spoken = false;

    const speakNow = () => {
      if (spoken) return;
      spoken = true;

      const utterance = new SpeechSynthesisUtterance(text);
      let started = false;
      let settled = false;

      utterance.lang = preferredLang;
      utterance.rate = Number(state.ttsRate) || 0.95;
      utterance.pitch = Number(state.ttsPitch) || 1.0;

      utterance.onstart = () => {
        if (settled) return;
        started = true;
        state.isSpeaking = true;
        onSpeakingChange?.(true);
        if (customText === null) showToastKey("toastSpeaking");
      };

      utterance.onerror = () => {
        if (settled) return;
        settled = true;
        state.isSpeaking = false;
        onSpeakingChange?.(false);
        if (customText === null) showToastKey("toastSpeechUnavailable");
      };

      utterance.onend = () => {
        settled = true;
        state.isSpeaking = false;
        onSpeakingChange?.(false);
      };

      const voice = pickVoice(synth.getVoices());
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || preferredLang;
      }

      synth.cancel();
      synth.speak(utterance);

      setTimeout(() => {
        if (started || settled) return;
        settled = true;
        state.isSpeaking = false;
        onSpeakingChange?.(false);
        if (customText === null) showToastKey("toastSpeechUnavailable");
      }, 1500);
    };

    if (synth.getVoices().length > 0) {
      speakNow();
      return;
    }

    const handleVoicesChanged = () => speakNow();
    synth.addEventListener?.("voiceschanged", handleVoicesChanged, { once: true });
    setTimeout(() => speakNow(), 300);
  }

  function exportAsText() {
    const clean = state.sentence?.trim();
    if (!clean) return;
    const blob = new Blob([clean], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = `lexis-ai-${Date.now()}.txt`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToastKey("toastExported");
  }

  async function shareSentence() {
    const clean = state.sentence?.trim();
    if (!clean) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Lexis AI", text: clean });
        showToastKey("toastShared");
        return;
      } catch {
        // User cancelled or failed; fall back to copy
      }
    }
    await copySentence();
  }

  async function exportAsImage({ bilingual = false } = {}) {
    const text = state.sentence?.trim();
    if (!text) return;

    const canvas = document.createElement("canvas");
    const w = 960;
    const c = canvas.getContext("2d");

    // Measure wrapped lines first to compute dynamic card height
    const fontSize = text.length > 80 ? 28 : text.length > 40 ? 34 : 42;
    c.font = `bold ${fontSize}px 'Sora', sans-serif`;
    const lines = wrapWords(c, text, w - 110);
    const lineHeight = Math.round(fontSize * 1.32);

    // Optional Libras bilingual strip
    const librasAlphabet = SIGN_GESTURES.libras.alphabet;
    const signChars = bilingual
      ? Array.from(text.toUpperCase()).filter((ch) => librasAlphabet[ch] || ch === " ").slice(0, 28)
      : [];

    const iconsPerRow = 10;
    const iconCell = 74;
    const iconRows = bilingual && signChars.length ? Math.ceil(signChars.length / iconsPerRow) : 0;
    const bilingualHeight = iconRows > 0 ? iconRows * (iconCell + 18) + 40 : 0;

    const h = Math.max(420, 180 + lines.length * lineHeight + bilingualHeight);
    canvas.width = w;
    canvas.height = h;

    // Background (Warm Editorial Paper / Warm Obsidian)
    c.fillStyle = state.darkMode ? "#1c1a17" : "#f5f2eb";
    c.fillRect(0, 0, w, h);

    // Subtle hairline editorial frame
    c.strokeStyle = state.darkMode ? "rgba(63,184,173,0.32)" : "rgba(15,92,92,0.22)";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(18, 18, w - 36, h - 36, 18);
    c.stroke();

    // Header
    c.font = "700 24px 'Fraunces', Georgia, serif";
    c.fillStyle = state.darkMode ? "#3fb8ad" : "#0f5c5c";
    c.textAlign = "left";
    c.fillText("Lexis AI", 42, 56);

    const lang = getActiveSignLanguage();
    c.font = "12px 'JetBrains Mono', monospace";
    c.fillStyle = state.darkMode ? "#8b847a" : "#78716c";
    const bilingualTag = t ? t("bilingualCardTag") : "Cartão ilustrado";
    c.fillText(`${lang.label}${bilingual ? ` · ${bilingualTag}` : ""}`, 42, 78);

    // Wrapped text
    c.font = `600 ${fontSize}px 'Fraunces', Georgia, serif`;
    c.fillStyle = state.darkMode ? "#f2eee8" : "#1c1917";
    c.textAlign = "center";

    const textBlockTop = bilingualHeight > 0 ? 125 : Math.max(130, (h - lines.length * lineHeight) / 2 + fontSize * 0.4);
    lines.forEach((ln, i) => {
      c.fillText(ln, w / 2, textBlockTop + i * lineHeight);
    });

    // Bilingual Libras SVG tiles
    if (bilingual && signChars.length) {
      const stripTop = textBlockTop + lines.length * lineHeight + 28;
      const loadedMap = new Map();
      const uniqueLetters = [...new Set(signChars.filter((ch) => librasAlphabet[ch]?.icon))];
      await Promise.all(
        uniqueLetters.map(async (letter) => {
          const img = await loadSvgImage(librasAlphabet[letter].icon);
          if (img) loadedMap.set(letter, img);
        })
      );

      for (let i = 0; i < signChars.length; i++) {
        const ch = signChars[i];
        const row = Math.floor(i / iconsPerRow);
        const col = i % iconsPerRow;
        const rowLen = Math.min(iconsPerRow, signChars.length - row * iconsPerRow);
        const rowWidth = rowLen * (iconCell + 8) - 8;
        const startX = (w - rowWidth) / 2;
        const x = startX + col * (iconCell + 8);
        const y = stripTop + row * (iconCell + 18);

        if (ch === " ") continue;

        c.fillStyle = state.darkMode ? "#24211d" : "#fdfcf9";
        c.strokeStyle = state.darkMode ? "rgba(63, 184, 173, 0.25)" : "rgba(15, 92, 92, 0.18)";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(x, y, iconCell, iconCell + 6, 10);
        c.fill();
        c.stroke();

        const img = loadedMap.get(ch);
        if (img) {
          c.save();
          if (state.darkMode) c.filter = "invert(0.92) sepia(0.08) brightness(0.95)";
          c.drawImage(img, x + 13, y + 6, 48, 48);
          c.restore();
        }

        c.font = "600 13px 'JetBrains Mono', monospace";
        c.fillStyle = state.darkMode ? "#3fb8ad" : "#0f5c5c";
        c.textAlign = "center";
        c.fillText(ch, x + iconCell / 2, y + iconCell);
      }
    }

    // Footer
    c.font = "11px 'JetBrains Mono', monospace";
    c.fillStyle = state.darkMode ? "#8b847a" : "#78716c";
    c.textAlign = "center";
    c.fillText(t ? t("cardFooterTag") : "lexis-ai · tudo direto no navegador", w / 2, h - 28);

    const link = document.createElement("a");
    link.download = `lexis-ai-${bilingual ? "libras-" : ""}${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToastKey("toastExported");
  }

  return {
    loadSavedPhrases,
    saveCurrentPhrase,
    deleteSavedPhrase,
    copySentence,
    speakText,
    stopSpeaking,
    getAvailableVoices,
    exportAsText,
    shareSentence,
    exportAsImage
  };
}
