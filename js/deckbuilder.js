/**
 * deckbuilder - Page-specific logic (extracted from original inline script)
 * Maintains full original functionality
 */



// ===== BLOCK 1 =====

import {
  loadCardDatabase,
  getTypeClass,
  getIconClass,
  fallbackImage,
} from "./csv-loader.js";

      window.masterCardPool = [];
      let currentFilteredPool = [];
      let renderedCount = 0;
      const CHUNK_SIZE = 40;

      let currentSort = "id-asc";

      // Toast notification system
      let toastTimeout;
      window.showToast = function(message) {
        const toast = document.getElementById("toast");
        if (!toast) return;
        toast.textContent = message;
        toast.classList.remove("hidden");
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
          toast.classList.add("hidden");
        }, 2600);
      }

      /* ── DECK COMPLETE CELEBRATION (canvas-confetti + logo shape) ── */
      // Holodeck logo silhouette: rounded card rotated 12° with the play
      // triangle cut out (opposite winding for a hole under nonzero fill).
      const LOGO_CONFETTI_PATH =
        "M23.30 5.61 L50.68 11.44 A4 4 12 0 1 53.76 16.18 L45.45 55.31 A4 4 12 0 1 40.70 58.39 L13.32 52.56 A4 4 12 0 1 10.24 47.82 L18.55 8.69 A4 4 12 0 1 23.30 5.61 Z " +
        "M28.21 20.97 L24.05 40.53 L41.78 34.08 Z";
      let logoConfettiShape;

      function getLogoConfettiShape() {
        if (logoConfettiShape !== undefined) return logoConfettiShape;
        if (
          typeof window.confetti !== "function" ||
          typeof window.confetti.shapeFromPath !== "function"
        ) {
          logoConfettiShape = null;
          return null;
        }
        try {
          logoConfettiShape = window.confetti.shapeFromPath(
            LOGO_CONFETTI_PATH,
          );
        } catch (error) {
          console.warn("Logo confetti shape unavailable:", error);
          logoConfettiShape = null;
        }
        return logoConfettiShape;
      }

      function fireDeckCompleteConfetti() {
        const fire = window.confetti;
        if (typeof fire !== "function") return;

        const logo = getLogoConfettiShape();
        // Weighted toward the Holodeck logo, with subtle circle/star accents.
        const shapes = logo
          ? [logo, logo, logo, logo, "circle", "star"]
          : ["square", "circle", "star"];
        const colors = [
          "#00d4ff",
          "#41c3e3",
          "#00a8cc",
          "#ffffff",
          "#fbbf24",
          "#fb7185",
        ];

        // Central explosion
        fire({
          particleCount: 130,
          spread: 360,
          startVelocity: 44,
          decay: 0.9,
          gravity: 0.85,
          ticks: 190,
          origin: { x: 0.5, y: 0.5 },
          shapes,
          colors,
          scalar: 2.4,
          zIndex: 100,
          disableForReducedMotion: true,
        });

        // Side cannons for a fuller celebration
        setTimeout(() => {
          fire({
            particleCount: 50,
            angle: 60,
            spread: 60,
            startVelocity: 55,
            origin: { x: 0, y: 0.65 },
            shapes,
            colors,
            scalar: 2.0,
            ticks: 190,
            zIndex: 100,
            disableForReducedMotion: true,
          });
          fire({
            particleCount: 50,
            angle: 120,
            spread: 60,
            startVelocity: 55,
            origin: { x: 1, y: 0.65 },
            shapes,
            colors,
            scalar: 2.0,
            ticks: 190,
            zIndex: 100,
            disableForReducedMotion: true,
          });
        }, 180);

        // Second gentle center burst
        setTimeout(() => {
          fire({
            particleCount: 60,
            spread: 360,
            startVelocity: 26,
            gravity: 0.75,
            decay: 0.91,
            ticks: 230,
            origin: { x: 0.5, y: 0.5 },
            shapes,
            colors,
            scalar: 1.8,
            zIndex: 100,
            disableForReducedMotion: true,
          });
        }, 420);
      }

      window.openDeckCompleteModal = function () {
        const modal = document.getElementById("deck-complete-modal");
        if (!modal) return;
        const subtitle = document.getElementById("deck-complete-subtitle");
        const deckName = document
          .getElementById("deck-name")
          ?.value.trim();
        if (subtitle) {
          subtitle.textContent = deckName
            ? `${deckName} — Oshi + 50 Main + 20 Cheer. Ready to duel!`
            : "Oshi + 50 Main + 20 Cheer — your deck is ready to duel.";
        }
        modal.classList.remove("hidden");
        modal.classList.add("flex");
        fireDeckCompleteConfetti();
      };

      window.closeDeckCompleteModal = function () {
        const modal = document.getElementById("deck-complete-modal");
        if (!modal) return;
        modal.classList.add("hidden");
        modal.classList.remove("flex");
        if (
          typeof window.confetti === "function" &&
          typeof window.confetti.reset === "function"
        ) {
          window.confetti.reset();
        }
      };

      const synergyDictionary = {
        holox: ["la+", "lui", "koyori", "chloe", "iroha", "holox"],
        myth: ["calliope", "kiara", "ina'nis", "gura", "amelia", "myth"],
        promise: ["fauna", "kronii", "mumei", "baelz", "irys", "promise"],
        advent: [
          "shiori",
          "bijou",
          "nerissa",
          "fuwawa",
          "mococo",
          "fuwamoco",
          "advent",
        ],
        justice: ["elizabeth", "gigi", "cecilia", "raora", "justice"],
        gamers: ["fubuki", "mio", "okayu", "korone", "gamers"],
        fantasy: ["pekora", "flare", "noel", "marine", "fantasy"],
        "gen 0": ["sora", "robocosan", "azki", "miko", "suisei"],
        "gen 1": ["mel", "fubuki", "matsuri", "aki", "haato"],
        "gen 2": ["aqua", "shion", "ayame", "choco", "subaru"],
        nepolabo: ["lamy", "nene", "botan", "polka", "nepolabo"],
        regloss: ["ao", "kanade", "ririka", "raden", "hajime"],
        "flow glow": ["riona", "niko", "mizumiya", "chihaya", "vivi"],
        "holo id": [
          "moona",
          "risu",
          "iofi",
          "reine",
          "ollie",
          "anya",
          "kobo",
          "kaela",
          "zeta",
          "holo id",
          "#id",
        ],
        koyori: [
          "koyori",
          "green test tube",
          "kokoro",
          "koyori's assistant",
          "joshu-kun",
        ],
        sora: ["tokino sora", "sora", "ankimo", "sora-tomo", "nun-nun"],
        azki: ["azki", "pioneers"],
        fubuki: ["shirakami fubuki", "fubuki", "sukon-bu", "mitama"],
        mio: [
          "ookami mio",
          "mio",
          "mio-fam",
          "pigeotaurus",
          "taurus",
          "fortune telling",
          "tarot",
        ],
        watame: ["tsunomaki watame", "watame", "watamates", "watame's hammer"],
        nene: [
          "momosuzu nene",
          "nene",
          "nekko",
          "giraffe stag beetle",
          "beetle",
        ],
        zeta: ["vestia zeta", "zeta", "zecretary", "bazo"],
        kronii: ["ouro kronii", "kronii", "kronies", "boros"],
        shiori: ["shiori novella", "shiori", "novellite", "bookmark"],
        kiara: ["takanashi kiara", "kiara", "kfp"],
        pekora: ["usada pekora", "pekora", "nousagi", "don-chan", "carrot"],
      };

      function getSynergyTerms(query) {
        const lowerQuery = query.toLowerCase().trim();
        for (const member in synergyDictionary) {
          if (member.includes(lowerQuery) || lowerQuery.includes(member)) {
            return synergyDictionary[member];
          }
        }
        return [lowerQuery];
      }

      async function initializeDatabase() {
        try {
          window.masterCardPool = await loadCardDatabase();
          sortPool();
          document.getElementById("search-db-input").value = "";

          // Load any saved deck first so the initial view focuses the right stage
          loadSavedDeck();
          const startStage = getDeckStage();
          activeTypeFilter =
            startStage === 1 ? "Oshi" : startStage === 3 ? "Cheer" : "all";

          renderTypeFilterPills();
          renderCardPool("");
          renderDecklist();

          showToast(
            startStage === 1
              ? "Stage 1: Pick your Oshi to begin."
              : "Deck builder loaded successfully",
          );
        } catch (error) {
          console.error("Initialize failed:", error);
          showToast("Error loading deck builder");
        }
      }

      function focusStageFilter(stage) {
        const filter = stage === 1 ? "Oshi" : stage === 3 ? "Cheer" : "all";
        const searchInput = document.getElementById("search-db-input");
        if (searchInput) searchInput.value = "";
        window.setTypeFilter(filter);
      }

      function sortPool() {
        window.masterCardPool.sort((a, b) => {
          if (currentSort === "name-asc")
            return a.card_name.localeCompare(b.card_name);
          if (currentSort === "name-desc")
            return b.card_name.localeCompare(a.card_name);
          if (currentSort === "id-asc")
            return a.card_id.localeCompare(b.card_id);
          if (currentSort === "id-desc")
            return b.card_id.localeCompare(a.card_id);
          return 0;
        });
      }

      /* ΓöÇΓöÇ TYPE FILTER PILL SYSTEM ΓöÇΓöÇ */
      let activeTypeFilter = "Oshi";

      function matchesTypeFilter(card) {
        if (activeTypeFilter === "all") return true;
        if (["Debut", "1st", "2nd"].includes(activeTypeFilter)) {
          return (card.bloom_level || "").toLowerCase() === activeTypeFilter.toLowerCase();
        }
        return card.card_type === activeTypeFilter;
      }

      function renderTypeFilterPills() {
        const container = document.getElementById("type-filters");
        if (!container) return;
        const types = [
          { label: "All", value: "all" },
          { label: "Oshi", value: "Oshi" },
          { label: "Debut", value: "Debut" },
          { label: "1st", value: "1st" },
          { label: "2nd", value: "2nd" },
          { label: "Support", value: "Support" },
          { label: "Cheer", value: "Cheer" },
        ];
        container.innerHTML = types
          .map(
            (t) =>
              `<button type="button" class="type-pill${t.value === activeTypeFilter ? " active" : ""}" data-type="${t.value}" onclick="window.setTypeFilter('${t.value}')">${t.label}</button>`
          )
          .join("");
      }

      window.setTypeFilter = function (type) {
        activeTypeFilter = type;
        document
          .querySelectorAll("#type-filters .type-pill")
          .forEach((p) => p.classList.toggle("active", p.dataset.type === type));
        const searchInput = document.getElementById("search-db-input");
        renderCardPool(searchInput ? searchInput.value : "");
      };

      document.getElementById("sort-select").addEventListener("change", (e) => {
        currentSort = e.target.value;
        sortPool();
        renderCardPool(document.getElementById("search-db-input").value);
      });

      /* ΓöÇΓöÇ FILTER CHIP SYSTEM ΓöÇΓöÇ */
      window.setChipFilter = function (tag, btn) {
        document
          .querySelectorAll(".filter-chips .chip")
          .forEach((c) => c.classList.remove("active"));
        if (btn) btn.classList.add("active");

        const searchInput = document.getElementById("search-db-input");
        if (searchInput) searchInput.value = tag;

        renderCardPool(tag);
      };

      window.setView = function (mode) {
        const dbGrid = document.getElementById("scanned-pool");
        const gridBtn = document.getElementById("btn-grid-view");
        const listBtn = document.getElementById("btn-list-view");
        if (!dbGrid || !gridBtn || !listBtn) return;

        const active = [
          "bg-cyanBrand",
          "dark:bg-cyanGlow",
          "text-white",
          "dark:text-navyBase",
        ];
        const inactive = ["text-slate-500", "hover:text-cyanBrand"];

        if (mode === "list") {
          dbGrid.classList.add("list-view");
          listBtn.classList.add(...active);
          listBtn.classList.remove(...inactive);
          gridBtn.classList.remove(...active);
          gridBtn.classList.add(...inactive);
        } else {
          dbGrid.classList.remove("list-view");
          gridBtn.classList.add(...active);
          gridBtn.classList.remove(...inactive);
          listBtn.classList.remove(...active);
          listBtn.classList.add(...inactive);
        }
      };

      window.toggleAccordion = function (element) {
        const cardItem = element.closest(".card-item");
        const allExpanded = document.querySelectorAll(".card-item.expanded");
        allExpanded.forEach((acc) => {
          if (acc !== cardItem) {
            acc.classList.remove("expanded");
            acc.querySelector(".list-content").style.maxHeight = null;
          }
        });

        cardItem.classList.toggle("expanded");
        const content = cardItem.querySelector(".list-content");

        if (cardItem.classList.contains("expanded")) {
          content.style.maxHeight = content.scrollHeight + 50 + "px";
          setTimeout(() => {
            cardItem.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 250);
        } else {
          content.style.maxHeight = null;
        }
      };

      function getDeck() {
        return localStorage.getItem("ocgCustomDeck")
          ? JSON.parse(localStorage.getItem("ocgCustomDeck"))
          : [];
      }

      function saveDeck(deckArray) {
        localStorage.setItem("ocgCustomDeck", JSON.stringify(deckArray));
        renderDeck();
        updateBookmarkButtons();
      }

      // NOTE: addCardToDeck is defined in the second script block below
      // (the improved version that handles both ID strings and card objects)

      function isCardInDeck(cardId) {
        const deck = window.currentDeck;
        if (!deck) return false;
        if (deck.oshi && deck.oshi.card_id === cardId) return true;
        return !!(deck.main[cardId] || deck.cheer[cardId]);
      }

      function updateBookmarkButtons() {
        document.querySelectorAll(".bookmark-btn").forEach((btn) => {
          const cardId = btn.getAttribute("data-card-id");
          if (!cardId) return;
          if (isCardInDeck(cardId)) {
            btn.className = "bookmark-btn saved";
            btn.innerHTML = "<i class='ti ti-star-filled'></i>";
            btn.onclick = (e) => {
              e.stopPropagation();
              window.removeCardFromDeckByCardId(cardId);
            };
          } else {
            btn.className = "bookmark-btn unsaved";
            btn.innerHTML = "<i class='ti ti-star'></i>";
            btn.onclick = (e) => {
              e.stopPropagation();
              window.handleAddClick(cardId);
            };
          }
        });
      }

      function formatSkillText(card) {
        let rawText = card.skills_text || "None";

        // ≡ƒæë THE FIX: Sanitize the angle brackets FIRST so names like <Fuwawa...> don't disappear
        let safeText = rawText
          .toString()
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

        // Now safely apply your line breaks
        let text = safeText.replace(/\\n/g, "<br>").replace(/\n/g, "<br>");

        let tags = "";
        let mainText = text;

        if (mainText.includes("|")) {
          let parts = mainText.split("|");
          tags = parts[0].trim();
          mainText = parts.slice(1).join("|").trim();
        }

        let hashMatch = mainText.match(/#[a-zA-Z0-9_]+/g);
        if (hashMatch) {
          let extractedTags = hashMatch.join(" ");
          if (tags) {
            tags = [
              ...new Set(tags.split(/\s+/).concat(extractedTags.split(/\s+/))),
            ].join(" ");
          } else {
            tags = extractedTags;
          }
          mainText = mainText
            .replace(/(<br>\s*)+$/g, "")
            .replace(/^(<br>\s*)+/g, "")
            .trim();
        }

        let skillText = mainText;
        let artsText = "-";
        let isHolomem = card.card_type === "Holomem";

        if (isHolomem) {
          let artsIndex = mainText.search(/(?:^|<br>)\s*Arts(?:\s|:)/);
          if (artsIndex !== -1) {
            skillText = mainText.substring(0, artsIndex).trim();
            artsText = mainText
              .substring(artsIndex)
              .replace(/^(?:<br>)?\s*Arts:?\s*/, "")
              .trim();
          } else if (mainText.includes("Arts:") || mainText.includes("Arts ")) {
            let splitIndex = mainText.indexOf("Arts:");
            if (splitIndex === -1) splitIndex = mainText.indexOf("Arts ");
            if (splitIndex !== -1 && splitIndex !== 0) {
              skillText = mainText.substring(0, splitIndex).trim();
              artsText = mainText.substring(splitIndex + 5).trim();
            } else if (splitIndex === 0) {
              skillText = "None";
              artsText = mainText.substring(5).trim();
            }
          }
        }

        if (skillText === "" || skillText === "-" || skillText === "<br>")
          skillText = "No skills listed.";
        if (skillText.endsWith("<br>"))
          skillText = skillText.substring(0, skillText.length - 4).trim();
        if (skillText.startsWith("<br>"))
          skillText = skillText.substring(4).trim();

        let isLimited = false;
        if (/\blimited\b/i.test(skillText) || /#?limited/i.test(tags)) {
          isLimited = true;
          tags = tags
            .replace(/#?limited/i, "")
            .replace(/\s+/g, " ")
            .trim();
          skillText = skillText.replace(/^Limited[:\.\-]?\s*(?:<br>\s*)*/i, "");
          skillText = skillText.replace(
            /<br>\s*Limited[:\.\-]?\s*(?:<br>\s*)*/i,
            "<br>",
          );
          if (skillText === "" || skillText === "<br>")
            skillText = "No skills listed.";
        }

        let label1 = "Card Effect";
        let label1Color = "var(--holo-blue)";
        let label1TextColor = "#fff";
        let label2 = "Arts Skill";
        let label2Color = "var(--holo-romance)";
        let label2TextColor = "#fff";

        if (isHolomem) {
          if (
            skillText.includes("Bloom Effect") ||
            skillText.includes("Bloom effect")
          ) {
            label1 = "Bloom Effect";
            skillText = skillText.replace(/Bloom [Ee]ffect:?\s*/, "");
            label1Color = "var(--holo-blue)";
          } else if (
            skillText.includes("Collab Effect") ||
            skillText.includes("Collab effect")
          ) {
            label1 = "Collab Effect";
            skillText = skillText.replace(/Collab [Ee]ffect:?\s*/, "");
            label1Color = "var(--danger)";
          } else if (skillText.includes("Gift")) {
            label1 = "Gift";
            skillText = skillText.replace(/Gift:?\s*/, "");
            label1Color = "var(--holo-teal)";
            label1TextColor = "#FFF";
          } else if (
            skillText !== "None" &&
            skillText !== "No skills listed."
          ) {
            label1 = "Auto Effect";
            skillText = skillText.replace(/Auto [Ee]ffect:?\s*/, "");
            label1Color = "var(--holo-orange)";
            label1TextColor = "#000";
          }
        }

        let formattedTagsHtml = "";
        if (tags && tags.trim() !== "") {
          formattedTagsHtml = `<div style="background: #FFFFFF; border: 1px solid #d1dce8; border-radius: 8px; padding: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.02); margin-bottom: 0.75rem;"><div style="font-size: 0.85rem; text-transform: uppercase; font-weight: 800; margin-bottom: 0.5rem; color: #000; background: var(--holo-orange); display: inline-block; padding: 0.2rem 0.6rem; border-radius: 4px;">Tag</div><div style="font-weight: 800; color: var(--holo-blue); line-height: 1.5; font-size: 1.05rem;">${tags}</div></div>`;
        }

        let limitedBadgeHtml = isLimited
          ? `<div style="font-size: 0.85rem; text-transform: uppercase; font-weight: 800; margin-bottom: 0.5rem; color: #fff; background: var(--danger); display: inline-block; padding: 0.2rem 0.6rem; border-radius: 4px; margin-left: 0.5rem;">Limited</div>`
          : "";

        let formattedSkillHtml = "";
        if (
          skillText !== "None" &&
          skillText !== "No skills listed." &&
          skillText.trim() !== ""
        ) {
          formattedSkillHtml = `<div style="background: #FFFFFF; border: 1px solid #d1dce8; border-radius: 8px; padding: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.02); margin-bottom: 0.75rem;"><div style="font-size: 0.85rem; text-transform: uppercase; font-weight: 800; margin-bottom: 0.5rem; color: ${label1TextColor}; background: ${label1Color}; display: inline-block; padding: 0.2rem 0.6rem; border-radius: 4px;">${label1}</div>${limitedBadgeHtml}<div style="font-weight: 600; color: #171e30; line-height: 1.5; font-size: 1.05rem;">${skillText}</div></div>`;
        }

        let formattedArtsHtml =
          artsText !== "-" && artsText !== ""
            ? `<div style="background: #FFFFFF; border: 1px solid #d1dce8; border-radius: 8px; padding: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.02);"><div style="font-size: 0.85rem; text-transform: uppercase; font-weight: 800; margin-bottom: 0.5rem; color: ${label2TextColor}; background: ${label2Color}; display: inline-block; padding: 0.2rem 0.6rem; border-radius: 4px;">${label2}</div><div style="font-weight: 600; color: #171e30; line-height: 1.5; font-size: 1.05rem;">${artsText}</div></div>`
            : "";

        return {
          skillText,
          artsText,
          isLimited,
          formattedTagsHtml,
          formattedSkillHtml,
          formattedArtsHtml,
        };
      }

      function renderCardPool(searchQuery = "") {
        const poolContainer = document.getElementById("scanned-pool");
        const countDisplay = document.getElementById("resultCount");
        if (window.masterCardPool.length === 0) return;

        // ≡ƒæë NEW: Split the search query into individual words
        const queryWords = searchQuery.toLowerCase().trim().split(/\s+/);

        currentFilteredPool = window.masterCardPool.filter((card) => {
          if (!matchesTypeFilter(card)) return false;

          const nameSafe = card.card_name ? card.card_name.toLowerCase() : "";
          const idSafe = card.card_id ? card.card_id.toLowerCase() : "";
          const typeSafe = card.raw_type
            ? card.raw_type
            : card.card_type
              ? card.card_type.toLowerCase()
              : "";
          const skillSafe = card.skills_text
            ? card.skills_text.toLowerCase()
            : "";
          const bloomSafe = card.bloom_level
            ? card.bloom_level.toLowerCase()
            : "";

          const isAltArt = card.card_id.includes("_");
          const isSearchingPremium =
            searchQuery.includes("_") ||
            ["SR", "HR", "UR", "OUR", "SEC"].some((r) =>
              searchQuery.toUpperCase().includes(r),
            );
          if (isAltArt && !isSearchingPremium) return false;

          if (queryWords.length === 0 || queryWords[0] === "") return true;

          // ≡ƒæë NEW: The card must match EVERY word you typed
          return queryWords.every((word) => {
            const synergyTerms = getSynergyTerms(word); // Checks for synergy/nicknames

            // ≡ƒæë NEW: The card must match AT LEAST ONE of the synergy rules for this specific word
            return synergyTerms.some((term) => {
              const strictTypes = [
                "oshi",
                "holomem",
                "support",
                "cheer",
                "tool",
                "event",
                "mascot",
                "fan",
                "staff",
                "item",
                "limited",
                "debut",
                "1st",
                "2nd",
                "spot",
              ];
              if (strictTypes.includes(term))
                return typeSafe.includes(term) || bloomSafe.includes(term);
              if (term.startsWith("#"))
                return (
                  skillSafe.includes(term) ||
                  nameSafe.includes(term) ||
                  bloomSafe.includes(term.substring(1))
                );

              // ΓöÇΓöÇ STRICT CHARACTER ISOLATION ΓöÇΓöÇ
              const strictHolomemNames = [
                "sora",
                "roboco",
                "robocosan",
                "miko",
                "suisei",
                "azki",
                "aki",
                "haato",
                "haachama",
                "fubuki",
                "matsuri",
                "mel",
                "aqua",
                "shion",
                "ayame",
                "choco",
                "subaru",
                "mio",
                "okayu",
                "korone",
                "pekora",
                "flare",
                "noel",
                "marine",
                "kanata",
                "watame",
                "towa",
                "luna",
                "lamy",
                "nene",
                "botan",
                "polka",
                "la+",
                "lui",
                "koyori",
                "chloe",
                "iroha",
                "risu",
                "moona",
                "iofi",
                "ollie",
                "anya",
                "reine",
                "zeta",
                "kaela",
                "kobo",
                "calliope",
                "kiara",
                "ina'nis",
                "gura",
                "amelia",
                "irys",
                "fauna",
                "kronii",
                "mumei",
                "baelz",
                "shiori",
                "bijou",
                "nerissa",
                "fuwawa",
                "mococo",
                "fuwamoco",
                "elizabeth",
                "gigi",
                "cecilia",
                "raora",
                "riona",
                "niko",
                "su",
                "chihaya",
                "vivi",
                "ao",
                "kanade",
                "ririka",
                "raden",
                "hajime",
              ];

              if (strictHolomemNames.includes(term)) {
                const isDirectMatch =
                  nameSafe.includes(term) || skillSafe.includes(`#${term}`);
                const isSupportMatch =
                  (card.card_type === "Support" ||
                    card.card_type === "Cheer") &&
                  (nameSafe.includes(term) || skillSafe.includes(term));

                return isDirectMatch || isSupportMatch;
              }

              return (
                nameSafe.includes(term) ||
                idSafe.includes(term) ||
                typeSafe.includes(term) ||
                skillSafe.includes(term) ||
                bloomSafe.includes(term)
              );
            });
          });
        });

        poolContainer.innerHTML = "";
        renderedCount = 0;
        if (countDisplay) countDisplay.textContent = currentFilteredPool.length;

        if (currentFilteredPool.length === 0) {
          poolContainer.innerHTML = `<div class="empty-state">No cards found matching "${searchQuery}".</div>`;
          return;
        }

        loadNextChunk();
      }

      function loadNextChunk() {
        const poolContainer = document.getElementById("scanned-pool");

        const endIndex = Math.min(
          renderedCount + CHUNK_SIZE,
          currentFilteredPool.length,
        );
        let htmlBuilder = "";

        for (let i = renderedCount; i < endIndex; i++) {
          const card = currentFilteredPool[i];
          const isSaved = isCardInDeck(card.card_id);
          const type = card.card_type || "Type";
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";

          const typeClass = getTypeClass(card.card_type);
          const iconClass = getIconClass(card.card_type);
          const setPrefix = card.card_id.split("-")[0];
          const imagePath = card.thumbnail
            ? card.thumbnail
            : `images/${setPrefix}/${card.card_id}.webp`;

          const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
            formatSkillText(card);

          const isAltArt = card.card_id.match(/_(OUR|SEC|UR|HR|SR)$/i);
          const premiumClass = isAltArt ? "premium-alt-art" : "";

          let btnHtml = isSaved
            ? `<button class="bookmark-btn saved" data-card-id="${card.card_id}" onclick="event.stopPropagation(); window.removeCardFromDeckByCardId('${card.card_id}')"><i class="ti ti-star-filled"></i></button>`
            : `<button class="bookmark-btn unsaved" data-card-id="${card.card_id}" onclick='event.stopPropagation(); window.handleAddClick("${card.card_id}")'><i class="ti ti-star"></i></button>`;

          let hpHtml = card.hp ? `<div class="tl-hp">HP: ${card.hp}</div>` : "";

          htmlBuilder += `
              <div class="card-item ${premiumClass}" tabindex="0" data-id="${card.card_id}" data-name="${card.card_name}" onclick="addCardToDeck('${card.card_id}')">
                  
                  <div class="card-face ${typeClass} grid-element">
                      <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                      <i class="${iconClass}"></i>
                      <span class="face-label">${type.toUpperCase()}</span>
                  </div>
                  <div class="card-meta grid-element">
                      <span class="card-name-jp">${level}${card.card_name}</span>
                      <span class="card-id">${card.card_id}</span>
                      <div class="card-badges">
                          <span class="badge ${typeClass}">${type.toUpperCase()}</span>
                      </div>
                  </div>
                  <div class="translation-overlay grid-element">
                      <div class="tl-header">
                          <span class="tl-type badge ${typeClass}">${type.toUpperCase()}</span>
                          ${btnHtml}
                      </div>
                      <div class="tl-title">${level}${card.card_name}</div>
                      <div class="tl-scroll-area">
                          ${formattedTagsHtml}
                          ${formattedSkillHtml}
                          ${formattedArtsHtml}
                      </div>
                      ${hpHtml}
                  </div>

                  <div class="list-header list-element" onclick="event.stopPropagation(); toggleAccordion(this)">
                      <div class="list-thumb ${typeClass}">
                          <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                      </div>
                      <div class="list-info">
                          <div class="list-name">${level}${card.card_name}</div>
                          <div class="list-sub">${type.toUpperCase()} ${card.card_id}</div>
                      </div>
                      <div class="list-actions">
                          ${btnHtml}
                          <i class="ti ti-plus accordion-icon"></i>
                      </div>
                  </div>
                  <div class="list-content list-element">
                      <div class="list-content-inner">
                          <div class="list-full-img">
                              <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                          </div>
                          <div class="list-details">
                              ${formattedTagsHtml}
                              ${formattedSkillHtml}
                              ${formattedArtsHtml}
                              ${hpHtml}
                          </div>
                      </div>
                  </div>

              </div>
          `;
        }
        poolContainer.insertAdjacentHTML("beforeend", htmlBuilder);
        renderedCount = endIndex;

        const targetUnrevealed = poolContainer.querySelectorAll(
          ".card-item:not(.fade-in)",
        );
        targetUnrevealed.forEach((card, index) => {
          setTimeout(() => {
            card.classList.add("fade-in");
          }, index * 20);
        });
      }

      // Desktop Scroll (inside the grid if it scrolls)
      const scannedPoolEl = document.getElementById("scanned-pool");
      if (scannedPoolEl) {
        scannedPoolEl.addEventListener("scroll", function () {
          if (window.innerWidth > 768) {
            if (this.scrollTop + this.clientHeight >= this.scrollHeight - 600) {
              if (renderedCount < currentFilteredPool.length) loadNextChunk();
            }
          }
        });
      }

      // Page scroll (the new split-pane layout scrolls the whole document)
      window.addEventListener(
        "scroll",
        function () {
          if (renderedCount >= currentFilteredPool.length) return;
          const doc = document.documentElement;
          const nearBottom =
            window.innerHeight + window.scrollY >= doc.scrollHeight - 800;
          if (nearBottom) loadNextChunk();
        },
        { passive: true },
      );

      /* ΓöÇΓöÇ NATIVE APP BOTTOM SHEET SWIPE-TO-CLOSE LOGIC ΓöÇΓöÇ */
      const dragArea = document.getElementById("sheet-drag-area");
      const bottomSheet = document.getElementById("mobile-bottom-sheet");
      let startY = 0;
      let currentY = 0;
      let isDragging = false;

      // Only wire bottom-sheet touch handlers if elements exist (new split-pane UI doesn't use them)
      if (dragArea && bottomSheet) {
        dragArea.addEventListener(
          "touchstart",
          (e) => {
            startY = e.touches[0].clientY;
            currentY = startY;
            isDragging = true;
            bottomSheet.style.transition = "none";
          },
          { passive: true },
        );

        dragArea.addEventListener(
          "touchmove",
          (e) => {
            if (!isDragging) return;
            currentY = e.touches[0].clientY;
            let deltaY = currentY - startY;

            if (deltaY > 0) {
              bottomSheet.style.transform = `translateY(${deltaY}px)`;
            }
          },
          { passive: true },
        );

        dragArea.addEventListener("touchend", () => {
          if (!isDragging) return;
          isDragging = false;
          let deltaY = currentY - startY;

          bottomSheet.style.transition =
            "transform 0.3s ease, bottom 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)";

          if (deltaY > 60) {
            closeBottomSheet();
          } else {
            bottomSheet.style.transform = "translateY(0)";
          }
        });
      }

      function tapToggle(el) {
        if (window.innerWidth > 768) return;

        const cardId = el.getAttribute("data-id");
        if (cardId) openBottomSheet(cardId);
      }

      function openBottomSheet(cardId) {
        const card = window.masterCardPool.find((c) => c.card_id === cardId);
        if (!card) return;
        const sheetContent = document.getElementById("sheet-content");
        const sheetEl = document.getElementById("mobile-bottom-sheet");
        const overlayEl = document.getElementById("sheet-overlay");
        if (!sheetContent || !sheetEl || !overlayEl) return;

        const isSaved = getDeck().some((c) => c.card_id === cardId);
        const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
          formatSkillText(card);
        const typeClass = getTypeClass(card.card_type);
        const type = card.card_type || "Type";
        const level = card.bloom_level ? `[${card.bloom_level}] ` : "";

        let btnHtml = `<button class="bookmark-btn saved" data-card-id="${card.card_id}" onclick="event.stopPropagation(); window.removeCardFromDeckByCardId('${card.card_id}')"><i class="ti ti-star-filled"></i></button>`;

        let hpHtml = card.hp
          ? `<div class="tl-hp" style="font-size: 22px; color: #FFD700; font-weight: 800; text-align: center; padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--border-dim);">HP: ${card.hp}</div>`
          : "";

        const setPrefix = card.card_id.split("-")[0];
        const imagePath = card.thumbnail
          ? card.thumbnail
          : `images/${setPrefix}/${card.card_id}.webp`;

        sheetContent.innerHTML = `
          <div style="display: flex; gap: 16px; margin-bottom: 20px;">
              <img src="${imagePath}" style="width: 110px; border-radius: 8px; border: 1px solid var(--border-dim); object-fit: cover;" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')"/>
              <div style="flex: 1;">
                  <div class="tl-header" style="margin-bottom: 8px; justify-content: flex-start; gap: 12px;">
                      <span class="tl-type badge ${typeClass}">${type.toUpperCase()}</span>
                  </div>
                  <div class="tl-title" style="font-size: 18px; color: var(--text-bright); font-weight: 800; line-height: 1.2;">${level}${card.card_name}</div>
                  <div style="font-size: 13px; color: var(--text-mid); margin-top: 6px; font-weight: 600;">${card.card_id}</div>
              </div>
          </div>
          ${formattedTagsHtml}
          ${formattedSkillHtml}
          ${formattedArtsHtml}
          ${hpHtml}
      `;

        sheetEl.classList.add("open");
        overlayEl.classList.add("open");
      }

      function closeBottomSheet() {
        const sheetEl = document.getElementById("mobile-bottom-sheet");
        const overlayEl = document.getElementById("sheet-overlay");
        if (!sheetEl || !overlayEl) return;
        sheetEl.classList.remove("open");
        overlayEl.classList.remove("open");
        setTimeout(() => {
          sheetEl.style.transform = "translateY(0)";
        }, 350);
      }

      window.toggleBookmarkFromSheet = function (cardId) {
        const savedCardIds = new Set(getDeck().map((c) => c.card_id));
        if (savedCardIds.has(cardId)) {
          removeCardFromDeckByCardId(cardId);
        } else {
          handleAddClick(cardId);
        }
        openBottomSheet(cardId);
      };

      /* ΓöÇΓöÇ ABOUT MODAL LOGIC ΓöÇΓöÇ */
      window.openAboutModal = function () { window.showOverlayModal("about-overlay"); };
      window.closeAboutModal = function () { window.closeOverlayModal("about-overlay"); };

      // BOOKMARKS GRID RENDERING
      function renderDeck() {
        const deckContainer = document.getElementById("current-deck");
        const countDisplay = document.getElementById("deck-count");
        if (!deckContainer) return;
        const deck = getDeck();
        if (countDisplay) countDisplay.innerText = deck.length;

        if (deck.length === 0) {
          deckContainer.innerHTML = `<div class="empty-state">You haven't bookmarked any cards yet. Search below and tap the star icon!</div>`;
          return;
        }

        let htmlBuilder = "";
        deck.forEach((card) => {
          const type = card.card_type || "Type";
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";

          const typeClass = getTypeClass(card.card_type);
          const iconClass = getIconClass(card.card_type);
          const setPrefix = card.card_id.split("-")[0];
          const imagePath = card.thumbnail
            ? card.thumbnail
            : `images/${setPrefix}/${card.card_id}.webp`;

          const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
            formatSkillText(card);

          const isAltArt = card.card_id.match(/_(OUR|SEC|UR|HR|SR)$/i);
          const premiumClass = isAltArt ? "premium-alt-art" : "";

          let btnHtml = isSaved
            ? `<button class="bookmark-btn saved" data-card-id="${card.card_id}" onclick="event.stopPropagation(); window.removeCardFromDeckByCardId('${card.card_id}')"><i class="ti ti-star-filled"></i></button>`
            : `<button class="bookmark-btn unsaved" data-card-id="${card.card_id}" onclick='event.stopPropagation(); window.handleAddClick("${card.card_id}")'><i class="ti ti-star"></i></button>`;

          let hpHtml = card.hp ? `<div class="tl-hp">HP: ${card.hp}</div>` : "";

          htmlBuilder += `
              <div class="card-item ${premiumClass}" tabindex="0" data-id="${card.card_id}" data-name="${card.card_name}" onclick="addCardToDeck('${card.card_id}')">
                  
                  <div class="card-face ${typeClass} grid-element">
                      <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                      <i class="${iconClass}"></i>
                      <span class="face-label">${type.toUpperCase()}</span>
                  </div>
                  <div class="card-meta grid-element">
                      <span class="card-name-jp">${level}${card.card_name}</span>
                      <span class="card-id">${card.card_id}</span>
                      <div class="card-badges">
                          <span class="badge ${typeClass}">${type.toUpperCase()}</span>
                      </div>
                  </div>
                  <div class="translation-overlay grid-element">
                      <div class="tl-header">
                          <span class="tl-type badge ${typeClass}">${type.toUpperCase()}</span>
                      </div>
                      <div class="tl-title">${level}${card.card_name}</div>
                      <div class="tl-scroll-area">
                          ${formattedTagsHtml}
                          ${formattedSkillHtml}
                          ${formattedArtsHtml}
                      </div>
                      ${hpHtml}
                  </div>

                  <div class="list-header list-element" onclick="event.stopPropagation(); toggleAccordion(this)">
                      <div class="list-thumb ${typeClass}">
                          <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                      </div>
                      <div class="list-info">
                          <div class="list-name">${level}${card.card_name}</div>
                          <div class="list-sub">${type.toUpperCase()} ${card.card_id}</div>
                      </div>
                      <div class="list-actions">
                          <i class="ti ti-plus accordion-icon"></i>
                      </div>
                  </div>
                  <div class="list-content list-element">
                      <div class="list-content-inner">
                          <div class="list-full-img">
                              <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                          </div>
                          <div class="list-details">
                              ${formattedTagsHtml}
                              ${formattedSkillHtml}
                              ${formattedArtsHtml}
                              ${hpHtml}
                          </div>
                      </div>
                  </div>

              </div>
          `;
        });
        deckContainer.innerHTML = htmlBuilder;

        const targetDeckUnrevealed = deckContainer.querySelectorAll(
          ".card-item:not(.fade-in)",
        );
        targetDeckUnrevealed.forEach((card, index) => {
          setTimeout(() => {
            card.classList.add("fade-in");
          }, index * 25);
        });
      }

      window.exportDecklist = function () {
        const deck = getDeck();
        if (deck.length === 0) return;
        let exportText = "My Bookmarked Cards:\n\n";
        deck.forEach((card) => {
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";
          const { skillText, artsText, isLimited } = formatSkillText(card);
          exportText += `Code: ${card.card_id}\nName: ${level}${card.card_name}\n`;
          if (
            skillText !== "None" &&
            skillText !== "No skills listed." &&
            skillText.trim() !== ""
          ) {
            let limitedLabel = isLimited ? "[LIMITED] " : "";
            exportText += `Skill:\n${limitedLabel}${skillText.replace(/<br>/g, "\n")}\n`;
          }
          if (artsText !== "-" && artsText !== "")
            exportText += `Arts:\n${artsText.replace("Arts:", "").trim().replace(/<br>/g, "\n")}\n`;
          exportText += `\n`;
        });
        navigator.clipboard
          .writeText(exportText.trim())
          .then(() => alert("Bookmark list copied to your clipboard!"));
      };

      window.clearAllBookmarks = function () {
        if (confirm("Are you sure you want to remove ALL bookmarked cards?"))
          saveDeck([]);
      };

      let searchTimeout;
      document
        .getElementById("search-db-input")
        .addEventListener("input", (e) => {
          clearTimeout(searchTimeout);
          searchTimeout = setTimeout(() => {
            document
              .querySelectorAll(".filter-chips .chip")
              .forEach((c) => c.classList.remove("active"));
            renderCardPool(e.target.value);
          }, 150);
        });

      window.handleAddClick = function (cardId) {
        const cardToCopy = window.masterCardPool.find((c) => c.card_id === cardId);
        if (cardToCopy) addCardToDeck(cardToCopy);
      };
      window.removeCardFromDeckByCardId = function (cardId) {
        const deck = window.currentDeck;
        if (!deck) return;
        if (deck.oshi && deck.oshi.card_id === cardId) deck.oshi = null;
        if (deck.main[cardId]) delete deck.main[cardId];
        if (deck.cheer[cardId]) delete deck.cheer[cardId];
        renderDecklist();
      };

      /* ΓöÇΓöÇ VISITOR COUNTER ΓöÇΓöÇ */
      // counterapi.dev retired this counter (HTTP 410) — hide the row, no request.
      function updateVisitorCounter() {
        const counterEl = document.getElementById("visitor-count");
        if (counterEl?.parentElement) {
          counterEl.parentElement.style.display = "none";
        }
      }

      updateVisitorCounter();
      // ΓöÇΓöÇ DECK BUILDER STATE ΓöÇΓöÇ
      window.currentDeck = {
        oshi: null, // Stores a single card object
        main: {}, // Stores { card_id: quantity }
        cheer: {}, // Stores { card_id: quantity }
      };

      function getDeckStage() {
        const deck = window.currentDeck;
        if (!deck || !deck.oshi) return 1;
        const mainCount = Object.values(deck.main || {}).reduce(
          (a, b) => a + b,
          0,
        );
        return mainCount >= 50 ? 3 : 2;
      }

      window.addCardToDeck = function (cardInput) {
        // Failsafe: Support both ID strings and full card objects
        const targetId =
          typeof cardInput === "object" ? cardInput.card_id : cardInput;
        const card = window.masterCardPool.find((c) => c.card_id === targetId);

        if (!card) return;

        const type = card.card_type; // e.g., "Oshi", "Cheer", "Holomem", "Support"
        const stage = getDeckStage();
        const currentMainCount = Object.values(currentDeck.main).reduce(
          (a, b) => a + b,
          0,
        );
        const currentCheerCount = Object.values(currentDeck.cheer).reduce(
          (a, b) => a + b,
          0,
        );

        // STAGE 1 — Oshi must be chosen first
        if (type === "Oshi") {
          if (stage !== 1) {
            showToast(
              "Oshi is locked once the Main Deck has cards. Clear the deck to change it.",
            );
            return;
          }
          currentDeck.oshi = card;
          renderDecklist();
          focusStageFilter(2);
          window.scrollTo({ top: 0, behavior: "smooth" });
          showToast(
            `Oshi selected: ${card.card_name}. Now build your 50-card Main Deck.`,
          );
          return;
        }
        if (stage === 1) {
          showToast("Stage 1: Choose your Oshi first.");
          return;
        }

        // STAGE 3 — Cheer Deck unlocked only after Main Deck reaches 50
        if (type === "Cheer") {
          if (stage < 3) {
            showToast(
              `Stage 2: Fill your Main Deck first (${currentMainCount}/50).`,
            );
            return;
          }
          if (currentCheerCount >= 20) {
            showToast("Cheer deck is full (20/20)!");
            return;
          }
          currentDeck.cheer[targetId] = (currentDeck.cheer[targetId] || 0) + 1;
          renderDecklist();
          if (currentCheerCount + 1 === 20) {
            showToast("Deck complete! Oshi + 50 Main + 20 Cheer.");
            window.openDeckCompleteModal();
          }
          return;
        }

        // STAGE 2 — Main Deck (Max 50 total, Max 4 per card)
        if (currentMainCount >= 50) {
          showToast(
            "Main Deck is full (50/50)! Add your Cheer cards to finish.",
          );
          return;
        }

        let cardCopies = currentDeck.main[targetId] || 0;

        const safeSkill = card.skills_text
          ? card.skills_text.toLowerCase()
          : "";

        // ≡ƒæë THE TRUE FIX: Only isolate the phrase "any number" to target unlimited cards
        const isUnlimited = safeSkill.includes("any number");

        // Apply the standard 4-copy limit, but BYPASS it if it is unlimited
        if (cardCopies >= 4 && !isUnlimited) {
          showToast("You can only have 4 copies of a specific card!");
          return;
        }

        currentDeck.main[targetId] = cardCopies + 1;
        const newMainCount = currentMainCount + 1;
        renderDecklist();

        // Auto-advance to Stage 3 when the Main Deck hits 50
        if (newMainCount === 50) {
          focusStageFilter(3);
          showToast(
            "Main Deck complete (50/50)! Cheer deck unlocked — add your Cheer cards.",
          );
        }
      }

      window.removeCardFromDeck = function (cardId, zone) {
        const prevStage = getDeckStage();
        if (zone === "oshi") {
          currentDeck.oshi = null;
        } else {
          if (currentDeck[zone][cardId] > 1) {
            currentDeck[zone][cardId]--;
          } else {
            delete currentDeck[zone][cardId];
          }
        }
        const newStage = getDeckStage();
        renderDecklist();
        // If a removal stepped the deck back a stage, refocus that stage's cards
        if (newStage !== prevStage) {
          focusStageFilter(newStage);
        }
      }
      function renderDecklist() {
        const stage = getDeckStage();

        // 1. Oshi Zone
        const oshiContainer = document.getElementById("deck-oshi-list");
        oshiContainer.innerHTML = "";
        if (currentDeck.oshi) {
          oshiContainer.innerHTML = createDeckRowHtml(
            currentDeck.oshi,
            1,
            "oshi",
          );
        } else {
          oshiContainer.innerHTML = `<div style="color: var(--text-dim); font-size: 13px; font-style: italic; padding: 4px 0;">Choose your Oshi to begin (Stage 1).</div>`;
        }

        // 2. Main Deck Zone
        const mainContainer = document.getElementById("deck-main-list");
        mainContainer.innerHTML = "";
        let mainCount = 0;
        let mainHtml = "";
        for (let cardId in currentDeck.main) {
          let qty = currentDeck.main[cardId];
          mainCount += qty;
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card) mainHtml += createDeckRowHtml(card, qty, "main");
        }
        mainContainer.innerHTML =
          mainHtml ||
          `<div style="color: var(--text-dim); font-size: 13px; font-style: italic; padding: 4px 0;">${
            stage === 1
              ? "Choose your Oshi first to unlock the Main Deck (Stage 1)."
              : "Main deck is empty — add 50 cards (Stage 2)."
          }</div>`;
        document.getElementById("count-main").innerText = mainCount;

        // 3. Cheer Deck Zone
        const cheerContainer = document.getElementById("deck-cheer-list");
        cheerContainer.innerHTML = "";
        let cheerCount = 0;
        let cheerHtml = "";
        for (let cardId in currentDeck.cheer) {
          let qty = currentDeck.cheer[cardId];
          cheerCount += qty;
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card) cheerHtml += createDeckRowHtml(card, qty, "cheer");
        }
        cheerContainer.innerHTML =
          cheerHtml ||
          `<div style="color: var(--text-dim); font-size: 13px; font-style: italic; padding: 4px 0;">${
            stage < 3
              ? "Locked — finish your 50-card Main Deck to unlock Cheer cards (Stage 2)."
              : "Main Deck complete — add up to 20 Cheer cards (Stage 3)."
          }</div>`;
        document.getElementById("count-cheer").innerText = cheerCount;

        // 4. Oshi counter + badge + progress bars
        const oshiCount = currentDeck.oshi ? 1 : 0;
        const countOshiEl = document.getElementById("count-oshi");
        const oshiBadgeEl = document.getElementById("oshiBadge");
        if (countOshiEl) countOshiEl.innerText = oshiCount;
        if (oshiBadgeEl) oshiBadgeEl.innerText = `${oshiCount}/1`;
        const barOshi = document.getElementById("barOshi");
        const barMain = document.getElementById("barMain");
        const barCheer = document.getElementById("barCheer");
        if (barOshi) barOshi.style.width = `${Math.min(100, oshiCount * 100)}%`;
        if (barMain) barMain.style.width = `${Math.min(100, (mainCount / 50) * 100)}%`;
        if (barCheer) barCheer.style.width = `${Math.min(100, (cheerCount / 20) * 100)}%`;

        // 5. Live breakdown footer
        let debutCount = 0, firstCount = 0, secondCount = 0, supportCount = 0;
        for (let cardId in currentDeck.main) {
          const qty = currentDeck.main[cardId];
          const card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (!card) continue;
          const bloom = (card.bloom_level || "").toLowerCase();
          if (bloom === "debut") debutCount += qty;
          else if (bloom === "1st") firstCount += qty;
          else if (bloom === "2nd") secondCount += qty;
          if (card.card_type === "Support") supportCount += qty;
        }
        const setStat = (id, value) => {
          const el = document.getElementById(id);
          if (el) el.innerText = value;
        };
        setStat("statDebut", debutCount);
        setStat("stat1st", firstCount);
        setStat("stat2nd", secondCount);
        setStat("statSupport", supportCount);

        // 6. 3-stage stepper (active / done states)
        document.querySelectorAll("#deck-stages .stage-pill").forEach((pill) => {
          const n = Number(pill.dataset.stage);
          pill.classList.toggle("active", n === stage);
          pill.classList.toggle("done", n < stage);
        });

        updateBookmarkButtons();
      }

      function createDeckRowHtml(card, qty, zone) {
        const setPrefix = card.card_id.split("-")[0];
        const imagePath = card.thumbnail
          ? card.thumbnail
          : `images/${setPrefix}/${card.card_id}.webp`;
        const isOshi = zone === "oshi";

        const level = card.bloom_level
          ? `<span class="text-cyanBrand dark:text-cyanGlow">[${card.bloom_level}]</span> `
          : "";
        const typeColor =
          zone === "cheer"
            ? "text-rose-500 dark:text-rose-400"
            : zone === "oshi"
              ? "text-amber-600 dark:text-amber-400"
              : "text-slate-500 dark:text-slate-400";

        // The +/- buttons are disabled for the Oshi since you can only have 1
        const controls = isOshi
          ? `<button type="button" onclick="removeCardFromDeck('${card.card_id}', '${zone}')" title="Remove Oshi" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"><i class="ti ti-trash"></i></button>`
          : `<button type="button" onclick="removeCardFromDeck('${card.card_id}', '${zone}')" title="Remove one" class="w-7 h-7 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 font-semibold text-sm leading-none transition-colors">-</button>
             <span class="text-[11px] font-semibold text-cyanBrand dark:text-cyanGlow min-w-[16px] text-center">${qty}</span>
             <button type="button" onclick="addCardToDeck('${card.card_id}')" title="Add one" class="w-7 h-7 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 font-semibold text-sm leading-none transition-colors">+</button>`;

        return `
      <div class="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0a0f1a]/60 p-2 theme-transition">
          <div class="w-9 h-12 shrink-0 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <img src="${imagePath}" alt="${card.card_name}" class="w-full h-full object-cover object-top" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')"/>
          </div>
          <div class="flex-1 min-w-0">
              <div class="truncate text-xs font-semibold text-slate-900 dark:text-white">${level}${card.card_name}</div>
              <div class="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium tracking-wide">
                  <span class="text-slate-400 dark:text-slate-500">${card.card_id}</span>
                  <span class="text-slate-300 dark:text-slate-600">•</span>
                  <span class="${typeColor}">${card.card_type.toUpperCase()}</span>
              </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800/90 p-0.5">
              ${controls}
          </div>
      </div>
      `;
      }
      // ΓöÇΓöÇ DECK BUILDER EXPORT & SAVE LOGIC ΓöÇΓöÇ
      window.saveCustomDeck = function () {
        const deckName =
          document.getElementById("deck-name").value || "Untitled Deck";
        const deckData = {
          name: deckName,
          deck: currentDeck,
        };
        localStorage.setItem("hocg_deckbuilder_save", JSON.stringify(deckData));
        showToast("Deck saved successfully!");
      };

      window.clearCustomDeck = function () {
        if (!confirm("Clear the entire deck? This cannot be undone.")) return;
        currentDeck = { oshi: null, main: {}, cheer: {} };
        window.currentDeck = currentDeck;
        const nameInput = document.getElementById("deck-name");
        if (nameInput) nameInput.value = "";
        localStorage.removeItem("hocg_deckbuilder_save");
        renderDecklist();
        focusStageFilter(1);
        showToast("Deck cleared — pick your Oshi to begin");
      };

      // ≡ƒæë NEW: Converts the deck into a Base64 encoded string
      window.generateDeckCode = function () {
        let oshiStr = currentDeck.oshi ? currentDeck.oshi.card_id : "";

        let mainArr = [];
        for (let id in currentDeck.main)
          mainArr.push(`${id}:${currentDeck.main[id]}`);

        let cheerArr = [];
        for (let id in currentDeck.cheer)
          cheerArr.push(`${id}:${currentDeck.cheer[id]}`);

        // Creates a compact string: OSHI_ID|MAIN_ID:QTY,MAIN_ID:QTY|CHEER_ID:QTY
        let rawString = `${oshiStr}|${mainArr.join(",")}|${cheerArr.join(",")}`;

        // btoa() converts standard text into a Base64 string
        return btoa(rawString);
      };

      // ≡ƒæë NEW: Prompts the user for a code, decodes it, and builds the deck
      window.importCustomDeck = function () {
        let code = prompt("Paste your Deck Code here:");
        if (!code) return; // User cancelled

        try {
          // atob() decodes the Base64 string back into standard text
          let decoded = atob(code.trim());
          let parts = decoded.split("|");
          if (parts.length !== 3) throw new Error("Invalid format");

          let newDeck = { oshi: null, main: {}, cheer: {} };

          // 1. Decode Oshi
          if (parts[0]) {
            let oshiCard = window.masterCardPool.find((c) => c.card_id === parts[0]);
            if (oshiCard) newDeck.oshi = oshiCard;
          }

          // 2. Decode Main Deck
          if (parts[1]) {
            parts[1].split(",").forEach((pair) => {
              let [id, qty] = pair.split(":");
              if (id && qty) newDeck.main[id] = parseInt(qty);
            });
          }

          // 3. Decode Cheer Deck
          if (parts[2]) {
            parts[2].split(",").forEach((pair) => {
              let [id, qty] = pair.split(":");
              if (id && qty) newDeck.cheer[id] = parseInt(qty);
            });
          }

          currentDeck = newDeck;
          window.currentDeck = newDeck;
          renderDecklist();
          focusStageFilter(getDeckStage());
          showToast("Deck imported successfully!");
        } catch (e) {
          alert("Invalid deck code! Please check the code and try again.");
        }
      };

      // ≡ƒæë UPDATED: Now appends the Deck Code to the bottom of your exported text
      window.exportCustomDeck = function () {
        const deckName =
          document.getElementById("deck-name").value || "Untitled Deck";
        let exportStr = `Deck: ${deckName}\n\n`;

        if (currentDeck.oshi) {
          exportStr += `[OSHI]\n1x ${currentDeck.oshi.card_id} - ${currentDeck.oshi.card_name}\n\n`;
        }

        exportStr += `[MAIN DECK]\n`;
        for (let cardId in currentDeck.main) {
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card)
            exportStr += `${currentDeck.main[cardId]}x ${card.card_id} - ${card.card_name}\n`;
        }

        exportStr += `\n[CHEER DECK]\n`;
        for (let cardId in currentDeck.cheer) {
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card)
            exportStr += `${currentDeck.cheer[cardId]}x ${card.card_id} - ${card.card_name}\n`;
        }

        if (
          Object.keys(currentDeck.main).length === 0 &&
          Object.keys(currentDeck.cheer).length === 0 &&
          !currentDeck.oshi
        ) {
          return alert("Your deck is empty! Add some cards before exporting.");
        }

        // Attaches the generated code right at the bottom!
        exportStr += `\nDeck Code:\n${generateDeckCode()}\n`;

        navigator.clipboard
          .writeText(exportStr.trim())
          .then(() => alert("Decklist & Code copied to clipboard!"));
      };

      // ΓöÇΓöÇ FULL SCREEN VISUAL DECK LOGIC ΓöÇΓöÇ
      window.openVisualDeck = function () {
        const grid = document.getElementById("visual-deck-grid");
        const deckTitle =
          document.getElementById("deck-name").value || "Untitled Deck";
        document.getElementById("visual-deck-title").innerText =
          deckTitle + " (Visual View)";
        document.getElementById("visual-deck-code").value = generateDeckCode();

        grid.innerHTML = "";
        let htmlBuilder = "";

        const addCardToHtml = (card, qty, zoneLabel) => {
          const typeClass = getTypeClass(card.card_type);
          const iconClass = getIconClass(card.card_type);
          const setPrefix = card.card_id.split("-")[0];
          const imagePath = card.thumbnail
            ? card.thumbnail
            : `images/${setPrefix}/${card.card_id}.webp`;
          const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
            formatSkillText(card);

          const isAltArt = card.card_id.match(/_(OUR|SEC|UR|HR|SR)$/i);
          const premiumClass = isAltArt ? "premium-alt-art" : "";
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";
          let hpHtml = card.hp ? `<div class="tl-hp">HP: ${card.hp}</div>` : "";

          const qtyBadge = `<div style="position: absolute; top: 8px; right: 8px; background: var(--brand-main); color: var(--navy); font-weight: 900; font-size: 16px; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; z-index: 5; box-shadow: 0 4px 10px rgba(0,0,0,0.5);">x${qty}</div>`;

          // ≡ƒæë FADE-IN IS NOW PERMANENTLY LOCKED IN HERE
          htmlBuilder += `
            <div class="card-item fade-in ${premiumClass}">
                ${qtyBadge}
                <div class="card-face ${typeClass} grid-element">
                    <img src="${imagePath}" loading="lazy" decoding="async" onerror="window.handleCardImageError?window.handleCardImageError(this):(this.onerror=null,this.src='${fallbackImage}')" />
                    <i class="${iconClass}"></i>
                    <span class="face-label">${card.card_type.toUpperCase()}</span>
                </div>
                <div class="card-meta grid-element">
                    <span class="card-name-jp">${level}${card.card_name}</span>
                    <span class="card-id">${card.card_id}</span>
                    <div class="card-badges">
                        <span class="badge ${typeClass}">${zoneLabel}</span>
                    </div>
                </div>
                <div class="translation-overlay grid-element">
                    <div class="tl-header">
                        <span class="tl-type badge ${typeClass}">${card.card_type.toUpperCase()}</span>
                    </div>
                    <div class="tl-title">${level}${card.card_name}</div>
                    <div class="tl-scroll-area">
                        ${formattedTagsHtml}
                        ${formattedSkillHtml}
                        ${formattedArtsHtml}
                    </div>
                    ${hpHtml}
                </div>
            </div>
          `;
        };

        if (currentDeck.oshi) addCardToHtml(currentDeck.oshi, 1, "OSHI");

        for (let cardId in currentDeck.main) {
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card) addCardToHtml(card, currentDeck.main[cardId], "MAIN");
        }

        for (let cardId in currentDeck.cheer) {
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card) addCardToHtml(card, currentDeck.cheer[cardId], "CHEER");
        }

        if (htmlBuilder === "") {
          htmlBuilder = `<div class="empty-state">Your deck is currently empty! Add some cards to view them here.</div>`;
        }

        grid.innerHTML = htmlBuilder;

        document.getElementById("visual-deck-modal").classList.add("open");
        document.getElementById("visual-deck-overlay").classList.add("open");
      };

      window.closeVisualDeck = function () {
        document.getElementById("visual-deck-modal").classList.remove("open");
        document.getElementById("visual-deck-overlay").classList.remove("open");
      };
      // ≡ƒæë NEW: Copies the code directly from the visual modal
      window.copyVisualDeckCode = function () {
        const codeInput = document.getElementById("visual-deck-code");
        if (!codeInput.value) return alert("Deck code is empty!");

        navigator.clipboard.writeText(codeInput.value).then(() => {
          alert("Deck Code copied to clipboard!");
        });
      };
      window.loadSavedDeck = function () {
        const savedData = localStorage.getItem("hocg_deckbuilder_save");
        if (savedData) {
          try {
            const parsed = JSON.parse(savedData);
            document.getElementById("deck-name").value = parsed.name || "";
            const d = parsed.deck || {};
            window.currentDeck = {
              oshi: d.oshi || null,
              main: d.main || {},
              cheer: d.cheer || {},
            };
          } catch (e) {
            console.error("Failed to load saved deck");
          }
        }
      };

      /* ── Mobile collapsible filter toolbar ── */
      const filterToolbar = document.getElementById("filter-toolbar");
      const filterToolbarToggle = document.getElementById(
        "filter-toolbar-toggle",
      );
      const mobileToolbarQuery = window.matchMedia("(max-width: 1023px)");
      let filterToolbarExpanded = false;

      function syncFilterToolbar() {
        if (!filterToolbar || !filterToolbarToggle) return;
        if (!mobileToolbarQuery.matches) {
          filterToolbar.classList.remove("is-scrolled", "is-expanded");
          filterToolbarToggle.setAttribute("aria-expanded", "false");
          filterToolbarExpanded = false;
          return;
        }
        const scrolled = window.scrollY > 60;
        if (!scrolled) filterToolbarExpanded = false;
        filterToolbar.classList.toggle("is-scrolled", scrolled);
        filterToolbar.classList.toggle(
          "is-expanded",
          filterToolbarExpanded && scrolled,
        );
        filterToolbarToggle.setAttribute(
          "aria-expanded",
          String(filterToolbarExpanded && scrolled),
        );
      }

      if (filterToolbar && filterToolbarToggle) {
        filterToolbarToggle.addEventListener("click", (event) => {
          event.stopPropagation();
          if (
            !mobileToolbarQuery.matches ||
            !filterToolbar.classList.contains("is-scrolled")
          )
            return;
          filterToolbarExpanded = !filterToolbarExpanded;
          syncFilterToolbar();
        });

        document.addEventListener("click", (event) => {
          if (!mobileToolbarQuery.matches || !filterToolbarExpanded) return;
          if (filterToolbar.contains(event.target)) return;
          filterToolbarExpanded = false;
          syncFilterToolbar();
        });

        document.addEventListener("keydown", (event) => {
          if (event.key === "Escape" && filterToolbarExpanded) {
            filterToolbarExpanded = false;
            syncFilterToolbar();
          }
        });

        window.addEventListener("scroll", syncFilterToolbar, { passive: true });
        window.addEventListener("resize", syncFilterToolbar, { passive: true });
        if (mobileToolbarQuery.addEventListener) {
          mobileToolbarQuery.addEventListener("change", syncFilterToolbar);
        }
        syncFilterToolbar();
      }

      initializeDatabase();
      // Closes the Games dropdown if the user clicks anywhere else on the screen
      window.addEventListener("click", function (e) {
        if (!e.target.closest(".dropdown")) {
          document.querySelectorAll(".dropdown.open").forEach((dropdown) => {
            dropdown.classList.remove("open");
          });
        }
      });
      // ΓöÇΓöÇ STARTING HAND SIMULATOR LOGIC ΓöÇΓöÇ //

      window.openTestHand = function () {
        // Count how many cards are in the main deck
        let mainCount = Object.values(currentDeck.main).reduce(
          (a, b) => a + b,
          0,
        );

        if (mainCount < 7) {
          return showToast(
            "You need at least 7 cards in your Main Deck to test a starting hand!",
          );
        }

        const modal = document.getElementById("test-hand-modal");
        if (!modal) return;
        modal.classList.remove("hidden");
        modal.classList.add("flex");

        // Automatically draw the first hand when opened
        drawTestHand();
      };

      window.closeTestHand = function () {
        const modal = document.getElementById("test-hand-modal");
        if (!modal) return;
        modal.classList.add("hidden");
        modal.classList.remove("flex");
      };

      window.redrawTestHand = function () {
        window.drawTestHand();
      };

      window.drawTestHand = function () {
        const grid = document.getElementById("test-hand-grid");
        grid.innerHTML = `<h3 style="color: var(--text-dim); margin: auto;">Shuffling deck...</h3>`;

        let deckArray = [];
        for (let cardId in currentDeck.main) {
          for (let i = 0; i < currentDeck.main[cardId]; i++) {
            deckArray.push(cardId);
          }
        }

        for (let i = deckArray.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [deckArray[i], deckArray[j]] = [deckArray[j], deckArray[i]];
        }

        const startingHand = deckArray.slice(0, 7);

        let htmlBuilder = "";
        startingHand.forEach((cardId, index) => {
          let card = window.masterCardPool.find((c) => c.card_id === cardId);
          if (card) {
            const typeClass = getTypeClass(card.card_type);
            const iconClass = getIconClass(card.card_type);
            const setPrefix = card.card_id.split("-")[0];
            const imagePath = card.thumbnail
              ? card.thumbnail
              : `images/${setPrefix}/${card.card_id}.webp`;
            const isAltArt = card.card_id.match(/_(OUR|SEC|UR|HR|SR)$/i);
            const premiumClass = isAltArt ? "premium-alt-art" : "";

            // Notice we DO NOT include the 'fade-in' class here anymore!
            htmlBuilder += `
                  <div class="card-item ${premiumClass}">
                      <div class="card-face ${typeClass} grid-element">
                          <img src="${imagePath}" loading="lazy" decoding="async" onerror="this.onerror=null; this.style.display='none'" />
                          <i class="${iconClass}"></i>
                          <span class="face-label">${card.card_type.toUpperCase()}</span>
                      </div>
                  </div>
                  `;
          }
        });

        setTimeout(() => {
          grid.innerHTML = htmlBuilder;

          // This loop safely triggers the opacity animation sequentially
          const dealtCards = grid.querySelectorAll(".card-item");
          dealtCards.forEach((card, index) => {
            setTimeout(() => card.classList.add("fade-in"), index * 100);
          });
        }, 150);
      };
    