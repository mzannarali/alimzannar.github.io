/* ==========================================================================
   AMZ EDITORIAL CASE-STUDY PAGE (projects/project.html?slug=...)
   - Zero-reflow ASCII title choreography across headers & next link
   - Large Cover + Clickable Borderless Seamless Grid of Additional Media
   - Keyboard-navigable Multi-Media Image & Video Lightbox Viewer
   ========================================================================== */

import {
  escapeHtml,
  initScrollChoreography,
  initRevealObserver
} from './core.js';
import {
  prepareAsciiElement,
  playAsciiWave,
  enableAmbientWink
} from './ascii-fx.js';

const params = new URLSearchParams(window.location.search);
const SLUG = params.get('slug');
const LEGACY_TRACK = params.get('id');

if (!SLUG && !LEGACY_TRACK) {
  window.location.href = '../index.html#works';
}

initScrollChoreography();
const observeReveal = initRevealObserver();

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxVideo = document.getElementById('lightbox-video');
const lightboxCounter = document.getElementById('lightbox-counter');
const lightboxPrev = document.getElementById('lightbox-prev');
const lightboxNext = document.getElementById('lightbox-next');
const lightboxClose = document.getElementById('lightbox-close');

let mediaPlates = [];
let activeMediaIndex = 0;
let lastTriggerEl = null;

function createPlateMediaNode(plate, altText, eager = false) {
  if (plate.type === 'video') {
    const vid = document.createElement('video');
    vid.src = plate.src;
    vid.autoplay = true;
    vid.loop = true;
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = eager ? 'auto' : 'metadata';
    return vid;
  }

  const img = document.createElement('img');
  img.src = plate.src;
  img.alt = altText;
  return img;
}

function renderLightboxSlide(idx) {
  if (!mediaPlates.length) return;
  activeMediaIndex = ((idx % mediaPlates.length) + mediaPlates.length) % mediaPlates.length;
  const item = mediaPlates[activeMediaIndex];

  lightboxCounter.textContent = `${String(activeMediaIndex + 1).padStart(2, '0')} / ${String(mediaPlates.length).padStart(2, '0')}`;
  const multi = mediaPlates.length > 1;
  lightboxPrev.classList.toggle('is-hidden', !multi);
  lightboxNext.classList.toggle('is-hidden', !multi);

  if (item.type === 'video') {
    lightboxImg.classList.add('is-hidden');
    lightboxImg.removeAttribute('src');
    lightboxVideo.src = item.src;
    lightboxVideo.classList.remove('is-hidden');
    lightboxVideo.play().catch(() => {});
  } else {
    lightboxVideo.pause();
    lightboxVideo.classList.add('is-hidden');
    lightboxVideo.removeAttribute('src');
    lightboxVideo.load();
    lightboxImg.src = item.src;
    lightboxImg.classList.remove('is-hidden');
  }
}

function openLightbox(index, triggerEl) {
  if (!mediaPlates.length) return;
  lastTriggerEl = triggerEl || document.activeElement;
  renderLightboxSlide(index);
  lightbox.classList.add('is-active');
  document.body.style.overflow = 'hidden';
  lightboxClose.focus();
}

function stepLightbox(delta) {
  if (!lightbox.classList.contains('is-active') || mediaPlates.length <= 1) return;
  renderLightboxSlide(activeMediaIndex + delta);
}

function closeLightbox() {
  lightbox.classList.remove('is-active');
  document.body.style.overflow = '';
  lightboxVideo.pause();
  setTimeout(() => {
    lightboxImg.classList.add('is-hidden');
    lightboxImg.removeAttribute('src');
    lightboxVideo.classList.add('is-hidden');
    lightboxVideo.removeAttribute('src');
    lightboxVideo.load();
  }, 180);
  if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
    lastTriggerEl.focus();
  }
}

lightboxClose.addEventListener('click', closeLightbox);
lightboxPrev.addEventListener('click', () => stepLightbox(-1));
lightboxNext.addEventListener('click', () => stepLightbox(1));

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox || e.target.classList.contains('lightbox-stage')) {
    closeLightbox();
  }
});

document.addEventListener('keydown', (e) => {
  if (!lightbox.classList.contains('is-active')) return;
  if (e.key === 'Escape') closeLightbox();
  else if (e.key === 'ArrowRight') stepLightbox(1);
  else if (e.key === 'ArrowLeft') stepLightbox(-1);
});

fetch('../portfolio-db.json')
  .then((res) => res.json())
  .then((db) => {
    const projects = db.projects || [];
    let idx = projects.findIndex((p) => p.slug === SLUG);
    if (idx === -1 && LEGACY_TRACK) {
      idx = projects.findIndex((p) => p.trackId === LEGACY_TRACK);
    }
    if (idx === -1) {
      window.location.href = '../index.html#works';
      return;
    }

    const proj = projects[idx];
    const prevProj = projects[(idx - 1 + projects.length) % projects.length];
    const nextProj = projects[(idx + 1) % projects.length];

    document.title = `${proj.title} | Ali Mzannar`;

    const kickerEl = document.getElementById('case-kicker');
    const titleEl = document.getElementById('case-title');
    const subtitleEl = document.getElementById('case-subtitle');

    kickerEl.textContent = `${proj.categoryLabel} · ${proj.source}`;
    titleEl.textContent = proj.title;
    subtitleEl.textContent = proj.subtitle || '';

    prepareAsciiElement(kickerEl);
    prepareAsciiElement(titleEl);
    if (subtitleEl.textContent.trim()) {
      prepareAsciiElement(subtitleEl);
      playAsciiWave(subtitleEl, { mode: 'reveal', delay: 140 });
    }

    playAsciiWave(kickerEl, { mode: 'reveal', delay: 0 });
    playAsciiWave(titleEl, { mode: 'reveal', delay: 40 });
    enableAmbientWink(titleEl, { intervalMs: 5600 });
    titleEl.addEventListener('mouseenter', () => playAsciiWave(titleEl, { mode: 'hover' }));

    document.getElementById('prev-project-link').href = `project.html?slug=${encodeURIComponent(prevProj.slug)}`;
    document.getElementById('next-project-link').href = `project.html?slug=${encodeURIComponent(nextProj.slug)}`;

    const nextAnchor = document.getElementById('case-next-anchor');
    nextAnchor.href = `project.html?slug=${encodeURIComponent(nextProj.slug)}`;
    nextAnchor.textContent = `${nextProj.title} →`;
    prepareAsciiElement(nextAnchor);
    nextAnchor.addEventListener('mouseenter', () => playAsciiWave(nextAnchor, { mode: 'hover' }));
    nextAnchor.addEventListener('focusin', () => playAsciiWave(nextAnchor, { mode: 'hover' }));

    if ('IntersectionObserver' in window) {
      const nextIo = new IntersectionObserver(
        (entries, obs) => {
          if (!entries[0]?.isIntersecting) return;
          obs.unobserve(nextAnchor);
          playAsciiWave(nextAnchor, { mode: 'reveal' });
        },
        { threshold: 0.2 }
      );
      nextIo.observe(nextAnchor);
    }

    const logosHtml = (proj.projectLogos || [])
      .map((l) => `<img src="../${escapeHtml(l)}" class="inst-logo" alt="Affiliation logo">`)
      .join('');

    const dynamicMeta = document.getElementById('dynamic-meta');
    dynamicMeta.innerHTML = `
      <div class="meta-group"><span class="meta-label">Role</span><span class="meta-value">${escapeHtml(proj.role || 'Computational Designer')}</span></div>
      <div class="meta-group"><span class="meta-label">Tools</span><span class="meta-value">${escapeHtml((proj.software || []).join(', '))}</span></div>
      <div class="meta-group"><span class="meta-label">Location &amp; Year</span><span class="meta-value">${escapeHtml(proj.location || '')} · ${escapeHtml(proj.year || '')}</span></div>
      <div class="meta-group"><span class="meta-label">Affiliation</span><div class="inst-logo-container">${logosHtml || `<span class="meta-value">${escapeHtml(proj.source)}</span>`}</div></div>
    `;

    const narrativeEl = document.getElementById('case-narrative');
    narrativeEl.innerHTML = `
      <div class="case-col">
        <span class="meta-label">Overview</span>
        <p class="case-prose">${escapeHtml(proj.description || '')}</p>
      </div>
      <div class="case-col">
        <span class="meta-label">Challenge &amp; Approach</span>
        <p class="case-prose">${escapeHtml(proj.challenge || '')}</p>
        ${proj.methodology ? `<p class="case-prose" style="margin-top:14px;">${escapeHtml(proj.methodology)}</p>` : ''}
        ${proj.team ? `<p class="case-credits">${escapeHtml(proj.team)}</p>` : ''}
      </div>
    `;

    document.querySelectorAll('#dynamic-meta .meta-label, #case-narrative .meta-label').forEach((label, i) => {
      prepareAsciiElement(label);
      playAsciiWave(label, { mode: 'reveal', delay: 180 + i * 35 });
    });

    const mediaStack = document.getElementById('case-media-stack');
    const resolvedItems = [];

    if (Array.isArray(proj.mediaItems) && proj.mediaItems.length > 0) {
      proj.mediaItems.forEach((item) => {
        resolvedItems.push({
          type: item.type === 'video' ? 'video' : 'image',
          src: `../${item.src}`
        });
      });
    } else {
      if (proj.coverSrc) {
        resolvedItems.push({
          type: /\.(mp4|webm)$/i.test(proj.coverSrc) ? 'video' : 'image',
          src: `../${proj.coverSrc}`
        });
      }
      (proj.gallery || []).forEach((g) => {
        const src = `../${g}`;
        if (!resolvedItems.some((p) => p.src === src)) {
          resolvedItems.push({
            type: /\.(mp4|webm)$/i.test(src) ? 'video' : 'image',
            src
          });
        }
      });
      if (proj.motionSrc) {
        const src = `../${proj.motionSrc}`;
        if (!resolvedItems.some((p) => p.src === src)) {
          resolvedItems.push({
            type: /\.(mp4|webm)$/i.test(src) ? 'video' : 'image',
            src
          });
        }
      }
    }

    mediaPlates = resolvedItems;

    if (mediaPlates.length > 0) {
      const leadBtn = document.createElement('button');
      leadBtn.type = 'button';
      leadBtn.className = 'case-cover-plate reveal-up';
      leadBtn.setAttribute('aria-label', `Open ${proj.title} cover media (1 of ${mediaPlates.length})`);
      leadBtn.appendChild(createPlateMediaNode(mediaPlates[0], proj.title, true));
      leadBtn.addEventListener('click', () => openLightbox(0, leadBtn));
      mediaStack.appendChild(leadBtn);
      observeReveal(leadBtn);
    }

    if (mediaPlates.length > 1) {
      const extra = mediaPlates.slice(1);
      const grid = document.createElement('div');
      grid.className = 'case-seamless-grid reveal-up';
      const cols = extra.length === 1 ? 1 : extra.length === 2 || extra.length === 4 ? 2 : 3;
      grid.dataset.cols = String(cols);
      if (cols === 3) {
        grid.dataset.remainder = String(extra.length % 3);
      }

      extra.forEach((plate, extraIdx) => {
        const plateIdx = extraIdx + 1;
        const cellBtn = document.createElement('button');
        cellBtn.type = 'button';
        cellBtn.className = 'case-grid-cell';
        cellBtn.setAttribute('aria-label', `Open ${proj.title} media ${plateIdx + 1} of ${mediaPlates.length}`);
        cellBtn.appendChild(createPlateMediaNode(plate, `${proj.title} view ${plateIdx + 1}`, false));
        cellBtn.addEventListener('click', () => openLightbox(plateIdx, cellBtn));
        grid.appendChild(cellBtn);
      });

      mediaStack.appendChild(grid);
      observeReveal(grid);
    }

    if (!proj.hasRealMedia && proj.suggestedMedia?.length) {
      const note = document.createElement('p');
      note.className = 'case-placeholder-note';
      note.textContent = `Suggested visual for this project: ${proj.suggestedMedia[0].brief} (Drop ${proj.suggestedMedia[0].filename} and additional numbered images or videos into content/projects/${proj.slug}/media/)`;
      mediaStack.appendChild(note);
    }
  })
  .catch((err) => {
    console.error('Failed to load project case study:', err);
  });
