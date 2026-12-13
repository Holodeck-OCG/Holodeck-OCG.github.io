// ========================================================
// 0. SHARED MODAL HELPERS
// ========================================================
// Applied as inline styles so the About/Add/Edit dialogs still render when a
// cached stylesheet is stale. Respects the mobile bottom-sheet layout used by
// the per-page CSS files.
(function () {
  const STYLE_PROPS = [
    "position", "inset", "zIndex", "display", "alignItems", "justifyContent",
    "top", "right", "bottom", "left", "transform", "flexDirection",
    "width", "maxWidth", "maxHeight", "overflowY", "borderRadius",
    "paddingBottom", "background", "backdropFilter",
  ];
  function clear(el) {
    if (!el) return;
    STYLE_PROPS.forEach((p) => { el.style[p] = ""; });
  }
  function styleOverlay(overlay) {
    if (!overlay) return;
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.zIndex = "2000";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.background = overlay.style.background || "rgba(0,0,0,0.6)";
    overlay.style.backdropFilter = overlay.style.backdropFilter || "blur(4px)";
  }
  function styleModal(modal) {
    if (!modal) return;
    const overlayId = modal.closest('.about-overlay')?.id || '';
    const isAdminModal = overlayId === 'admin-modal' || overlayId === 'update-modal';
    modal.style.position = "fixed";
    modal.style.zIndex = "2001";
    modal.style.display = "flex";
    modal.style.flexDirection = "column";
    modal.style.overflowY = "auto";
    modal.style.maxHeight = "85vh";
    if (window.matchMedia && window.matchMedia("(max-width: 1024px)").matches && !isAdminModal) {
      modal.style.top = "auto";
      modal.style.right = "0";
      modal.style.bottom = "0";
      modal.style.left = "0";
      modal.style.width = "100%";
      modal.style.maxWidth = "none";
      modal.style.transform = "none";
    } else {
      modal.style.top = "50%";
      modal.style.left = "50%";
      modal.style.transform = "translate(-50%, -50%)";
      modal.style.width = "min(90vw, 500px)";
      modal.style.maxWidth = isAdminModal ? "500px" : "500px";
      if (window.matchMedia && window.matchMedia("(max-width: 1024px)").matches && isAdminModal) {
        modal.style.maxHeight = "70vh";
      }
    }
  }
  window.showOverlayModal = function (overlayId) {
    const overlay = document.getElementById(overlayId);
    if (!overlay) return;
    const nested = overlay.classList && overlay.classList.contains("about-overlay")
      ? overlay.querySelector(".about-modal")
      : null;
    const modal = nested || document.getElementById("about-modal");
    overlay.classList.add("open");
    styleOverlay(overlay);
    if (modal) { modal.classList.add("open"); styleModal(modal); }
  };
  window.closeOverlayModal = function (overlayId) {
    const overlay = document.getElementById(overlayId);
    if (!overlay) return;
    const nested = overlay.classList && overlay.classList.contains("about-overlay")
      ? overlay.querySelector(".about-modal")
      : null;
    const modal = nested || document.getElementById("about-modal");
    overlay.classList.remove("open");
    clear(overlay);
    if (modal) { modal.classList.remove("open"); clear(modal); }
  };
})();

// ========================================================
// 1. SYSTEM PROMPTS
// ========================================================
const hololiveSystemPrompt = `You are an expert translator for the Hololive Official Card Game. 
Translate the provided Japanese card text into English. 
You MUST adhere to the following official game glossary:
- Translate the energy resource as "Cheer" (do not use "Yell").
- Capitalize official mechanics: "Bloom", "Collab", "Arts", and "Oshi Skill".
- Ensure card types strictly match one of the following: "Oshi", "Holomem", "Support", or "Cheer".

Return the translation strictly as valid JSON matching this schema:
{
  "card_name": "String",
  "card_type": "String",
  "bloom_level": "String (e.g., 'Debut', '1st', '2nd', 'Spot' or null if not applicable)",
  "card_id": "String (e.g., 'hBP01-001' usually found at bottom right, or null)",
  "hp": "Number or null",
  "arts_text": "String or null",
  "skills_text": "String or null"
}`;

// ========================================================
// 2. HELPER FUNCTIONS & API CONNECTOR
// ========================================================
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = (error) => reject(error);
  });
}

function generateThumbnail(base64Image) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 64;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");

      const scale = Math.max(size / img.width, size / img.height);
      const x = (size / scale - img.width) / 2;
      const y = (size / scale - img.height) / 2;

      ctx.scale(scale, scale);
      ctx.drawImage(img, x, y);

      resolve(canvas.toDataURL("image/jpeg", 0.4));
    };
    img.src = "data:image/jpeg;base64," + base64Image;
  });
}

// ── DYNAMIC SKILL PARSER ──
function parseSkillText(rawText) {
  // Safety string conversion to prevent crashes on bad data
  let skillText = rawText ? String(rawText) : "None";

  // 👉 THE FIX: Convert angle brackets to safe HTML entities right away
  skillText = skillText.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  let labelText = "Card Effect";
  let labelBg = "var(--holo-blue)";
  let isNone = false;

  if (
    skillText.includes("Bloom Effect") ||
    skillText.includes("Bloom effect")
  ) {
    labelText = "Bloom Effect";
    labelBg = "var(--holo-blue)";
    skillText = skillText.replace(/Bloom [Ee]ffect:?\s*/, "").trim();
  } else if (
    skillText.includes("Collab Effect") ||
    skillText.includes("Collab effect")
  ) {
    labelText = "Collab Effect";
    labelBg = "var(--holo-rose)";
    skillText = skillText.replace(/Collab [Ee]ffect:?\s*/, "").trim();
  } else if (skillText.includes("Gift")) {
    labelText = "Gift";
    labelBg = "var(--holo-teal)";
    skillText = skillText.replace(/Gift:?\s*/, "").trim();
  } else if (
    skillText !== "None" &&
    skillText.trim() !== "" &&
    skillText !== "-"
  ) {
    labelText = "Auto / Card Effect";
    labelBg = "var(--holo-orange)";
  } else {
    isNone = true;
  }

  return { skillText, labelText, labelBg, isNone };
}

async function translateCard(cardText, imageBase64, systemPrompt) {
  const workerUrl = "https://holomtg-translator.siusprass.workers.dev";
  try {
    const response = await fetch(workerUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        textToTranslate:
          cardText || "Translate the rules text visible on this card image.",
        imageBase64: imageBase64,
        systemInstruction: systemPrompt,
      }),
    });
    const result = await response.json();
    if (result.error) return null;

    let cleanJsonText = result.candidates[0].content.parts[0].text.trim();
    cleanJsonText = cleanJsonText
      .split("```json")
      .join("")
      .split("```")
      .join("")
      .trim();

    return JSON.parse(cleanJsonText);
  } catch (error) {
    return null;
  }
}

// ========================================================
// 3. HISTORY MANAGEMENT (LOCAL STORAGE)
// ========================================================
const MAX_HISTORY = 20;

function getHistory() {
  const saved = localStorage.getItem("ocgScannerHistory");
  return saved ? JSON.parse(saved) : [];
}

async function saveToHistory(cardData, originalBase64) {
  if (
    !cardData ||
    !cardData.card_name ||
    cardData.card_name.toLowerCase() === "unknown card"
  )
    return;

  const thumbnail = originalBase64
    ? await generateThumbnail(originalBase64)
    : null;
  cardData.thumbnail = thumbnail;

  let history = getHistory();
  history.unshift(cardData);

  if (history.length > MAX_HISTORY) {
    history = history.slice(0, MAX_HISTORY);
  }
  localStorage.setItem("ocgScannerHistory", JSON.stringify(history));
  renderHistory();
}

function deleteHistoryItem(index) {
  let history = getHistory();
  history.splice(index, 1);
  localStorage.setItem("ocgScannerHistory", JSON.stringify(history));
  renderHistory();
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str).replace(/[&<>'"]/g, (match) => {
    const escapeMap = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };
    return escapeMap[match];
  });
}

function renderHistory() {
  const container = document.getElementById("history-container");
  const history = getHistory();
  const clearBtn = document.getElementById("clear-history-btn");

  if (!container) return;

  if (history.length === 0) {
    container.innerHTML = `<div class="history-empty">No recent scans yet. Your last 20 cards will appear here.</div>`;
    if (clearBtn) clearBtn.style.display = "none";
    return;
  }

  if (clearBtn) clearBtn.style.display = "block";
  container.innerHTML = "";

  const itemHtmlList = [];
  history.forEach((card, index) => {
    const type = escapeHtml(card.card_type || "Type");
    const hp = card.hp ? ` | HP: ${escapeHtml(card.hp)}` : "";
    const level = card.bloom_level ? `[${escapeHtml(card.bloom_level)}] ` : "";
    const id = card.card_id ? ` • ${escapeHtml(card.card_id)}` : "";
    const name = escapeHtml(card.card_name || "");
    const arts = escapeHtml(card.arts_text || "None");

    const imgTag = card.thumbnail
      ? `<img src="${card.thumbnail}" class="history-thumb" alt="thumb" decoding="async"/>`
      : `<div class="history-thumb" style="background:#333;"></div>`;

    const parsedSkill = parseSkillText(card.skills_text);
    const skillHtml = parsedSkill.isNone
      ? ""
      : `
            <div class="result-item item-skills">
                <div class="result-label" style="color: ${parsedSkill.labelBg}; font-weight:800; font-size:0.85rem; text-transform:uppercase;">${parsedSkill.labelText}</div>
                <div class="result-value">${parsedSkill.skillText}</div>
            </div>
        `;

    const itemHTML = `
            <div class="history-item">
                <button class="accordion-btn">
                    <div class="accordion-title-area">
                        ${imgTag}
                        <div>
                            <div>${level}${name}</div>
                            <div class="accordion-meta">${type}${id}</div>
                        </div>
                    </div>
                </button>
                <div class="accordion-content">
                    <div class="accordion-inner-grid">
                        <div class="result-item item-stats">
                            <div class="result-label" style="color: var(--text-mid); font-size: 0.85rem; text-transform: uppercase; font-weight: 800;">Card Stats</div>
                            <div class="result-value">${type}${hp}</div>
                        </div>
                        ${skillHtml}
                        <div class="result-item item-arts">
                            <div class="result-label" style="color: var(--brand-pink); font-size: 0.85rem; text-transform: uppercase; font-weight: 800;">Arts Skill</div>
                            <div class="result-value">${arts}</div>
                        </div>
                        <button class="btn-delete-item" data-index="${index}">Delete This Scan</button>
                    </div>
                </div>
            </div>
        `;
    itemHtmlList.push(itemHTML);
  });
  container.innerHTML = itemHtmlList.join("");

  const accButtons = document.querySelectorAll(".accordion-btn");
  accButtons.forEach((btn) => {
    btn.addEventListener("click", function () {
      this.classList.toggle("active");
      const content = this.nextElementSibling;
      if (content.style.maxHeight) {
        content.style.maxHeight = null;
      } else {
        content.style.maxHeight = content.scrollHeight + "px";
      }
    });
  });

  const deleteButtons = document.querySelectorAll(".btn-delete-item");
  deleteButtons.forEach((btn) => {
    btn.addEventListener("click", function () {
      const index = this.getAttribute("data-index");
      deleteHistoryItem(index);
    });
  });
}

renderHistory();

// ========================================================
// 4. UI UPDATER & STATE MANAGEMENT
// ========================================================
let isProcessing = false;
let currentBase64 = null;

function startCooldown(buttonElement, seconds) {
  let timeLeft = seconds;
  const timer = setInterval(() => {
    if (buttonElement)
      buttonElement.innerText = `API Busy. Retry in ${timeLeft}s...`;
    timeLeft--;
    if (timeLeft < 0) {
      clearInterval(timer);
      isProcessing = false;
      if (buttonElement) {
        buttonElement.innerText = "Translate Text / Retry Image";
        buttonElement.style.cursor = "pointer";
        buttonElement.style.opacity = "1";
      }
      const skillsOutput = document.getElementById("result-skills");
      if (skillsOutput) skillsOutput.innerText = "Ready to retry.";
    }
  }, 1000);
}

async function handleTranslation(rawText, imageBase64) {
  if (isProcessing) return;

  const nameOutput = document.getElementById("result-name");
  // SAFETY CHECK: If we are not on the Scanner page, politely ignore the command
  if (!nameOutput) return;

  isProcessing = true;
  const btn = document.getElementById("translate-hololive-btn");
  const statsOutput = document.getElementById("result-stats");
  const artsOutput = document.getElementById("result-arts");
  const skillsOutput = document.getElementById("result-skills");
  const skillSection = document.getElementById("proxy-section-skill");
  const skillLabel = document.getElementById("proxy-label-skill");

  try {
    // Safely update UI to loading state
    if (skillSection && skillLabel) {
      skillSection.style.display = "block";
      skillLabel.innerText = "Scanning Effect...";
      skillLabel.style.background = "var(--holo-blue)";
    }

    nameOutput.innerText = "Processing card scan...";
    statsOutput.innerText = "...";
    artsOutput.innerText = "Reading damage values...";
    skillsOutput.innerText = "Translating text...";

    if (btn) {
      btn.innerText = "Translating...";
      btn.style.opacity = "0.5";
      btn.style.cursor = "not-allowed";
    }

    const translatedData = await translateCard(
      rawText,
      imageBase64,
      hololiveSystemPrompt,
    );

    if (translatedData) {
      nameOutput.innerText = translatedData.card_name || "Unknown Card";
      const type = translatedData.card_type || "Unknown Type";
      const hp = translatedData.hp ? `| HP: ${translatedData.hp}` : "";
      statsOutput.innerText = `${type} ${hp}`;
      artsOutput.innerText = translatedData.arts_text || "No Arts skill found.";

      const parsedSkill = parseSkillText(translatedData.skills_text);

      if (parsedSkill.isNone) {
        skillSection.style.display = "none";
      } else {
        skillSection.style.display = "block";
        skillLabel.innerText = parsedSkill.labelText;
        skillLabel.style.background = parsedSkill.labelBg;
        skillsOutput.innerText = parsedSkill.skillText;
      }

      await saveToHistory(translatedData, imageBase64);

      isProcessing = false;
      if (btn) {
        btn.innerText = "Translate Text / Retry Image";
        btn.style.opacity = "1";
        btn.style.cursor = "pointer";
      }
    } else {
      nameOutput.innerText = "Translation Failed";
      statsOutput.innerText = "-";
      artsOutput.innerText = "-";
      skillsOutput.innerText =
        "API rate limit or connection issue. Cooldown...";
      if (btn) startCooldown(btn, 10); // Reduced to 10 seconds!
    }
  } catch (err) {
    // FAILSAFE UN-STICK: Guarantees the app never stays frozen on an error
    isProcessing = false;
    nameOutput.innerText = "Error Processing Request";
    skillsOutput.innerText = "An unexpected error occurred.";
    if (btn) {
      btn.innerText = "Translate Text / Retry Image";
      btn.style.opacity = "1";
      btn.style.cursor = "pointer";
    }
  }
}

// ========================================================
// 5. EVENT LISTENERS
// ========================================================
const handleFileInput = async (event) => {
  if (isProcessing) {
    alert("Please wait for the current process or cooldown to finish.");
    return;
  }
  const file = event.target.files[0];
  if (!file) return;
  const previewImg = document.getElementById("image-preview");
  const previewContainer = document.getElementById("image-preview-container");
  if (previewImg && previewContainer) {
    const newObjectUrl = URL.createObjectURL(file);
    if (previewImg.dataset.objectUrl) URL.revokeObjectURL(previewImg.dataset.objectUrl);
    previewImg.dataset.objectUrl = newObjectUrl;
    previewImg.src = newObjectUrl;
    previewContainer.style.display = "block";
  }

  currentBase64 = await fileToBase64(file);
  handleTranslation(null, currentBase64);
};

const uploadInput = document.getElementById("card-upload-input");
if (uploadInput) uploadInput.addEventListener("change", handleFileInput);

const scanInput = document.getElementById("card-scan-input");
if (scanInput) scanInput.addEventListener("change", handleFileInput);

window.addEventListener("paste", async (event) => {
  if (isProcessing) return;
  const items = (event.clipboardData || event.originalEvent.clipboardData)
    .items;
  for (let item of items) {
    if (item.type.indexOf("image") !== -1) {
      const file = item.getAsFile();
      const previewImg = document.getElementById("image-preview");
      const previewContainer = document.getElementById(
        "image-preview-container",
      );
      if (previewImg && previewContainer) {
        const newObjectUrl = URL.createObjectURL(file);
    if (previewImg.dataset.objectUrl) URL.revokeObjectURL(previewImg.dataset.objectUrl);
    previewImg.dataset.objectUrl = newObjectUrl;
    previewImg.src = newObjectUrl;
        previewContainer.style.display = "block";
      }
      currentBase64 = await fileToBase64(file);
      handleTranslation(null, currentBase64);
      event.preventDefault();
      break;
    }
  }
});

const translateBtn = document.getElementById("translate-hololive-btn");
if (translateBtn) {
  translateBtn.addEventListener("click", () => {
    if (isProcessing) return;
    const rawJapaneseText = document.getElementById(
      "card-input-textarea",
    ).value;
    const previewContainer = document.getElementById("image-preview-container");
    if (
      previewContainer &&
      previewContainer.style.display === "block" &&
      currentBase64
    ) {
      handleTranslation(null, currentBase64);
      return;
    }
    if (!rawJapaneseText.trim()) {
      alert("Please paste Japanese card text or scan an image first!");
      return;
    }
    handleTranslation(rawJapaneseText, null);
  });
}

const clearBtn = document.getElementById("clear-history-btn");
if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    if (
      confirm(
        "Are you sure you want to delete your entire scan history? This cannot be undone.",
      )
    ) {
      localStorage.removeItem("ocgScannerHistory");
      renderHistory();
    }
  });
}
// main.js


document.addEventListener("DOMContentLoaded", () => {
  const currentTheme = localStorage.getItem('theme');
  if (currentTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  syncThemeIcons();
});

// Keep every theme switch (navbar + mobile drawer) showing the right icon
function syncThemeIcons() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.querySelectorAll('.toggle-thumb i').forEach((icon) => {
    icon.classList.toggle('ti-sun', !isDark);
    icon.classList.toggle('ti-moon-stars', isDark);
  });
  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
  });
}

document.addEventListener("click", (event) => {
  // .closest() ensures it works even if you click an icon inside the button
  const themeToggle = event.target.closest('.theme-toggle-btn');
  
  if (themeToggle) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    }
    syncThemeIcons();
  }
});
function initNavbar(html) {
  const placeholder = document.getElementById("navbar-placeholder");
  if (!placeholder) return;
  placeholder.innerHTML = html;

  // Remove ALL hardcoded 'active' classes so nothing is stuck
  placeholder.querySelectorAll(".active").forEach((el) => {
    el.classList.remove("active");
  });

  // Highlight the current tab or parent dropdown
  const currentUrl = window.location.href.split("?")[0].split("#")[0];
  placeholder.querySelectorAll("a").forEach((link) => {
    const linkUrl = link.href.split("?")[0].split("#")[0];
    if (linkUrl === currentUrl) {
      if (link.classList.contains("tab")) {
        link.classList.add("active");
      } else if (link.classList.contains("dropdown-item")) {
        const dropdown = link.closest(".dropdown");
        const parentTab = dropdown?.querySelector(".tab");
        if (parentTab) parentTab.classList.add("active");
      }
    }
  });

  // Keep the injected theme switches in sync with the active theme
  syncThemeIcons();
  initMobileNav();
}

// 1. Render immediately from sessionStorage if available (eliminates the blink)
const APP_VERSION = typeof CURRENT_VERSION !== "undefined" ? CURRENT_VERSION : "dev";
const NAVBAR_CACHE_KEY = `holodeck_navbar_html_${APP_VERSION}`;
const cachedNavbar = sessionStorage.getItem(NAVBAR_CACHE_KEY);
if (cachedNavbar) {
  initNavbar(cachedNavbar);
}

// 2. Fetch fresh copy in background and update cache.
// Reuse the request that index.html already started in <head> (if any) so the
// navbar markup does not wait for this script to download and execute.
const navbarRequest = window.__navbarPrefetch || fetch(`navbar.html?v=${encodeURIComponent(APP_VERSION)}`);
navbarRequest
  .then((response) => response.text())
  .then((data) => {
    sessionStorage.setItem(NAVBAR_CACHE_KEY, data);
    if (data !== cachedNavbar) {
      initNavbar(data);
    }
  })
  .catch((error) => console.error("Error loading navbar:", error));

// Mobile drawer functions (global for onclick handlers)
function openMobileDrawer() {
  const overlay = document.getElementById("mobile-drawer-overlay");
  const drawer = document.getElementById("mobile-drawer");
  const toggle = document.getElementById("mobile-drawer-toggle");
  if (overlay && drawer && toggle) {
    overlay.classList.add("open");
    drawer.classList.add("open");
    toggle.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }
}

function closeMobileDrawer() {
  const overlay = document.getElementById("mobile-drawer-overlay");
  const drawer = document.getElementById("mobile-drawer");
  const toggle = document.getElementById("mobile-drawer-toggle");
  if (overlay && drawer && toggle) {
    overlay.classList.remove("open");
    drawer.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }
}

function handleDrawerKeydown(e) {
  if (e.key === 'Escape') closeMobileDrawer();
}

// Dedicated mobile nav setup - isolated so it never clashes with other nav/init logic.
function initMobileNav() {
  const drawer = document.getElementById('mobile-drawer');
  const overlay = document.getElementById('mobile-drawer-overlay');
  const toggle = document.getElementById('mobile-drawer-toggle');
  if (!drawer) return;

  // Ensure all nav items are visible (guards against stale/broken CSS states).
  drawer.querySelectorAll('.mobile-drawer-nav > *').forEach((el) => {
    el.style.removeProperty('display');
    el.style.removeProperty('visibility');
    el.style.removeProperty('opacity');
  });

  // Burger/overlay already have inline onclick handlers in navbar.html;
  // avoid double-binding them to prevent toggle conflicts.

  // Bind drawer dropdowns once per element.
  drawer.querySelectorAll('.mobile-drawer-nav .dropdown').forEach((dd) => {
    if (dd.dataset.mobileNavBound) return;
    dd.dataset.mobileNavBound = '1';
    dd.addEventListener('click', (e) => {
      if (e.target.closest('.dropdown-item')) return;
      e.preventDefault();
      dd.classList.toggle('open');
    });
  });

  // Close on escape once globally.
  if (!window.__mobileNavEscapeBound) {
    window.__mobileNavEscapeBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') window.closeMobileDrawer();
    });
  }
}

function handleDrawerDropdown(e) {
  if (e.target.closest('.dropdown-item')) return;
  this.classList.toggle('open');
}

window.openMobileDrawer = openMobileDrawer;
window.closeMobileDrawer = closeMobileDrawer;
document.addEventListener('DOMContentLoaded', initMobileNav);

// GoatCounter: only load on real http(s) sites (and never on localhost), so
// local previews don't ping analytics or log a failed script request.
const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
if (
  (location.protocol === "http:" || location.protocol === "https:") &&
  !isLocalHost
) {
  const analyticsScript = document.createElement("script");
  analyticsScript.async = true;
  analyticsScript.src = "https://gc.zgo.at/count.js";
  analyticsScript.dataset.goatcounter =
    "https://swifterstar02.goatcounter.com/count";
  document.head.appendChild(analyticsScript);
}
