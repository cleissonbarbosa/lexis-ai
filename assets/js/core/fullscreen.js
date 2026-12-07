export function createFullscreenController(state, doc) {
  let enteredNativeFullscreen = false;

  function getCard() {
    return doc.querySelector(".camera-card");
  }

  function getFullscreenElement() {
    return doc.fullscreenElement || doc.webkitFullscreenElement || null;
  }

  function applyFullscreenUi(card) {
    card.classList.add("fullscreen-mode");
    doc.body.classList.add("is-fullscreen");
    state.isFullscreen = true;
    doc.body.style.overflow = "hidden";
  }

  function clearFullscreenUi(card) {
    card.classList.remove("fullscreen-mode");
    doc.body.classList.remove("is-fullscreen");
    state.isFullscreen = false;
    enteredNativeFullscreen = false;
    doc.body.style.overflow = "";
  }

  function enterFullscreen() {
    const card = getCard();
    if (!card) return;

    applyFullscreenUi(card);

    // Request fullscreen on documentElement (NOT card) so modals (#displayModalOverlay,
    // #settingsOverlay) and #toast remain ABOVE .camera-card inside the Top Layer!
    const root = doc.documentElement;
    const requestFullscreen = root.requestFullscreen || root.webkitRequestFullscreen;
    if (requestFullscreen) {
      try {
        const result = requestFullscreen.call(root);
        if (result && typeof result.then === "function") {
          result
            .then(() => { enteredNativeFullscreen = true; })
            .catch(() => { enteredNativeFullscreen = false; });
        }
      } catch {
        enteredNativeFullscreen = false;
      }
    }
  }

  function exitFullscreen() {
    const card = getCard();
    if (!card) return;

    const exitNativeFullscreen = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (getFullscreenElement() && exitNativeFullscreen) {
      try {
        const result = exitNativeFullscreen.call(doc);
        if (result && typeof result.catch === "function") {
          result.catch(() => {});
        }
      } catch {
        // Ignore
      }
    }

    clearFullscreenUi(card);
  }

  function toggleFullscreen() {
    if (state.isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }

  function handleFullscreenChange() {
    const card = getCard();
    if (!card) return;

    if (enteredNativeFullscreen && !getFullscreenElement() && state.isFullscreen) {
      clearFullscreenUi(card);
    }
  }

  doc.addEventListener("fullscreenchange", handleFullscreenChange);
  doc.addEventListener("webkitfullscreenchange", handleFullscreenChange);

  return {
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen
  };
}
