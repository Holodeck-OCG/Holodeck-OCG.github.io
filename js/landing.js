/**
 * HoloDeck Landing Page - Main JavaScript
 * Handles hero stats, rain effects, weekly champion, Oshi of the Refresh, features, and gallery
 * 
 * Uses local CSV data for card data (csv-loader.js) and tournament API for tournament/commemorative photo data.
 */
import {
  loadCardDatabase,
  collectSetCodes,
  sortSetsNewestFirst,
  normalizeSetPrefix,
  getImagePath,
  escapeHtml,
  setStyle,
  setLabel,
  setLibraryValue,
} from "./csv-loader.js?v=1.10.6";

const WORKER_BASE = "https://holodeck-api.swifterstar2.workers.dev";

let masterCardPool = [];

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${d.toLocaleDateString("en-US", { month: "short" })}`;
}

async function initHeroStats() {
  if (masterCardPool.length === 0) return;
  
  const statsContainer = document.getElementById('hero-stats');
  if (!statsContainer) return;
  
  // Calculate stats from masterCardPool
  const setCodes = collectSetCodes(masterCardPool);
  const raritySet = new Set(
    masterCardPool.map(c => c.card_id.split('_')[1]).filter(Boolean)
  );
  
  const stats = [
    { value: masterCardPool.length, label: 'Cards' },
    { value: raritySet.size, label: 'Rarity Tiers' },
    { value: setCodes.length, label: 'Sets' }
  ];
  
  statsContainer.innerHTML = '';
  stats.forEach(stat => {
    const statEl = document.createElement('div');
    statEl.className = 'hero-stat';
    statEl.innerHTML = `
      <div class="hero-stat-value">${escapeHtml(stat.value.toLocaleString())}</div>
      <div class="hero-stat-label">${escapeHtml(stat.label)}</div>
    `;
    statsContainer.appendChild(statEl);
  });
}

function initHeroRain() {
  const heroRain = document.querySelector('.hero-rain');
  if (!heroRain) return;

  // Decorative only: skip entirely when the visitor asked for less motion.
  // (The stylesheet hides these too, but this also avoids downloading art.)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  heroRain.innerHTML = '';

  // Everything below is re-rolled on every load, so the rain never falls in the
  // same order twice.
  const rand = (min, max) => min + Math.random() * (max - min);
  const sign = () => (Math.random() < 0.5 ? -1 : 1);

  // Fewer cards = less downloaded art; the full hero stays dense enough.
  const isNarrow = window.matchMedia('(max-width: 768px)').matches;
  const shuffled = [...masterCardPool].sort(() => Math.random() - 0.5);
  const rainCards = shuffled.slice(0, isNarrow ? 5 : 8);
  const artQueue = [];

  // One slot per card keeps the hero evenly covered; the jitter inside each
  // slot is what makes the columns look scattered instead of lined up.
  const slot = 94 / rainCards.length;

  // Each card gets exactly ONE kind of rotation: a flat spin (left or right) or
  // a horizontal flip (left or right). Combining both on the same card is what
  // made the rain feel queasy. The bag is refilled with a reshuffled set of the
  // four kinds, so the mix stays even but the order changes every load.
  const spinKinds = ['flat-right', 'flat-left', 'flip-right', 'flip-left'];
  const spinBag = [];
  while (spinBag.length < rainCards.length) {
    spinBag.push(...[...spinKinds].sort(() => Math.random() - 0.5));
  }

  rainCards.forEach((card, i) => {
    const cardEl = document.createElement('div');
    cardEl.className = 'hero-rain-card';

    const kind = spinBag[i];
    const isFlip = kind.startsWith('flip');
    const direction = kind.endsWith('right') ? 1 : -1;

    const left = Math.min(
      96,
      Math.max(2, 3 + slot * (i + 0.5) + rand(-slot * 0.4, slot * 0.4)),
    );
    // Negative delay drops each card somewhere mid-fall straight away, instead
    // of releasing them all from the top as one wave.
    const delay = -rand(0, 10);
    const duration = rand(3, 7);
    const sway = sign() * rand(14, 44);
    const spinZ = isFlip ? 0 : direction * rand(180, 420); // flat spin only
    const spinY = isFlip ? direction * rand(180, 360) : 0; // horizontal spin only
    const rotStart = rand(-20, 20); // resting tilt, left or right
    const scale = rand(0.75, 1.15).toFixed(2);

    cardEl.dataset.rainSpin = kind;
    cardEl.style.left = `${left.toFixed(2)}%`;
    cardEl.style.animationDelay = `${delay.toFixed(2)}s`;
    cardEl.style.setProperty('--rain-duration', `${duration.toFixed(2)}s`);
    cardEl.style.setProperty('--rain-sway', `${sway.toFixed(0)}px`);
    cardEl.style.setProperty('--rain-spin', `${spinZ.toFixed(0)}deg`);
    cardEl.style.setProperty('--rain-flip', `${spinY.toFixed(0)}deg`);
    cardEl.style.setProperty('--rain-rot-start', `${rotStart.toFixed(1)}deg`);
    cardEl.style.setProperty('--rain-scale', scale);
    cardEl.setAttribute('aria-hidden', 'true');
    artQueue.push({ el: cardEl, url: getImagePath(card.card_id) });
    
    heroRain.appendChild(cardEl);
  });

  // Card art is decoration: fetch it once the page is idle so it never
  // competes with the hero text, fonts and CSS for bandwidth.
  const loadArt = () => {
    artQueue.forEach(({ el, url }) => {
      el.style.backgroundImage = `url('${url}')`;
      el.classList.add('is-ready');
    });
  };
  if ('requestIdleCallback' in window) {
    requestIdleCallback(loadArt, { timeout: 1500 });
  } else {
    setTimeout(loadArt, 500);
  }
}

function findOshiCardByName(deckName) {
  if (!deckName) return null;
  const q = String(deckName).toLowerCase().trim();
  const oshiCards = masterCardPool.filter(
    (c) => (c.card_type || "").toLowerCase() === "oshi",
  );
  return (
    oshiCards.find((c) => (c.card_name || "").toLowerCase() === q) ||
    oshiCards.find((c) => (c.card_name || "").toLowerCase().includes(q)) ||
    oshiCards.find((c) => q.includes((c.card_name || "").toLowerCase())) ||
    null
  );
}

async function initWeeklyChampion() {
  try {
    const resp = await fetch(`${WORKER_BASE}/api/tournaments`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
    const data = await resp.json();
    const tournaments = data.tournaments || data.items || [];

    const latestTournament = tournaments[0];
    if (!latestTournament) return;

    const winner = latestTournament.winner || {};
    const deckName = winner.deckName || "";
    const eventName = latestTournament.eventName || "Weekly Tournament";
    const photos = Array.isArray(latestTournament.commemorativePhotos)
      ? latestTournament.commemorativePhotos.filter(Boolean)
      : [];

    // 1) Winning Oshi card art
    const oshiCard = findOshiCardByName(deckName);
    const oshiImg = document.getElementById("wc-oshi-img");
    const oshiCap = document.getElementById("wc-oshi-cap");
    if (oshiImg && oshiCard) {
      oshiImg.src = getImagePath(oshiCard.card_id);
      oshiImg.alt = `${oshiCard.card_name} card`;
    } else if (oshiImg && photos[0]) {
      // Fallback: show the commemorative photo rather than an empty frame
      oshiImg.src = photos[0];
      oshiImg.alt = deckName ? `${deckName} winning deck` : "Winning Oshi";
    }
    if (oshiCap) {
      oshiCap.textContent = deckName ? `Winning Oshi · ${deckName}` : "Winning Oshi";
    }

    // 2) Commemorative photo
    const photoImg = document.getElementById("wc-photo-img");
    const photoCap = document.getElementById("wc-photo-cap");
    if (photoImg && photos.length) {
      photoImg.src = photos[0];
      photoImg.alt = `Commemorative photo from ${eventName}`;
    }
    if (photoCap) {
      photoCap.textContent = eventName;
    }

    // Header meta: event · winner · date
    const headerBar = document.querySelector(".spotlight-section .section-header-bar");
    if (headerBar) {
      let meta = headerBar.querySelector(".spotlight-meta");
      if (!meta) {
        meta = document.createElement("p");
        meta.className = "spotlight-meta";
        meta.style.cssText = "margin:6px 0 0;color:var(--text-dim);font-size:var(--text-sm);";
        headerBar.appendChild(meta);
      }
      const date = formatDate(latestTournament.date || latestTournament.createdAt);
      const parts = [eventName, winner.name ? `Winner: ${winner.name}` : "", date].filter(Boolean);
      meta.textContent = parts.join(" · ");
    }
  } catch (err) {
    console.warn("Weekly champion failed:", err);
  }
}

/**
 * Split an Oshi card's skill text into one entry per skill block.
 * Raw text looks like:
 *   Oshi Skill holo Power -3: Squish Squish
 *   [1/Turn]Set the opponent's center holomem's remaining HP to 50.
 *
 *   SP Oshi Skill holo Power -2: I'll squish you!
 *   [1/Game]During this turn...
 */
function parseOshiSkills(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!raw || /^none$/i.test(raw)) return [];

  const chunks = raw
    .split(/\n\s*\n/)
    .flatMap((chunk) => chunk.split(/\n(?=(?:SP )?Oshi (?:Stage )?Skill)/i))
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  return chunks.map((chunk) => {
    // Trailing metadata such as "[there is also a SEC version ...]" is not a skill
    if (/^\[[\s\S]*\]$/.test(chunk)) {
      return { isNote: true, body: chunk, type: '', power: '', name: '', variant: 'note' };
    }

    const lines = chunk.split('\n');
    const first = (lines.shift() || '').trim();
    const body = lines.join('\n').trim();

    let type = 'Oshi Skill';
    let power = '';
    let name = first;

    const headMatch = first.match(/^([^:]{2,64}):\s*(.*)$/);
    if (headMatch) {
      let head = headMatch[1].trim();
      name = headMatch[2].trim();
      // "holo Power -2", "holo Power -X" (variable)
      const powerMatch = head.match(/holo\s*power\s*([+-]?\s*[0-9x]+)/i);
      if (powerMatch) {
        power = `holo Power ${powerMatch[1].replace(/\s+/g, '')}`;
        head = head.replace(powerMatch[0], '').trim();
      }
      type = head || 'Oshi Skill';
    } else if (!body) {
      // A single unparseable line: show it as a note rather than a broken box
      return { isNote: true, body: first, type: '', power: '', name: '', variant: 'note' };
    }

    const lower = type.toLowerCase();
    const variant = lower.startsWith('sp')
      ? 'sp'
      : lower.includes('stage')
        ? 'stage'
        : 'oshi';

    return { type, power, name, body, variant };
  });
}

function renderOshiSkills(effects, fallbackId) {
  const wrap = document.getElementById('oshi-effects');
  if (!wrap) return;

  wrap.innerHTML = '';

  const hasSkills = effects.some((e) => !e.isNote);

  if (!hasSkills) {
    const box = document.createElement('div');
    box.className = 'card-effect-box';
    box.innerHTML = `<p class="effect-body">No skill text recorded (${escapeHtml(fallbackId || 'unknown card')}).</p>`;
    wrap.appendChild(box);
    return;
  }

  effects.forEach((effect) => {
    if (effect.isNote) {
      const note = document.createElement('p');
      note.className = 'oshi-effect-note';
      note.textContent = effect.body;
      wrap.appendChild(note);
      return;
    }

    const box = document.createElement('div');
    box.className = 'card-effect-box oshi-effect-box';
    box.innerHTML = `
      <div class="effect-head">
        <span class="effect-type ${effect.variant}">${escapeHtml(effect.type)}</span>
        ${effect.power ? `<span class="effect-power">${escapeHtml(effect.power)}</span>` : ''}
        ${effect.name ? `<span class="effect-name">${escapeHtml(effect.name)}</span>` : ''}
      </div>
      ${effect.body ? `<p class="effect-body">${escapeHtml(effect.body)}</p>` : ''}
    `;
    wrap.appendChild(box);
  });
}

async function initOshiOfTheHour() {
  if (masterCardPool.length === 0) return;

  const oshiCard = document.getElementById('oshi-card-img');
  const oshiName = document.getElementById('oshi-name');
  const oshiBadge = document.querySelector('.oshi-badge');
  const oshiSubtitle = document.getElementById('oshi-subtitle');

  if (!oshiCard || !oshiName) return;

  // Pick random Oshi card
  const oshiCards = masterCardPool.filter(c => 
    (c.card_type || '').toLowerCase() === 'oshi' || 
    (c.card_id || '').toUpperCase().includes('OSHI')
  );
  const selected = oshiCards.length > 0 ? oshiCards[Math.floor(Math.random() * oshiCards.length)] : masterCardPool[0];
  
  oshiCard.src = getImagePath(selected.card_id);
  oshiCard.alt = `${selected.card_name} card`;
  oshiName.textContent = selected.card_name;
  
  // One box per skill (usually Oshi Skill + SP Oshi Skill)
  renderOshiSkills(parseOshiSkills(selected.skills_text), selected.card_id);
  
  // Update badge
  if (oshiBadge) oshiBadge.textContent = `Oshi · ${selected.card_name}`;
  if (oshiSubtitle) oshiSubtitle.textContent = 'Full skill text, straight from the card.';
}

function initFeatureTilt() {
  const featureGrid = document.getElementById('feature-grid');
  if (!featureGrid) return;
  
  featureGrid.innerHTML = '';
  
  // Create feature cards. Each one is a link to the page it describes.
  const features = [
    { icon: 'ti-layout-grid', title: 'Card Library', desc: 'Search by name, ID, or tag, then narrow it with filters', tags: ['Search', 'Filters'], href: 'Modern-Library.html' },
    { icon: 'ti-cards', title: 'Deck Builder', desc: 'Build a 50-card deck and 20 cheer, then save it', tags: ['Build', 'Save'], href: 'deckbuilder.html' },
    { icon: 'ti-trophy', title: 'Winning Decks', desc: 'Browse tournament-winning decklists', tags: ['Meta', 'Tournaments'], href: 'tournaments.html' },
    { icon: 'ti-bookmark', title: 'Bookmarks', desc: 'Keep cards aside while you browse', tags: ['Personal', 'Quick Access'], href: 'Modern-Library.html' },
    { icon: 'ti-calendar-event', title: 'Daily Gauntlet', desc: 'Test your card knowledge', tags: ['Quiz', 'Daily'], href: 'daily.html' },
    { icon: 'ti-language', title: 'Bilingual Friendly', desc: 'Card text in English and Japanese, on phone or desktop', tags: ['EN/JP', 'Mobile-first'], href: 'Modern-Library.html' }
  ];

  features.forEach((feature, i) => {
    // An <a> rather than a <div>: keyboard focus, middle-click and "open in new
    // tab" all work without extra handlers.
    const card = document.createElement('a');
    card.className = 'feature-card scroll-reveal';
    card.href = feature.href;
    card.setAttribute('aria-label', `${feature.title}: ${feature.desc}`);
    card.style.transitionDelay = `${i * 80}ms`;
    card.innerHTML = `
      <div class="feature-icon"><i class="ti ${feature.icon}" aria-hidden="true"></i></div>
      <h3 class="feature-title">${escapeHtml(feature.title)}</h3>
      <p class="feature-description">${escapeHtml(feature.desc)}</p>
      <div class="feature-tags">${feature.tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
      <span class="feature-go" aria-hidden="true"><i class="ti ti-arrow-right"></i></span>
    `;
    featureGrid.appendChild(card);
  });
}

async function initSetsCarousel() {
  if (masterCardPool.length === 0) return;
  
  const setsCarousel = document.getElementById('sets-carousel');
  if (!setsCarousel) return;
  
  const setCodes = collectSetCodes(masterCardPool);
  const sortedSets = sortSetsNewestFirst(setCodes);
  const displaySets = sortedSets.filter(code => !['HY', 'HPR'].includes(code)).slice(0, 6);
  
  setsCarousel.innerHTML = '';
  
  displaySets.forEach((setCode, i) => {
    const style = setStyle(setCode);
    const label = setLabel(setCode);
    const value = setLibraryValue(setCode);
    const count = masterCardPool.filter(c => normalizeSetPrefix(c.card_id) === setCode).length;
    
    const a = document.createElement('a');
    a.className = 'set-card scroll-reveal';
    a.href = `Modern-Library.html?set=${encodeURIComponent(value)}`;
    a.setAttribute('aria-label', `View ${label} (${setCode})`);
    a.style.setProperty('--set-color', style.color);
    a.style.transitionDelay = `${i * 70}ms`;
    
    a.innerHTML = `
      <div class="set-card-image">
        <img src="${escapeHtml(getImagePath(value + '-001'))}" alt="${escapeHtml(label)}" loading="lazy" decoding="async">
        <div class="set-card-overlay"><i class="ti ti-arrow-right"></i></div>
      </div>
      <div class="set-card-content">
        <span class="set-card-code">${escapeHtml(setCode)}</span>
        <span class="set-card-label">${escapeHtml(label)}</span>
      </div>
    `;
    
    setsCarousel.appendChild(a);
  });
}

async function initStatsGrid() {
  if (masterCardPool.length === 0) return;
  
  const statsGrid = document.getElementById('stats-grid');
  if (!statsGrid) return;
  
  const setCodes = collectSetCodes(masterCardPool);
  const raritySet = new Set(
    masterCardPool.map(c => c.card_id.split('_')[1]).filter(Boolean)
  );
  
  const typeCounts = {};
  masterCardPool.forEach(c => {
    typeCounts[c.card_type] = (typeCounts[c.card_type] || 0) + 1;
  });
  
  let tournamentCount = '—';
  try {
    const resp = await fetch(`${WORKER_BASE}/api/tournaments`);
    if (resp.ok) {
      const data = await resp.json();
      tournamentCount = data.tournaments?.length || data.items?.length || 0;
    }
  } catch (e) {
    // ignore - keep as dash
  }
  
  const stats = [
    { value: masterCardPool.length, label: 'Total Cards' },
    { value: setCodes.length, label: 'Booster Sets' },
    { value: raritySet.size, label: 'Rarity Tiers' },
    { value: typeCounts.Oshi || 0, label: 'Oshi Cards' },
    { value: typeCounts.Holomem || 0, label: 'Holomem Cards' },
    { value: typeCounts.Support || 0, label: 'Support Cards' },
    { value: typeCounts.Cheer || 0, label: 'Cheer Cards' },
    { value: tournamentCount, label: 'Tournaments' }
  ];
  
  statsGrid.innerHTML = '';
  stats.forEach((stat, i) => {
    const card = document.createElement('div');
    card.className = 'stat-card scroll-reveal';
    card.style.transitionDelay = `${i * 60}ms`;
    card.innerHTML = `
      <div class="stat-value">${typeof stat.value === 'number' ? stat.value.toLocaleString() : escapeHtml(String(stat.value))}</div>
      <div class="stat-label">${escapeHtml(stat.label)}</div>
    `;
    statsGrid.appendChild(card);
  });
}

async function initCommunityGallery() {
  const galleryGrid = document.getElementById('gallery-grid');
  if (!galleryGrid) return;
  
  try {
    const resp = await fetch(`${WORKER_BASE}/api/tournaments`);
    if (!resp.ok) throw new Error('API error');
    const data = await resp.json();
    const tournaments = data.tournaments || data.items || [];
    
    const allPhotos = [];
    tournaments.forEach(t => {
      if (Array.isArray(t.commemorativePhotos)) {
        t.commemorativePhotos.filter(Boolean).forEach(photo => {
          allPhotos.push({
            photo,
            date: t.date || t.createdAt || new Date(),
            tournamentName: t.eventName || t.name || 'Tournament'
          });
        });
      }
    });
    
    allPhotos.sort((a, b) => new Date(b.date) - new Date(a.date));
    const topPhotos = allPhotos.slice(0, 15);
    
    if (topPhotos.length === 0) {
      galleryGrid.innerHTML = '<p style="text-align:center;color:var(--text-dim);">No photos yet. Check back after the next tournament.</p>';
      return;
    }
    
    galleryGrid.innerHTML = topPhotos.map((item, idx) => `
      <div class="gallery-item" data-photo-index="${idx}" tabindex="0">
        <img src="${escapeHtml(item.photo)}" alt="Tournament photo" loading="lazy" decoding="async">
        <div class="gallery-caption">
          <span class="photo-date">${escapeHtml(formatDate(item.date))}</span><br>
          <span class="tournament-name">${escapeHtml(item.tournamentName)}</span>
        </div>
      </div>
    `).join('');
    
    // Lightbox functionality
    let lightbox = document.querySelector('.gallery-lightbox');
    if (!lightbox) {
      lightbox = document.createElement('div');
      lightbox.className = 'gallery-lightbox';
      lightbox.setAttribute('hidden', '');
      lightbox.innerHTML = `
        <div>
          <button class="gallery-lightbox-close" aria-label="Close gallery">&times;</button>
          <figure>
            <img id="gallery-lightbox-img" src="" alt="">
            <figcaption class="gallery-lightbox-caption" id="gallery-lightbox-caption"></figcaption>
          </figure>
        </div>
      `;
      document.body.appendChild(lightbox);
      
      lightbox.querySelector('.gallery-lightbox-close').addEventListener('click', () => {
        lightbox.classList.remove('open');
        lightbox.setAttribute('hidden', '');
      });
      
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) {
          lightbox.classList.remove('open');
          lightbox.setAttribute('hidden', '');
        }
      });
      
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && lightbox.classList.contains('open')) {
          lightbox.classList.remove('open');
          lightbox.setAttribute('hidden', '');
        }
      });
    }
    
    galleryGrid.querySelectorAll('.gallery-item').forEach(item => {
      const idx = Number(item.dataset.photoIndex);
      item.addEventListener('click', () => {
        const photo = topPhotos[idx];
        if (photo) {
          document.getElementById('gallery-lightbox-img').src = escapeHtml(photo.photo);
          document.getElementById('gallery-lightbox-img').alt = `Tournament photo ${idx + 1}`;
          document.getElementById('gallery-lightbox-caption').textContent = 
            `${photo.tournamentName} • ${formatDate(photo.date)}`;
          lightbox.classList.add('open');
          lightbox.removeAttribute('hidden');
        }
      });
    });
  } catch (err) {
    console.warn('Gallery load failed:', err);
    galleryGrid.innerHTML = '<p style="text-align:center;color:var(--text-dim);">Gallery failed to load. Try again later.</p>';
  }
}

function initScrollReveal() {
  // Tag key section blocks so the reveal animation applies to them too.
  const revealables = [
    '.spotlight-section .section-header-bar',
    '.spotlight-section .wc-duo',
    '.oshi-day .section-header',
    '.oshi-day .oshi-panel',
    '.features-section .features-header',
    '.sets-preview-section .section-header-bar',
    '.community-gallery .section-header-bar',
    '.stats-showcase .section-header',
    '.site-footer'
  ];

  revealables.forEach(sel => {
    document.querySelectorAll(sel).forEach(el => el.classList.add('scroll-reveal'));
  });

  // IMPORTANT: observe *every* .scroll-reveal element. The dynamically rendered
  // cards (.feature-card, .set-card, .stat-card) are created with .scroll-reveal
  // already applied, and they were never watched before — leaving whole sections
  // permanently invisible (opacity: 0).
  const revealElements = Array.from(document.querySelectorAll('.scroll-reveal'));
  const reveal = el => el.classList.add('revealed');

  if (!('IntersectionObserver' in window)) {
    revealElements.forEach(reveal);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        reveal(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  revealElements.forEach(el => observer.observe(el));

  // Safety net: if the observer misses something (fast scroll, layout shift),
  // reveal anything already in the viewport shortly after load.
  setTimeout(() => {
    document.querySelectorAll('.scroll-reveal:not(.revealed)').forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) reveal(el);
    });
  }, 1200);
}

function initHeroParallax() {
  const heroSection = document.querySelector('.hero-section');
  if (!heroSection) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  
  window.addEventListener('scroll', () => {
    const scrollY = window.pageYOffset;
    const parallax = Math.min(scrollY * 0.3, 80);
    heroSection.style.transform = `translateY(${parallax}px)`;
  }, { passive: true });
}

function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', e => {
      e.preventDefault();
      const targetId = anchor.getAttribute('href');
      const target = document.querySelector(targetId);
      if (target) {
        window.scrollTo({
          top: target.offsetTop - 80,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
        });
      }
    });
  });
}

async function initAll() {
  masterCardPool = await loadCardDatabase();
  await initHeroStats();
  initHeroRain();
  await initWeeklyChampion();
  await initOshiOfTheHour();
  initFeatureTilt();
  await initSetsCarousel();
  await initStatsGrid();
  await initCommunityGallery();
  initScrollReveal();
  initHeroParallax();
  initSmoothScroll();
}

window.addEventListener('load', () => {
  initAll().catch(err => console.error('Landing init failed:', err));
});