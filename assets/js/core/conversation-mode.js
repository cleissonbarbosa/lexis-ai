/**
 * Face-to-Face Conversation Mode & Giant Display Card (180° Flippable)
 * Keeps the entire two-way conversation inside the Conversation tab, including
 * an inline Libras animation drawer so replying never ejects the user to another tab.
 */

import { SIGN_GESTURES } from "../data/sign-gestures.js";
import { renderAllIcons } from "./icons.js";

function normalizeChars(text) {
  const placeholder = "__CEDILLA__";
  return (text || "")
    .toUpperCase()
    .replace(/Ç/g, placeholder)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(new RegExp(placeholder, "g"), "Ç")
    .replace(/[^A-ZÇ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function createConversationController({
  state,
  ui,
  t,
  speakText,
  clearSentenceSilent,
  showToast
}) {
  /** @type {Array<{role: 'signer' | 'hearing', text: string, time: string}>} */
  let messages = [];
  let isRotated = false;
  let previewTimer = null;
  let previewChars = [];
  let previewIdx = 0;

  function formatTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function stopInlinePreview() {
    if (previewTimer) {
      clearInterval(previewTimer);
      previewTimer = null;
    }
  }

  function renderInlinePreviewFrame() {
    if (!ui.convSignPreview || !previewChars.length) return;
    const ch = previewChars[previewIdx];
    const langData = SIGN_GESTURES[state.signLanguageId] || SIGN_GESTURES.libras;
    const info = langData.alphabet[ch] || SIGN_GESTURES.libras.alphabet[ch];

    if (ui.convSignLetter) ui.convSignLetter.textContent = ch === " " ? "␣" : ch;
    if (ui.convSignVisual) {
      if (ch === " ") {
        ui.convSignVisual.innerHTML = `<span class="reverse-space-badge">${t("btnSpace")}</span>`;
      } else if (info?.icon) {
        ui.convSignVisual.innerHTML = `<img class="conv-preview-svg hand-icon" src="${info.icon}" alt="${ch}">`;
      } else {
        ui.convSignVisual.innerHTML = `<span class="conv-preview-emoji">${info?.emoji || "✋"}</span>`;
      }
    }
  }

  function showInlineLibras(text) {
    if (!ui.convSignPreview) return;
    stopInlinePreview();
    previewChars = Array.from(normalizeChars(text));
    previewIdx = 0;
    if (!previewChars.length) return;

    if (ui.convSignPhrase) ui.convSignPhrase.textContent = text;
    ui.convSignPreview.hidden = false;
    renderInlinePreviewFrame();

    previewTimer = setInterval(() => {
      previewIdx = (previewIdx + 1) % previewChars.length;
      renderInlinePreviewFrame();
    }, 850);
  }

  function hideInlineLibras() {
    stopInlinePreview();
    if (ui.convSignPreview) ui.convSignPreview.hidden = true;
  }

  function syncToolbarState() {
    const clean = (state.sentence || "").trim();
    if (ui.btnConvAddSigned) {
      ui.btnConvAddSigned.disabled = clean.length === 0;
    }
    if (ui.convPendingPreview) {
      ui.convPendingPreview.hidden = clean.length === 0;
      ui.convPendingPreview.textContent = clean.length > 36 ? `"${clean.slice(0, 36)}..."` : `"${clean}"`;
    }
    if (ui.btnConvClear) {
      ui.btnConvClear.disabled = messages.length === 0;
    }
  }

  function renderMessages() {
    syncToolbarState();
    if (!ui.conversationList) return;
    if (!messages.length) {
      ui.conversationList.innerHTML = `<p class="muted conversation-empty">${t("conversationEmpty")}</p>`;
      return;
    }

    ui.conversationList.innerHTML = "";
    messages.forEach((msg) => {
      const bubble = document.createElement("div");
      bubble.className = `conv-bubble conv-${msg.role}`;

      const textEl = document.createElement("p");
      textEl.className = "conv-text";
      textEl.textContent = msg.text;

      const meta = document.createElement("div");
      meta.className = "conv-meta";

      const timeEl = document.createElement("span");
      timeEl.textContent = `${msg.role === "signer" ? t("convRoleSigner") : t("convRoleText")} · ${msg.time}`;
      meta.appendChild(timeEl);

      const actSpeak = document.createElement("button");
      actSpeak.type = "button";
      actSpeak.className = "conv-mini-btn";
      actSpeak.innerHTML = '<i data-lucide="volume-2" class="lucide-icon"></i>';
      actSpeak.title = t("btnSpeak");
      actSpeak.setAttribute("aria-label", t("btnSpeak"));
      actSpeak.addEventListener("click", () => speakText(msg.text));
      meta.appendChild(actSpeak);

      const actSign = document.createElement("button");
      actSign.type = "button";
      actSign.className = "conv-mini-btn";
      actSign.innerHTML = '<i data-lucide="hand" class="lucide-icon"></i>';
      actSign.title = t("conversationSendReply");
      actSign.setAttribute("aria-label", t("conversationSendReply"));
      actSign.addEventListener("click", () => showInlineLibras(msg.text));
      meta.appendChild(actSign);

      const actBig = document.createElement("button");
      actBig.type = "button";
      actBig.className = "conv-mini-btn";
      actBig.innerHTML = '<i data-lucide="maximize-2" class="lucide-icon"></i>';
      actBig.title = t("btnGiantDisplay");
      actBig.setAttribute("aria-label", t("btnGiantDisplay"));
      actBig.addEventListener("click", () => openGiantDisplay(msg.text));
      meta.appendChild(actBig);

      bubble.appendChild(textEl);
      bubble.appendChild(meta);
      ui.conversationList.appendChild(bubble);
    });

    renderAllIcons(ui.conversationList);
    ui.conversationList.scrollTop = ui.conversationList.scrollHeight;
  }

  function addMessage(role, text) {
    const clean = (text || "").trim();
    if (!clean) return;
    messages.push({ role, text: clean, time: formatTime() });
    renderMessages();
  }

  function openGiantDisplay(text = state.sentence) {
    const clean = (text || "").trim();
    if (!clean || !ui.displayModalOverlay) return;
    isRotated = false;
    state.displayModalOpen = true;
    ui.displayModalText.textContent = clean;
    ui.displayModalContent?.classList.remove("is-rotated");
    ui.displayModalOverlay.hidden = false;
    requestAnimationFrame(() => ui.displayModalOverlay.classList.add("show"));
  }

  function closeGiantDisplay() {
    if (!ui.displayModalOverlay) return;
    state.displayModalOpen = false;
    ui.displayModalOverlay.classList.remove("show");
    setTimeout(() => {
      ui.displayModalOverlay.hidden = true;
    }, 220);
  }

  function bindEvents() {
    ui.btnConvAddSigned?.addEventListener("click", () => {
      const clean = state.sentence.trim();
      if (!clean) return;
      addMessage("signer", clean);
      speakText(clean);
      clearSentenceSilent?.();
      showToast?.(t("toastMessageSent"));
      syncToolbarState();
    });

    ui.btnConvClear?.addEventListener("click", () => {
      messages = [];
      hideInlineLibras();
      renderMessages();
    });

    ui.btnConvClosePreview?.addEventListener("click", hideInlineLibras);

    ui.btnConvSendReply?.addEventListener("click", () => {
      const reply = ui.convReplyInput?.value.trim();
      if (!reply) return;
      addMessage("hearing", reply);
      ui.convReplyInput.value = "";
      showInlineLibras(reply);
    });

    ui.convReplyInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        ui.btnConvSendReply?.click();
      }
    });

    ui.btnGiantDisplay?.addEventListener("click", () => openGiantDisplay(state.sentence));
    ui.btnDisplayClose?.addEventListener("click", closeGiantDisplay);
    ui.btnDisplayRotate?.addEventListener("click", () => {
      isRotated = !isRotated;
      ui.displayModalContent?.classList.toggle("is-rotated", isRotated);
    });
    ui.btnDisplaySpeak?.addEventListener("click", () => {
      speakText(ui.displayModalText?.textContent || "");
    });
    ui.displayModalOverlay?.addEventListener("click", (e) => {
      if (e.target === ui.displayModalOverlay) closeGiantDisplay();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.displayModalOpen) {
        closeGiantDisplay();
      }
    });
  }

  return {
    bindEvents,
    addMessage,
    renderMessages,
    syncToolbarState,
    openGiantDisplay,
    closeGiantDisplay
  };
}
