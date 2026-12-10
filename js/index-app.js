/* ==========================================================================
   AMZ INDEX APPLICATION
   - Grid-First Default with Progressive Scroll Batching (9 -> +6)
   - 4 Specialist Categories + 4-Column Index Table
   - Navigates directly to Editorial Case-Study Pages (?slug=...)
   ========================================================================== */

import {
  escapeHtml,
  initScrollChoreography,
  initRevealObserver
} from './core.js';
import { createHeroField } from './hero-field.js';
import { prepareAsciiElement, playAsciiWave } from './ascii-fx.js';

createHeroField({ logoSrc: 'assets/logo/am-logo.svg' });
initScrollChoreography();
const observeReveal = initRevealObserver();

const BATCH_INITIAL = 9;
const BATCH_STEP = 6;

let db = null;
let viewMode = 'matrix'; // 'matrix' (Grid) | 'index' (Table)
let categoryFilter = 'ALL';
let visibleCount = BATCH_INITIAL;
let renderedCount = 0;
let suppressSentinelUntil = 0;

const container = document.getElementById('works-container');
const indexHead = document.getElementById('index-table-head');
const filterGroup = document.getElementById('category-filter-group');
const viewGroup = document.getElementById('view-mode-group');
const sentinel = document.getElementById('works-sentinel');
const loadMoreBtn = document.getElementById('works-load-more');

// Prevent sentinel auto-expansion from pushing #contact down during anchor clicks
document.querySelectorAll('a[href="#contact"]').forEach((link) => {
  link.addEventListener('click', () => {
    suppressSentinelUntil = Date.now() + 900;
  });
});

function getFilteredProjects() {
  if (!db) return [];
  return db.projects.filter((p) => categoryFilter === 'ALL' || p.category === categoryFilter);
}

function applyDisciplineHighlight(activeCategory) {
  const cards = container.querySelectorAll('.matrix-card');
  cards.forEach((c) => {
    if (!activeCategory) {
      c.classList.remove('is-same-discipline', 'is-other-discipline');
    } else if (c.dataset.category === activeCategory) {
      c.classList.add('is-same-discipline');
      c.classList.remove('is-other-discipline');
    } else {
      c.classList.remove('is-same-discipline');
      c.classList.add('is-other-discipline');
    }
  });
}

container.addEventListener('mouseleave', () => {
  delete container.dataset.hoverCategory;
  applyDisciplineHighlight(null);
});

container.addEventListener('focusout', (e) => {
  if (!container.contains(e.relatedTarget)) {
    delete container.dataset.hoverCategory;
    applyDisciplineHighlight(null);
  }
});

function buildGridCard(proj) {
  const card = document.createElement('a');
  card.href = `projects/project.html?slug=${encodeURIComponent(proj.slug)}`;
  card.className = 'matrix-card reveal-up';
  card.dataset.category = proj.category;
  card.setAttribute('aria-label', `${proj.title} (${proj.source}, ${proj.year})`);

  let hoverHtml = '';
  if (proj.motionSrc) {
    const isVid = /\.(mp4|webm)$/i.test(proj.motionSrc);
    hoverHtml = isVid
      ? `<video src="${escapeHtml(proj.motionSrc)}" class="hover-vid" loop muted playsinline preload="metadata"></video>`
      : `<img src="${escapeHtml(proj.motionSrc)}" class="hover-vid" alt="${escapeHtml(proj.title)} motion">`;
  }

  card.innerHTML = `
    <div class="matrix-media">
      <img src="${escapeHtml(proj.coverSrc)}" alt="${escapeHtml(proj.title)}">
      ${hoverHtml}
    </div>
    <div class="matrix-center-overlay">
      <span class="matrix-center-title">${escapeHtml(proj.title)}</span>
      <span class="matrix-center-meta">${escapeHtml(proj.subtitle || proj.categoryLabel)}</span>
      <span class="matrix-center-sub">${escapeHtml(proj.source)} · ${escapeHtml(proj.year)}</span>
    </div>
  `;

  const titleEl = card.querySelector('.matrix-center-title');
  prepareAsciiElement(titleEl);

  const highlightOn = () => {
    container.dataset.hoverCategory = proj.category;
    applyDisciplineHighlight(proj.category);
    playAsciiWave(titleEl, { mode: 'hover' });
    const vid = card.querySelector('video.hover-vid');
    if (vid) vid.play().catch(() => {});
  };

  card.addEventListener('mouseenter', highlightOn);
  card.addEventListener('focusin', highlightOn);
  card.addEventListener('mouseleave', () => {
    const vid = card.querySelector('video.hover-vid');
    if (vid) {
      vid.pause();
      vid.currentTime = 0;
    }
  });

  return card;
}

function buildIndexRow(proj, idx = 0) {
  const row = document.createElement('a');
  row.href = `projects/project.html?slug=${encodeURIComponent(proj.slug)}`;
  row.className = 'track-wrapper reveal-up';

  const previewSrc = proj.motionSrc || proj.coverSrc;
  const isVideo = /\.(mp4|webm)$/i.test(previewSrc || '');
  const mediaHtml = isVideo
    ? `<video src="${escapeHtml(previewSrc)}" loop muted playsinline autoplay></video>`
    : `<img src="${escapeHtml(previewSrc)}" alt="${escapeHtml(proj.title)}">`;

  row.innerHTML = `
    <div class="track-row">
      <span class="track-title">${escapeHtml(proj.title)}</span>
      <span class="track-typology">${escapeHtml(proj.subtitle || proj.categoryLabel)}</span>
      <span class="track-origin">${escapeHtml(proj.source)}</span>
      <span class="track-timeline">${escapeHtml(proj.year)}</span>
    </div>
    <div class="track-dropdown">
      <div class="dropdown-inner">
        <div class="dropdown-frame">${mediaHtml}</div>
      </div>
    </div>
  `;

  const titleEl = row.querySelector('.track-title');
  prepareAsciiElement(titleEl);
  playAsciiWave(titleEl, { mode: 'reveal', delay: Math.min(220, (idx % 6) * 35) });

  const triggerRowWave = () => playAsciiWave(titleEl, { mode: 'hover' });
  row.addEventListener('mouseenter', triggerRowWave);
  row.addEventListener('focusin', triggerRowWave);

  return row;
}

function syncLoadMoreStatus(total) {
  if (!loadMoreBtn) return;
  if (renderedCount < total) {
    loadMoreBtn.classList.remove('is-hidden');
    loadMoreBtn.textContent = `Showing ${renderedCount} of ${total} — Load more`;
  } else {
    loadMoreBtn.classList.add('is-hidden');
  }
}

function appendNextBatch(reset = false) {
  if (!db) return;
  const list = getFilteredProjects();
  const targetCount = Math.min(visibleCount, list.length);

  if (reset) {
    container.innerHTML = '';
    renderedCount = 0;
    if (viewMode === 'matrix') {
      indexHead.classList.add('is-hidden');
      container.className = 'matrix-grid';
    } else {
      indexHead.classList.remove('is-hidden');
      container.className = 'track-list works-inner';
    }
  }

  for (let i = renderedCount; i < targetCount; i++) {
    const el = viewMode === 'matrix' ? buildGridCard(list[i]) : buildIndexRow(list[i], i);
    container.appendChild(el);
    observeReveal(el);
  }

  renderedCount = targetCount;
  if (viewMode === 'matrix' && container.dataset.hoverCategory) {
    applyDisciplineHighlight(container.dataset.hoverCategory);
  }
  syncLoadMoreStatus(list.length);
}

function loadMore() {
  if (!db) return;
  const total = getFilteredProjects().length;
  if (renderedCount >= total) return;
  visibleCount = Math.min(total, visibleCount + BATCH_STEP);
  appendNextBatch(false);
}

if (loadMoreBtn) {
  loadMoreBtn.addEventListener('click', loadMore);
}

if (sentinel && 'IntersectionObserver' in window) {
  const sentinelObserver = new IntersectionObserver(
    (entries) => {
      if (!entries[0]?.isIntersecting) return;
      if (Date.now() < suppressSentinelUntil) return;
      loadMore();
    },
    { rootMargin: '260px 0px' }
  );
  sentinelObserver.observe(sentinel);
}

viewGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-view]');
  if (!btn) return;
  viewMode = btn.dataset.view;
  visibleCount = BATCH_INITIAL;
  viewGroup.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
  appendNextBatch(true);
  if (viewMode === 'index') {
    indexHead.querySelectorAll('span').forEach((span, idx) => {
      playAsciiWave(span, { mode: 'reveal', delay: idx * 35 });
    });
  }
});

filterGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-category]');
  if (!btn) return;
  categoryFilter = btn.dataset.category;
  visibleCount = BATCH_INITIAL;
  filterGroup.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
  appendNextBatch(true);
});

fetch('portfolio-db.json')
  .then((res) => res.json())
  .then((data) => {
    db = data;
    appendNextBatch(true);
  })
  .catch((err) => {
    console.error('Failed to load portfolio-db.json:', err);
  });
