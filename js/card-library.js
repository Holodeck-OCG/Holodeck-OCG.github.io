/**
 * card-library - Page-specific logic (extracted from original inline script)
 * Maintains full original functionality
 */



// ===== BLOCK 1 =====

      const csvFilesToLoad = [
        "data/hBP01.csv",
        "data/hBP02.csv",
        "data/hBP03.csv",
        "data/hBP04.csv",
        "data/hBP05.csv",
        "data/hBP06.csv",
        "data/hBP07.csv",
        "data/hBP08.csv",
        "data/hBP09.csv",
        "data/hEB01.csv",
        "data/hSD.csv",
      ];

      let masterCardPool = [];
      let currentFilteredPool = [];
      let renderedCount = 0;
      const CHUNK_SIZE = 30;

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

      function getTypeColor(type) {
        if (type === "Oshi") return "var(--holo-rose)";
        if (type === "Holomem") return "var(--holo-blue)";
        if (type === "Support") return "var(--holo-teal)";
        if (type === "Cheer") return "var(--holo-orange)";
        return "var(--border-dim)";
      }

      function parseCSV(text) {
        let result = [];
        let row = [];
        let inQuotes = false;
        let val = "";
        for (let i = 0; i < text.length; i++) {
          let char = text[i];
          if (inQuotes) {
            if (char === '"') {
              if (i + 1 < text.length && text[i + 1] === '"') {
                val += '"';
                i++;
              } else {
                inQuotes = false;
              }
            } else {
              val += char;
            }
          } else {
            if (char === '"') {
              inQuotes = true;
            } else if (char === ",") {
              row.push(val.trim());
              val = "";
            } else if (char === "\n" || char === "\r") {
              row.push(val.trim());
              result.push(row);
              row = [];
              val = "";
              if (char === "\r" && i + 1 < text.length && text[i + 1] === "\n")
                i++;
            } else {
              val += char;
            }
          }
        }
        if (val !== "" || row.length > 0) {
          row.push(val.trim());
          result.push(row);
        }
        return result;
      }

      async function initializeDatabase() {
        let combinedDatabase = [];
        for (const fileName of csvFilesToLoad) {
          try {
            const response = await fetch(fileName);
            if (!response.ok) continue;
            const text = await response.text();
            if (text.trim().toLowerCase().startsWith("<!doctype html"))
              continue;

            const rows = parseCSV(text);
            if (rows.length < 2) continue;

            const headers = rows[0].map((h) =>
              h.replace(/"/g, "").trim().toLowerCase(),
            );
            let typeIdx = 3,
              hpIdx = 6,
              tagsIdx = -1,
              textIdx = 8;
            for (let i = 0; i < headers.length; i++) {
              if (headers[i].includes("type")) typeIdx = i;
              if (headers[i].includes("life") || headers[i].includes("hp"))
                hpIdx = i;
              if (headers[i].includes("tag")) tagsIdx = i;
              if (headers[i].includes("text")) textIdx = i;
            }

            for (let i = 1; i < rows.length; i++) {
              const cols = rows[i];
              if (cols.length < 3) continue;

              const setCode = cols[0];
              const nameRaw = cols[1];
              if (
                !setCode ||
                !nameRaw ||
                setCode.toLowerCase().includes("setcode")
              )
                continue;

              let cardName = nameRaw;
              const match = nameRaw.match(/\((.*?)\)/);
              if (match) cardName = match[1].trim();

              const typeRaw = cols[typeIdx] || "";
              let cardType = "Unknown";
              let bloomLevel = null;

              if (typeRaw.toLowerCase().includes("holomem")) {
                if (typeRaw.includes("Oshi")) cardType = "Oshi";
                else {
                  cardType = "Holomem";
                  if (typeRaw.includes("Debut")) bloomLevel = "Debut";
                  if (typeRaw.includes("1st")) bloomLevel = "1st";
                  if (typeRaw.includes("2nd")) bloomLevel = "2nd";
                  if (typeRaw.includes("Spot")) bloomLevel = "Spot";
                }
              } else if (typeRaw.includes("Support")) cardType = "Support";
              else if (typeRaw.includes("Cheer")) cardType = "Cheer";

              const hpRaw = cols[hpIdx];
              let hp = hpRaw ? parseInt(hpRaw.replace(/,/g, "")) : null;
              let rawSkills = cols[textIdx] || "None";
              let rawTags = tagsIdx !== -1 ? cols[tagsIdx] || "" : "";
              let finalSkillsText = rawTags
                ? `${rawTags} | ${rawSkills}`
                : rawSkills;

              combinedDatabase.push({
                card_name: cardName,
                card_type: cardType,
                bloom_level: bloomLevel,
                card_id: setCode.trim(),
                hp: isNaN(hp) ? null : hp,
                skills_text: finalSkillsText,
                thumbnail: null,
                raw_type: typeRaw.toLowerCase(),
              });
            }
          } catch (error) {}
        }
        masterCardPool = combinedDatabase;
        document.getElementById("search-db-input").value = "";
        renderCardPool("");
      }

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

      function addCardToDeck(cardData) {
        let deck = getDeck();
        if (!deck.some((card) => card.card_id === cardData.card_id)) {
          deck.push(cardData);
          saveDeck(deck);
        }
      }

      function removeCardFromDeck(index) {
        let deck = getDeck();
        deck.splice(index, 1);
        saveDeck(deck);
      }

      window.removeCardFromDeckByCardId = function (cardId) {
        const deck = getDeck();
        const idx = deck.findIndex((c) => c.card_id === cardId);
        if (idx > -1) {
          deck.splice(idx, 1);
          saveDeck(deck);
        }
      };

      function updateBookmarkButtons() {
        const savedCardIds = new Set(getDeck().map((c) => c.card_id));
        const buttons = document.querySelectorAll(".btn-bookmark-toggle");
        buttons.forEach((btn) => {
          const cardId = btn.getAttribute("data-card-id");
          if (savedCardIds.has(cardId)) {
            btn.outerHTML = `<button class="btn-saved btn-add btn-bookmark-toggle" data-card-id="${cardId}" onclick="event.stopPropagation();">✓</button>`;
          } else {
            btn.outerHTML = `<button class="btn-add btn-bookmark-toggle" data-card-id="${cardId}" onclick='event.stopPropagation(); window.handleAddClick("${cardId}")'>☆</button>`;
          }
        });
      }

      window.setPreview = function (imagePath) {
        const previewImg = document.getElementById("large-card-preview");
        const placeholder = document.getElementById("preview-placeholder");
        if (previewImg && placeholder) {
          previewImg.style.display = "block";
          placeholder.style.display = "none";
          previewImg.src = imagePath;
        }
      };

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
        const countDisplay = document.getElementById("cardCount");
        if (masterCardPool.length === 0) return;

        // ≡ƒæë NEW: Split the search query into individual words
        const queryWords = searchQuery.toLowerCase().trim().split(/\s+/);

        currentFilteredPool = masterCardPool.filter((card) => {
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

                let relatedGroups = [];
                for (const group in synergyDictionary) {
                  if (synergyDictionary[group].includes(term)) {
                    relatedGroups.push(group);
                  }
                }
                const isGroupSupport =
                  (card.card_type === "Support" ||
                    card.card_type === "Cheer") &&
                  relatedGroups.some(
                    (g) =>
                      nameSafe.includes(g) ||
                      skillSafe.includes(g) ||
                      skillSafe.includes(`#${g.replace(/\s+/g, "")}`),
                  );

                return isDirectMatch || isSupportMatch || isGroupSupport;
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
        const currentBookmarks = getDeck();
        const savedCardIds = new Set(currentBookmarks.map((c) => c.card_id));
        const endIndex = Math.min(
          renderedCount + CHUNK_SIZE,
          currentFilteredPool.length,
        );
        let htmlBuilder = "";

        for (let i = renderedCount; i < endIndex; i++) {
          const card = currentFilteredPool[i];
          const isSaved = savedCardIds.has(card.card_id);
          const type = card.card_type || "Type";
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";
          const id = card.card_id ? ` ${card.card_id}` : "";
          const typeColor = getTypeColor(type);

          const setPrefix = card.card_id.split("-")[0];
          const imagePath = card.thumbnail
            ? card.thumbnail
            : `images/${setPrefix}/${card.card_id}.webp`;

          const imgTag = `<img src="${imagePath}" loading="lazy" decoding="async" class="card-thumb" onerror="this.onerror=null; this.outerHTML='<div class=\\'card-thumb\\' style=\\'background:#333; display:flex; align-items:center; justify-content:center; font-size:10px; color:#777;\\'>IMG</div>';"/>`;

          const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
            formatSkillText(card);

          let btnHtml = isSaved
            ? `<button class="btn-saved btn-add btn-bookmark-toggle" data-card-id="${card.card_id}" onclick="event.stopPropagation();">✓</button>`
            : `<button class="btn-add btn-bookmark-toggle" data-card-id="${card.card_id}" onclick='event.stopPropagation(); window.handleAddClick("${card.card_id}")'>☆</button>`;

          htmlBuilder += `
                  <div class="deck-history-item" style="border-left-color: ${typeColor};" onmouseenter="setPreview('${imagePath}')">
                      <div class="deck-accordion-btn" onclick="toggleDeckAccordion(this); setPreview('${imagePath}')">
                          <div class="card-info">
                              ${imgTag}
                              <div>
                                  <div class="card-name">${level}${card.card_name}</div>
                                  <div class="card-meta">${type}${id}</div>
                              </div>
                          </div>
                          <div style="display: flex; align-items: center; gap: 8px;">
                              ${btnHtml}
                              <span class="accordion-icon">+</span>
                          </div>
                      </div>
                      <div class="deck-accordion-content">
                          <div class="card-details-box">
                              <div class="proxy-header">
                                  <div class="proxy-name">${level}${card.card_name}</div>
                                  <div class="proxy-stats">${card.card_id}</div>
                              </div>
                              ${formattedTagsHtml}
                              ${formattedSkillHtml}
                              ${formattedArtsHtml}
                          </div>
                      </div>
                  </div>
              `;
        }
        poolContainer.insertAdjacentHTML("beforeend", htmlBuilder);
        renderedCount = endIndex;
      }

      document
        .getElementById("scanned-pool")
        .addEventListener("scroll", function () {
          if (this.scrollTop + this.clientHeight >= this.scrollHeight - 400) {
            if (renderedCount < currentFilteredPool.length) loadNextChunk();
          }
        });

      function renderDeck() {
        const deckContainer = document.getElementById("current-deck");
        const countDisplay = document.getElementById("deck-count");
        const deck = getDeck();
        countDisplay.innerText = deck.length;

        if (deck.length === 0) {
          deckContainer.innerHTML = `<div class="empty-state">You haven't bookmarked any cards yet. Search for a card in the database and tap "☆".</div>`;
          return;
        }

        let htmlOutput = `<div style="display: flex; gap: 0.5rem; margin-bottom: 0.75rem; flex-shrink: 0;"><button onclick="window.exportDecklist()" class="btn-export" style="margin-bottom: 0; flex: 1;">≡ƒôï Copy to Clipboard</button><button onclick="window.clearAllBookmarks()" class="btn-clear" title="Clear All Bookmarks">≡ƒùæ∩╕Å Clear All</button></div>`;

        deck.forEach((card, index) => {
          const type = card.card_type || "Type";
          const level = card.bloom_level ? `[${card.bloom_level}] ` : "";
          const typeColor = getTypeColor(type);
          const setPrefix = card.card_id.split("-")[0];
          const imagePath = card.thumbnail
            ? card.thumbnail
            : `images/${setPrefix}/${card.card_id}.webp`;
          const imgTag = `<img src="${imagePath}" loading="lazy" decoding="async" class="card-thumb" onerror="this.onerror=null; this.outerHTML='<div class=\\'card-thumb\\' style=\\'background:#333; display:flex; align-items:center; justify-content:center; font-size:10px; color:#777;\\'>IMG</div>';"/>`;
          const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
            formatSkillText(card);

          htmlOutput += `
                  <div class="deck-history-item" style="border-left-color: ${typeColor};" onmouseenter="setPreview('${imagePath}')">
                      <div class="deck-accordion-btn" onclick="toggleDeckAccordion(this)">
                          <div class="card-info">
                              ${imgTag}
                              <div>
                                  <div class="card-name">${level}${card.card_name}</div>
                                  <div class="card-meta">${type}</div>
                              </div>
                          </div>
                          <div style="display: flex; align-items: center; gap: 8px;">
                              <button class="btn-remove" onclick='handleRemoveClick(event, ${index})'>-</button>
                              <span class="accordion-icon">+</span>
                          </div>
                      </div>
                      <div class="deck-accordion-content">
                          <div class="card-details-box">
                              <div class="proxy-header">
                                  <div class="proxy-name">${level}${card.card_name}</div>
                                  <div class="proxy-stats">${card.card_id}</div>
                              </div>
                              ${formattedTagsHtml}
                              ${formattedSkillHtml}
                              ${formattedArtsHtml}
                          </div>
                      </div>
                  </div>
              `;
        });
        deckContainer.innerHTML = htmlOutput;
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
            renderCardPool(e.target.value);
          }, 150);
        });

      window.handleAddClick = function (cardId) {
        const cardToCopy = masterCardPool.find((c) => c.card_id === cardId);
        if (cardToCopy) addCardToDeck(cardToCopy);
      };
      window.handleRemoveClick = function (event, deckIndex) {
        event.stopPropagation();
        removeCardFromDeck(deckIndex);
      };

      window.toggleDeckAccordion = function (element) {
        const allActiveAccordions = document.querySelectorAll(
          ".deck-accordion-btn.active",
        );
        allActiveAccordions.forEach((acc) => {
          if (acc !== element) {
            acc.classList.remove("active");
            acc.nextElementSibling.style.maxHeight = null;
          }
        });
        element.classList.toggle("active");
        const content = element.nextElementSibling;
        if (element.classList.contains("active")) {
          content.style.maxHeight = content.scrollHeight + 150 + "px";
          setTimeout(() => {
            element.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 250);
        } else {
          content.style.maxHeight = null;
        }
      };

      initializeDatabase();
      /* ΓöÇΓöÇ ABOUT MODAL LOGIC ΓöÇΓöÇ */
      window.openAboutModal = function () { window.showOverlayModal("about-overlay"); };
      window.closeAboutModal = function () { window.closeOverlayModal("about-overlay"); };

      /* ΓöÇΓöÇ Visitor CounterΓöÇΓöÇ */
      // counterapi.dev retired this counter (HTTP 410) — hide the row, no request.
      function updateVisitorCounter() {
        const counterEl = document.getElementById("visitor-count");
        if (counterEl?.parentElement) {
          counterEl.parentElement.style.display = "none";
        }
      }

      // Call it right at the bottom of your script setup
      updateVisitorCounter();
      // Closes the Games dropdown if the user clicks anywhere else on the screen
      window.addEventListener("click", function (e) {
        if (!e.target.closest(".dropdown")) {
          document.querySelectorAll(".dropdown.open").forEach((dropdown) => {
            dropdown.classList.remove("open");
          });
        }
      });
    