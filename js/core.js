/* ==========================================================================
   AMZ CORE RUNTIME — Scroll Choreography & Subtle Site-Wide ASCII Touches
   ========================================================================== */

import { initAsciiTypography } from './ascii-fx.js';

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function initScrollChoreography() {
  const nav = document.querySelector('.site-nav');
  const hero = document.querySelector('.hero');
  const scrubBlocks = Array.from(document.querySelectorAll('[data-word-scrub]'));

  const scrubGroups = scrubBlocks.map((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w) => `<span class="scrub-word">${escapeHtml(w)}</span>`).join(' ');
    return {
      el,
      spans: Array.from(el.querySelectorAll('.scrub-word'))
    };
  });

  if (prefersReducedMotion()) {
    if (nav) nav.classList.add('is-revealed-nav');
    scrubGroups.forEach((g) => g.spans.forEach((s) => { s.style.opacity = '1'; }));
    initSubtleAsciiTouches();
    return;
  }

  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight || 900;

    if (nav) {
      nav.classList.toggle('is-scrolled', y > 24);
      if (nav.classList.contains('is-hero-hidden')) {
        nav.classList.toggle('is-revealed-nav', y > 60);
      }
    }

    if (hero) {
      const heroH = hero.offsetHeight || vh;
      const p = Math.max(0, Math.min(1, y / (heroH * 0.85)));
      hero.style.setProperty('--hero-canvas-opacity', (1 - p * 0.72).toFixed(3));
      hero.style.setProperty('--hero-canvas-scale', (1 + p * 0.035).toFixed(4));
      hero.style.setProperty('--hero-ui-opacity', Math.max(0, 1 - p * 2.4).toFixed(3));
    }

    for (const group of scrubGroups) {
      const rect = group.el.getBoundingClientRect();
      const raw = (vh * 0.92 - rect.top) / (vh * 0.5);
      const progress = Math.max(0, Math.min(1, raw));
      const total = group.spans.length;

      for (let i = 0; i < total; i++) {
        const wordStart = (i / total) * 0.78;
        const local = Math.max(0, Math.min(1, (progress - wordStart) / 0.22));
        group.spans[i].style.opacity = (0.16 + local * 0.84).toFixed(3);
      }
    }
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  initSubtleAsciiTouches();
}

export function initSubtleAsciiTouches() {
  const reduced = prefersReducedMotion();
  const seamBasePattern = '· · · - : - · · ';
  const seamActiveGlyphs = ' ·:-=+*';

  // 1. Reactive ASCII Hairline Seams (38ms quantized ticks)
  const seams = Array.from(document.querySelectorAll('.ascii-seam')).map((el) => ({
    el,
    cols: 120,
    baseChars: []
  }));

  const populateSeams = () => {
    for (const s of seams) {
      const w = s.el.clientWidth || window.innerWidth;
      const cols = Math.max(24, Math.floor(w / 8.8));
      s.cols = cols;
      s.baseChars = [];
      for (let i = 0; i < cols; i++) {
        s.baseChars.push(seamBasePattern[i % seamBasePattern.length]);
      }
      s.el.textContent = s.baseChars.join('');
    }
  };
  populateSeams();

  // 2. Site-wide Zero-Reflow ASCII Typography
  initAsciiTypography();

  if (reduced) return;

  window.addEventListener('resize', populateSeams);

  let pointerX = -9999;
  let pointerY = -9999;
  let scrollPulseUntil = 0;
  let seamRaf = null;
  let lastSeamTick = -1;

  const tickSeams = (now) => {
    seamRaf = null;
    const tick = Math.floor(now / 38);
    if (tick === lastSeamTick && now < scrollPulseUntil) {
      seamRaf = requestAnimationFrame(tickSeams);
      return;
    }
    lastSeamTick = tick;

    let keepAnimating = now < scrollPulseUntil;

    for (const s of seams) {
      const rect = s.el.getBoundingClientRect();
      const vDist = Math.abs(rect.top - pointerY);
      const nearPointer = pointerX > -5000 && vDist < 90;

      if (!nearPointer && now >= scrollPulseUntil) {
        const baseStr = s.baseChars.join('');
        if (s.el.textContent !== baseStr) {
          s.el.textContent = baseStr;
        }
        continue;
      }

      if (nearPointer) keepAnimating = true;
      const colWidth = (rect.width || 1) / s.cols;
      const out = s.baseChars.slice();

      for (let i = 0; i < s.cols; i++) {
        let energy = 0;
        if (nearPointer) {
          const cx = rect.left + i * colWidth;
          const dist = Math.hypot(cx - pointerX, rect.top - pointerY);
          if (dist < 130) {
            energy = Math.max(energy, (1 - dist / 130) * 0.9);
          }
        }
        if (now < scrollPulseUntil) {
          const remaining = (scrollPulseUntil - now) / 260;
          const wave = Math.sin(i * 0.35 + tick * 0.72);
          if (wave > 0.35) energy = Math.max(energy, remaining * 0.65);
        }

        if (energy > 0.14) {
          const idx = Math.min(
            seamActiveGlyphs.length - 1,
            Math.floor(energy * seamActiveGlyphs.length)
          );
          out[i] = seamActiveGlyphs[idx];
        }
      }
      s.el.textContent = out.join('');
    }

    if (keepAnimating) {
      seamRaf = requestAnimationFrame(tickSeams);
    }
  };

  const wakeSeams = () => {
    if (!seamRaf) seamRaf = requestAnimationFrame(tickSeams);
  };

  document.addEventListener('mousemove', (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    wakeSeams();
  }, { passive: true });

  window.addEventListener('scroll', () => {
    scrollPulseUntil = performance.now() + 260;
    wakeSeams();
  }, { passive: true });
}

export function initRevealObserver() {
  const elements = document.querySelectorAll('.reveal-up');

  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-revealed'));
    return (el) => { if (el) el.classList.add('is-revealed'); };
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.01, rootMargin: '120px 0px 120px 0px' }
  );

  elements.forEach((el) => observer.observe(el));
  return (el) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 120) {
      el.classList.add('is-revealed');
    } else {
      observer.observe(el);
    }
  };
}
