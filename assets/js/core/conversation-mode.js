/**
 * Face-to-Face Conversation Mode & Giant Display Card (180° Flippable)
 * Enables local two-way communication between a signer and a hearing person.
 */

export function createConversationController({
  state,
  ui,
  t,
  speakText,
  onAnimateInLibras,
  clearSentence
}) {
  /** @type {Array<{role: 'signer' | 'hearing', text: string, time: string}>} */
  let messages = [];
  let isRotated = false;

  function formatTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function renderMessages() {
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
      actSign.title = t("tabTranslate");
      actSign.setAttribute("aria-label", t("tabTranslate"));
      actSign.addEventListener("click", () => onAnimateInLibras?.(msg.text));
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

    if (typeof lucide !== "undefined") lucide.createIcons();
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
      clearSentence?.();
    });

    ui.btnConvSendReply?.addEventListener("click", () => {
      const reply = ui.convReplyInput?.value.trim();
      if (!reply) return;
      addMessage("hearing", reply);
      ui.convReplyInput.value = "";
      onAnimateInLibras?.(reply);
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
    openGiantDisplay,
    closeGiantDisplay
  };
}
