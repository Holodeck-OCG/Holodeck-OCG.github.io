/**
 * About Modal - Shared modal logic
 * Used by: index.js, card-library.js, deckbuilder.js, quiz.js, tournaments.js
 */

// Inline styles make the modal work even if an old cached stylesheet is
// still loaded (VS Code preview browsers cache aggressively).
function styleOverlay(overlay) {
  if (!overlay) return;
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.zIndex = "2000";
  overlay.style.display = "flex";
  overlay.style.alignItems = "center";
  overlay.style.justifyContent = "center";
}
function styleModal(modal) {
  if (!modal) return;
  modal.style.position = "fixed";
  modal.style.top = "50%";
  modal.style.left = "50%";
  modal.style.transform = "translate(-50%, -50%)";
  modal.style.zIndex = "2001";
  modal.style.display = "flex";
  modal.style.flexDirection = "column";
  modal.style.width = "min(90vw, 500px)";
  modal.style.maxWidth = "500px";
  modal.style.maxHeight = "85vh";
  modal.style.overflowY = "auto";
}
function clearStyles(el) {
  if (!el) return;
  [
    "position", "inset", "zIndex", "display", "alignItems",
    "justifyContent", "top", "left", "transform", "flexDirection",
    "width", "maxWidth", "maxHeight", "overflowY",
  ].forEach((prop) => { el.style[prop] = ""; });
}

export function openAboutModal() {
  const modal = document.getElementById("about-modal");
  const overlay = document.getElementById("about-overlay");
  if (modal) { modal.classList.add("open"); styleModal(modal); }
  if (overlay) { overlay.classList.add("open"); styleOverlay(overlay); }
}

export function closeAboutModal() {
  const modal = document.getElementById("about-modal");
  const overlay = document.getElementById("about-overlay");
  if (modal) { modal.classList.remove("open"); clearStyles(modal); }
  if (overlay) { overlay.classList.remove("open"); clearStyles(overlay); }
}

// Make available globally for inline onclick handlers
window.openAboutModal = openAboutModal;
window.closeAboutModal = closeAboutModal;