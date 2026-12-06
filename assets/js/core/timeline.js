/**
 * Throttled / transition-based Detection Timeline controller.
 * Avoids 30 DOM mutations/second and fixes missing CSS variable bug.
 */
export function createTimelineController(timelineEl) {
  const MAX_ITEMS = 24;
  const MIN_SAMPLE_MS = 380;

  let lastLoggedLetter = undefined;
  let lastLoggedAt = 0;

  function push(letter, confidence) {
    if (!timelineEl) return;

    const now = Date.now();
    const changed = letter !== lastLoggedLetter;

    if (!changed && now - lastLoggedAt < MIN_SAMPLE_MS) {
      return;
    }

    // Avoid spamming empty "-" dots when no hand is present
    if (!letter && lastLoggedLetter === null) {
      return;
    }

    lastLoggedLetter = letter;
    lastLoggedAt = now;

    const entry = document.createElement("button");
    entry.type = "button";
    entry.className = "timeline-dot";

    const pct = Math.round((confidence || 0) * 100);
    if (letter) {
      const hue = Math.round(Math.min(1, Math.max(0, confidence)) * 120);
      entry.style.backgroundColor = `hsl(${hue}, 68%, 42%)`;
      entry.textContent = letter.length > 2 ? letter.slice(0, 2) : letter;
      entry.title = `${letter} (${pct}%)`;
      entry.setAttribute("aria-label", `${letter} ${pct}%`);
    } else {
      entry.style.backgroundColor = "var(--ink-subtle)";
      entry.textContent = "·";
      entry.title = "—";
      entry.setAttribute("aria-label", "Sem detecção");
    }

    timelineEl.appendChild(entry);

    while (timelineEl.children.length > MAX_ITEMS) {
      timelineEl.removeChild(timelineEl.firstChild);
    }

    timelineEl.scrollLeft = timelineEl.scrollWidth;
  }

  function clear() {
    if (!timelineEl) return;
    timelineEl.innerHTML = "";
    lastLoggedLetter = undefined;
    lastLoggedAt = 0;
  }

  return { push, clear };
}
