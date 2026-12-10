/* ==========================================================================
   AMZ KINETIC ASCII HERO FIELD (<canvas id="bg-wave">)
   - Pure #000000 ink on #FFFFFF ground
   - Hookean spring-displaced glyph lattice around centered am-logo.svg
   - HiDPI scaled (max 2x), cached rect, auto-paused offscreen, reduced-motion safe
   ========================================================================== */

import { prefersReducedMotion } from './core.js';

export function createHeroField({ canvasId = 'bg-wave', logoSrc = 'assets/logo/am-logo.svg' } = {}) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const hero = canvas.parentElement;
  const offscreen = document.createElement('canvas');
  const octx = offscreen.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let heroRect = { left: 0, top: 0 };
  let offscreenData = null;
  let cells = [];
  let rafId = null;
  let isVisible = true;

  let rawX = -9999;
  let rawY = -9999;
  let smoothX = 0;
  let smoothY = 0;
  let prevSmoothX = 0;
  let prevSmoothY = 0;
  let pointerActive = false;

  const spacing = 18;
  const ASCII_CHARS = ' .:-=+*#%@01/+';

  const logoImg = new Image();
  let logoLoaded = false;
  logoImg.onload = () => {
    logoLoaded = true;
    renderOffscreen();
    if (prefersReducedMotion()) drawFrame(0);
  };
  logoImg.src = logoSrc;

  function cacheRect() {
    heroRect = canvas.getBoundingClientRect();
  }

  function renderOffscreen() {
    if (!width || !height) return;
    offscreen.width = width;
    offscreen.height = height;
    octx.clearRect(0, 0, width, height);
    if (!logoLoaded) return;

    const imgW = logoImg.naturalWidth || 225;
    const imgH = logoImg.naturalHeight || 200;
    const scale = Math.min(width * 0.44, height * 0.56) / Math.max(imgW, imgH);
    const w = imgW * scale;
    const h = imgH * scale;
    const dx = (width - w) / 2;
    const dy = (height - h) / 2;

    octx.shadowColor = '#FFFFFF';
    octx.shadowBlur = 10;
    octx.drawImage(logoImg, dx, dy, w, h);
    octx.shadowBlur = 0;
    octx.drawImage(logoImg, dx, dy, w, h);

    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, width, height);
    octx.globalCompositeOperation = 'source-over';

    offscreenData = octx.getImageData(0, 0, width, height).data;
  }

  function logoLumAt(x, y) {
    if (!offscreenData) return 0;
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return 0;
    return offscreenData[(iy * width + ix) * 4] / 255;
  }

  function initGrid() {
    width = hero.clientWidth;
    height = hero.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!pointerActive) {
      smoothX = width * 0.5;
      smoothY = height * 0.5;
      prevSmoothX = smoothX;
      prevSmoothY = smoothY;
    }

    cells = [];
    const cols = Math.floor(width / spacing);
    const rows = Math.floor(height / spacing);
    const ox = (width - cols * spacing) / 2;
    const oy = (height - rows * spacing) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const gx = ox + c * spacing + spacing / 2;
        const gy = oy + r * spacing + spacing / 2;
        cells.push({ gx, gy, x: gx, y: gy, vx: 0, vy: 0 });
      }
    }

    cacheRect();
    renderOffscreen();
  }

  function updatePointer(t) {
    prevSmoothX = smoothX;
    prevSmoothY = smoothY;

    if (pointerActive) {
      const lx = rawX - heroRect.left;
      const ly = rawY - heroRect.top;
      smoothX += (lx - smoothX) * 0.085;
      smoothY += (ly - smoothY) * 0.085;
    } else {
      const idleX = width * 0.5 + Math.cos(t * 0.9) * width * 0.12;
      const idleY = height * 0.5 + Math.sin(t * 1.3) * height * 0.08;
      smoothX += (idleX - smoothX) * 0.03;
      smoothY += (idleY - smoothY) * 0.03;
    }
  }

  function drawFrame(now) {
    const t = (Number.isFinite(now) ? now : 0) * 0.001;
    updatePointer(t);

    ctx.clearRect(0, 0, width, height);
    ctx.font = '700 13px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const radius = 190;
    const pvx = smoothX - prevSmoothX;
    const pvy = smoothY - prevSmoothY;

    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const dx = c.x - smoothX;
      const dy = c.y - smoothY;
      const dist = Math.hypot(dx, dy) || 1;

      if (dist < radius) {
        const push = Math.pow(1 - dist / radius, 1.5);
        c.vx += (dx / dist) * push * 3.6 + pvx * push * 0.18;
        c.vy += (dy / dist) * push * 3.6 + pvy * push * 0.18;
      }

      // Hookean return spring
      c.vx += (c.gx - c.x) * 0.085;
      c.vy += (c.gy - c.y) * 0.085;
      c.vx *= 0.82;
      c.vy *= 0.82;
      c.x += c.vx;
      c.y += c.vy;

      const disp = Math.hypot(c.x - c.gx, c.y - c.gy);
      const wave = (Math.sin(c.gx * 0.004 + t * 1.4) + Math.cos(c.gy * 0.004 - t)) * 0.25 + 0.5;
      const lum = logoLumAt(c.gx, c.gy);
      const kinetic = Math.min(1, disp / 26);

      const density = Math.max(0, Math.min(0.99, wave * 0.3 + kinetic * 0.85 + lum * 0.88));
      const alpha = Math.min(0.94, 0.07 + wave * 0.08 + kinetic * 0.62 + lum * 0.78);
      const ch = ASCII_CHARS[Math.floor(density * (ASCII_CHARS.length - 0.01))];

      ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(2)})`;
      ctx.fillText(ch, c.x, c.y);
    }
  }

  function loop(now) {
    if (!isVisible || document.hidden || prefersReducedMotion()) {
      rafId = null;
      return;
    }
    drawFrame(now);
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (prefersReducedMotion()) {
      drawFrame(0);
      return;
    }
    if (!rafId && isVisible && !document.hidden) {
      rafId = requestAnimationFrame(loop);
    }
  }

  initGrid();
  start();

  window.addEventListener('resize', () => {
    initGrid();
    if (prefersReducedMotion()) drawFrame(0);
  });
  window.addEventListener('scroll', cacheRect, { passive: true });
  document.addEventListener('mousemove', (e) => {
    pointerActive = true;
    rawX = e.clientX;
    rawY = e.clientY;
  }, { passive: true });
  document.addEventListener('mouseleave', () => {
    pointerActive = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) start();
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) start();
    }, { threshold: 0.02 });
    io.observe(hero);
  }
}
