/**
 * AMZ Typography — Zero-Reflow ASCII Glitch & Wave Engine
 * Wraps each character in an inline-grid cell so proportional Inter layouts
 * maintain identical width and wrapping while Space Mono glyphs shimmer in place.
 */

const EDGE_GLYPHS = '·:-~';
const CORE_GLYPHS = '/\\+*=01#%';
const STEP_MS = 38;

const activeAnimations = new WeakMap();
const ambientTimers = new WeakMap();
const preparedElements = new WeakSet();

function isReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Splits element text into word-wrapped .ascii-word spans and .ascii-cell character grids.
 * Safe to call repeatedly; rebuilds only when text was replaced externally.
 */
export function prepareAsciiElement(el) {
  if (!el) return [];

  const existingCells = el.querySelectorAll('.ascii-cell');
  if (existingCells.length > 0 && el.dataset.asciiPrepared === '1') {
    return Array.from(existingCells);
  }

  const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!rawText) return [];

  if (!el.getAttribute('aria-label')) {
    el.setAttribute('aria-label', rawText);
  }

  const fragment = document.createDocumentFragment();
  const tokens = rawText.split(/(\s+)/);
  const cells = [];

  for (const token of tokens) {
    if (!token) continue;
    if (/^\s+$/.test(token)) {
      fragment.appendChild(document.createTextNode(' '));
      continue;
    }

    const wordSpan = document.createElement('span');
    wordSpan.className = 'ascii-word';

    for (const ch of Array.from(token)) {
      const cell = document.createElement('span');
      cell.className = 'ascii-cell';

      const real = document.createElement('span');
      real.className = 'ascii-real';
      real.textContent = ch;

      const glyph = document.createElement('span');
      glyph.className = 'ascii-glyph';
      glyph.setAttribute('aria-hidden', 'true');

      cell.appendChild(real);
      cell.appendChild(glyph);
      wordSpan.appendChild(cell);
      cells.push({ cell, glyph, ch });
    }

    fragment.appendChild(wordSpan);
  }

  el.textContent = '';
  el.appendChild(fragment);
  el.dataset.asciiPrepared = '1';
  preparedElements.add(el);

  return Array.from(el.querySelectorAll('.ascii-cell'));
}

function getCellPairs(el) {
  prepareAsciiElement(el);
  return Array.from(el.querySelectorAll('.ascii-cell')).map((cell) => ({
    cell,
    glyph: cell.querySelector('.ascii-glyph'),
    real: cell.querySelector('.ascii-real'),
    ch: cell.querySelector('.ascii-real')?.textContent || ''
  }));
}

export function settleAsciiElement(el) {
  if (!el) return;
  const active = activeAnimations.get(el);
  if (active) {
    if (active.rafId) cancelAnimationFrame(active.rafId);
    if (active.delayTimer) clearTimeout(active.delayTimer);
    activeAnimations.delete(el);
  }

  const cells = el.querySelectorAll('.ascii-cell');
  cells.forEach((cell) => {
    cell.classList.remove('is-glitching');
    const glyph = cell.querySelector('.ascii-glyph');
    if (glyph && glyph.textContent !== '') {
      glyph.textContent = '';
    }
  });
}

function pickGlyph(tick, index, intensity, seed) {
  const pool = intensity > 0.45 ? CORE_GLYPHS : EDGE_GLYPHS;
  const hash = Math.abs((tick * 37 + index * 19 + seed * 13) | 0);
  return pool[hash % pool.length];
}

/**
 * Plays a quantized, zero-reflow wave across the element's character cells.
 * Modes: 'reveal' (entrance settle), 'hover' (tactile sweep), 'wink' (ambient telemetry).
 */
export function playAsciiWave(el, { mode = 'reveal', delay = 0, onComplete } = {}) {
  if (!el) return;

  const pairs = getCellPairs(el);
  if (pairs.length === 0) {
    onComplete?.();
    return;
  }

  settleAsciiElement(el);

  if (isReducedMotion()) {
    onComplete?.();
    return;
  }

  const count = pairs.length;
  const seed = Math.floor(Math.random() * 97) + 1;

  if (mode === 'wink') {
    const startIdx = Math.floor(Math.random() * count);
    const span = Math.min(count - startIdx, count > 8 ? 2 : 1);
    const winkDuration = 220;
    const state = { rafId: 0, delayTimer: 0 };
    activeAnimations.set(el, state);

    let startTime = 0;
    let lastTick = -1;

    const stepWink = (now) => {
      if (!activeAnimations.has(el)) return;
      if (!startTime) startTime = now;
      const elapsed = now - startTime;
      if (elapsed >= winkDuration) {
        settleAsciiElement(el);
        onComplete?.();
        return;
      }

      const tick = Math.floor(elapsed / STEP_MS);
      if (tick !== lastTick) {
        lastTick = tick;
        for (let k = 0; k < span; k++) {
          const pair = pairs[startIdx + k];
          if (!pair || !pair.glyph || /[\s·—→←]/.test(pair.ch)) continue;
          pair.cell.classList.add('is-glitching');
          pair.glyph.textContent = pickGlyph(tick, startIdx + k, 0.3, seed);
        }
      }
      state.rafId = requestAnimationFrame(stepWink);
    };

    state.rafId = requestAnimationFrame(stepWink);
    return;
  }

  const duration =
    mode === 'hover'
      ? Math.min(480, Math.max(200, 170 + count * 10))
      : Math.min(720, Math.max(260, 220 + count * 14));

  const windowCells = Math.max(2.5, Math.min(8, count * 0.28));
  const state = { rafId: 0, delayTimer: 0 };
  activeAnimations.set(el, state);

  const launch = () => {
    if (!activeAnimations.has(el)) return;
    let startTime = 0;
    let lastTick = -1;

    const frame = (now) => {
      if (!activeAnimations.has(el)) return;
      if (!startTime) startTime = now;
      const elapsed = now - startTime;
      const rawProgress = Math.min(1, elapsed / duration);

      if (rawProgress >= 1) {
        settleAsciiElement(el);
        onComplete?.();
        return;
      }

      const tick = Math.floor(elapsed / STEP_MS);
      if (tick !== lastTick) {
        lastTick = tick;
        const settledFrontier = easeOutCubic(rawProgress) * (count + windowCells);
        const leadingEdge = settledFrontier + windowCells;

        for (let i = 0; i < count; i++) {
          const pair = pairs[i];
          if (!pair.glyph) continue;

          if (i < settledFrontier - windowCells) {
            pair.cell.classList.remove('is-glitching');
            if (pair.glyph.textContent !== '') pair.glyph.textContent = '';
          } else if (i <= leadingEdge) {
            const distFromWave = Math.abs(i - settledFrontier) / windowCells;
            const intensity = Math.max(0, 1 - distFromWave);
            if (intensity > 0.12 && !/^[←→·•\-]$/.test(pair.ch)) {
              pair.cell.classList.add('is-glitching');
              pair.glyph.textContent = pickGlyph(tick, i, intensity, seed);
            } else {
              pair.cell.classList.remove('is-glitching');
              if (pair.glyph.textContent !== '') pair.glyph.textContent = '';
            }
          } else if (mode === 'reveal' && rawProgress < 0.35) {
            // Subtle edge shimmer ahead of reveal front on entrance
            if ((i + tick + seed) % 7 === 0 && !/^[←→·•\-]$/.test(pair.ch)) {
              pair.cell.classList.add('is-glitching');
              pair.glyph.textContent = pickGlyph(tick, i, 0.2, seed);
            } else {
              pair.cell.classList.remove('is-glitching');
              if (pair.glyph.textContent !== '') pair.glyph.textContent = '';
            }
          } else {
            pair.cell.classList.remove('is-glitching');
            if (pair.glyph.textContent !== '') pair.glyph.textContent = '';
          }
        }
      }

      state.rafId = requestAnimationFrame(frame);
    };

    state.rafId = requestAnimationFrame(frame);
  };

  if (delay > 0) {
    state.delayTimer = setTimeout(launch, delay);
  } else {
    launch();
  }
}

/**
 * Enables a restrained, periodic micro-wink on key architectural landmarks
 * while visible in viewport and idle.
 */
export function enableAmbientWink(el, { intervalMs = 5500 } = {}) {
  if (!el || isReducedMotion() || ambientTimers.has(el)) return;
  prepareAsciiElement(el);

  let isVisible = true;
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isVisible = entry.isIntersecting;
        }
      },
      { threshold: 0.1 }
    );
    io.observe(el);
  }

  const scheduleNext = () => {
    const jitter = Math.floor(Math.random() * 1800) - 600;
    const timer = setTimeout(() => {
      if (
        document.visibilityState === 'visible' &&
        isVisible &&
        !activeAnimations.has(el) &&
        !el.matches(':hover')
      ) {
        playAsciiWave(el, { mode: 'wink' });
      }
      if (document.body.contains(el)) {
        scheduleNext();
      }
    }, Math.max(3200, intervalMs + jitter));

    ambientTimers.set(el, timer);
  };

  scheduleNext();
}

function bindHoverTrigger(el) {
  if (!el || el.dataset.asciiHoverBound === '1') return;
  el.dataset.asciiHoverBound = '1';

  const modeAttr = el.getAttribute('data-ascii-hover');
  const triggerEl =
    modeAttr === 'parent'
      ? el.closest('a, button') || el.parentElement || el
      : el;

  const trigger = () => {
    playAsciiWave(el, { mode: 'hover' });
  };

  triggerEl.addEventListener('mouseenter', trigger);
  triggerEl.addEventListener('focusin', trigger);
}

/**
 * Scans document (or given subtree) for declarative ASCII attributes:
 * - [data-ascii-title]   (scroll reveal wave)
 * - [data-ascii-reveal]  (scroll reveal wave)
 * - [data-ascii-hover]   (pointer/focus wave)
 * - [data-ascii-ambient] (periodic idle micro-wink)
 */
export function initAsciiTypography(root = document) {
  const revealNodes = Array.from(
    root.querySelectorAll('[data-ascii-title], [data-ascii-reveal]')
  );
  const hoverNodes = Array.from(root.querySelectorAll('[data-ascii-hover]'));
  const ambientNodes = Array.from(root.querySelectorAll('[data-ascii-ambient]'));

  revealNodes.forEach((el) => prepareAsciiElement(el));
  hoverNodes.forEach((el) => {
    prepareAsciiElement(el);
    bindHoverTrigger(el);
  });
  ambientNodes.forEach((el) => enableAmbientWink(el));

  if (isReducedMotion()) return;

  if ('IntersectionObserver' in window) {
    const revealIo = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          observer.unobserve(el);
          if (el.dataset.asciiRevealed === '1') return;
          el.dataset.asciiRevealed = '1';
          const delay = Number(el.dataset.asciiDelay || 0);
          playAsciiWave(el, { mode: 'reveal', delay });
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -24px 0px' }
    );

    revealNodes.forEach((el) => {
      if (el.dataset.asciiManual === '1') return;
      revealIo.observe(el);
    });
  } else {
    revealNodes.forEach((el) => {
      if (el.dataset.asciiManual === '1') return;
      playAsciiWave(el, { mode: 'reveal' });
    });
  }
}
