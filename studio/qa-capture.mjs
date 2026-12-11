import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_ROOT, buildPortfolio } from './build-portfolio.mjs';
import { createStudioServer } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:\\Users\\ali_m\\.gemini\\antigravity\\scratch\\design-studio\\node_modules\\playwright');

const OUT_DIR = process.env.QA_OUT_DIR ||
  'C:\\Users\\ali_m\\.gemini\\antigravity\\brain\\c22087d7-6207-4d64-8323-a69af0213345\\preview';

async function auditRoute(page, baseUrl, routePath, {
  waitForSelector,
  clickSelector,
  hoverSelector,
  scrollY,
  scrollToSelector,
  movePointer,
  screenshotName,
  viewport
}) {
  if (viewport) await page.setViewportSize(viewport);
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  const onConsole = (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  };
  const onPageError = (err) => pageErrors.push(err.message);
  const onResponse = (res) => {
    if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);

  await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'networkidle' });
  if (waitForSelector) {
    await page.waitForSelector(waitForSelector, { state: 'attached', timeout: 10000 });
  }
  await page.waitForTimeout(450);

  if (movePointer) {
    await page.mouse.move(movePointer.fromX, movePointer.fromY);
    await page.mouse.move(movePointer.toX, movePointer.toY, { steps: 18 });
    await page.waitForTimeout(750);
  }

  if (typeof scrollY === 'number') {
    await page.evaluate((y) => window.scrollTo(0, y), scrollY);
    await page.waitForTimeout(550);
  }

  if (clickSelector) {
    const target = page.locator(clickSelector).first();
    await target.scrollIntoViewIfNeeded();
    await target.click();
    await page.waitForTimeout(450);
  }

  if (scrollToSelector) {
    await page.evaluate((sel) => {
      document.querySelector(sel)?.scrollIntoView({ behavior: 'instant' });
    }, scrollToSelector);
    await page.waitForTimeout(550);
  }

  if (hoverSelector) {
    const target = page.locator(hoverSelector).first();
    await target.scrollIntoViewIfNeeded();
    await target.hover();
    await page.waitForTimeout(600);
  }

  const checks = await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => img.hasAttribute('src'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
              setTimeout(resolve, 4000);
            })
      )
    );
    const broken = imgs
      .filter((img) => {
        const style = window.getComputedStyle(img);
        if (style.display === 'none') return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src'));

    const overflow = document.documentElement.scrollWidth > window.innerWidth;
    const navOpacity = document.querySelector('.site-nav')
      ? Number(window.getComputedStyle(document.querySelector('.site-nav')).opacity)
      : null;

    return {
      imgCount: imgs.length,
      brokenImages: broken,
      overflow,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      navOpacity
    };
  });

  if (screenshotName) {
    await page.screenshot({ path: path.join(OUT_DIR, screenshotName), fullPage: false });
  }

  page.off('console', onConsole);
  page.off('pageerror', onPageError);
  page.off('response', onResponse);

  return {
    route: routePath,
    screenshotName,
    consoleErrors,
    pageErrors,
    failedRequests,
    ...checks
  };
}

async function run() {
  // Verify Git-tracked files match Linux case-sensitive expectations for GitHub Pages
  const gitTracked = execFileSync('git', ['ls-files'], { cwd: SITE_ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const caseViolations = gitTracked.filter((f) => {
    const ext = path.extname(f);
    if (!['.html', '.css', '.js', '.mjs', '.json', '.xml'].includes(ext.toLowerCase()) && path.basename(f).toLowerCase() !== '.gitignore') {
      return false;
    }
    return f !== f.toLowerCase();
  });
  if (caseViolations.length > 0 || !gitTracked.includes('projects/project.html') || !gitTracked.includes('index.html')) {
    throw new Error(`Git case-sensitivity check failed: ${JSON.stringify({ caseViolations, hasSubpage: gitTracked.includes('projects/project.html') })}`);
  }
  console.log('[QA GIT CASE] Verified lowercase index.html, projects/project.html, .gitignore, CSS/JS/JSON/XML');

  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });
  await buildPortfolio({ quiet: true });

  const server = createStudioServer();
  await new Promise((resolve) => server.listen(4179, '127.0.0.1', resolve));
  const baseUrl = 'http://127.0.0.1:4179';

  let browser;
  const launchOpts = {
    headless: true,
    args: ['--disable-gpu', '--disable-dev-shm-usage']
  };
  try {
    browser = await chromium.launch({ ...launchOpts, channel: 'chrome' });
  } catch {
    browser = await chromium.launch({ ...launchOpts, channel: 'msedge' });
  }

  const results = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1.5
    });
    const page = await context.newPage();

    // 1: Kinetic ASCII landing at scrollY = 0
    results.push(await auditRoute(page, baseUrl, '/', {
      waitForSelector: '.matrix-card',
      movePointer: { fromX: 380, fromY: 320, toX: 880, toY: 460 },
      screenshotName: '01_landing_ascii.png',
      viewport: { width: 1440, height: 900 }
    }));

    // Verify progressive scroll batching: 9 initial cards -> 15+ after scrolling to sentinel
    const initialCount = await page.locator('.matrix-card').count();
    await page.evaluate(() => {
      document.querySelector('#works-sentinel')?.scrollIntoView({ behavior: 'instant' });
    });
    await page.waitForTimeout(550);
    const expandedCount = await page.locator('.matrix-card').count();
    console.log(`[QA PROGRESSIVE SCROLL] initial=${initialCount} afterScroll=${expandedCount}`);
    if (initialCount !== 9 || expandedCount <= 9) {
      throw new Error(`Progressive scroll mismatch: initial=${initialCount}, expanded=${expandedCount}`);
    }

    // 2: Grid default view + single-word categories + same-discipline color constellation hover
    results.push(await auditRoute(page, baseUrl, '/', {
      waitForSelector: '.matrix-card',
      scrollToSelector: '#works',
      hoverSelector: '.matrix-card:first-child',
      screenshotName: '02_grid_same_discipline_hover.png',
      viewport: { width: 1440, height: 900 }
    }));

    const constellation = await page.evaluate(() => {
      const c1 = document.querySelector('.matrix-card:nth-child(1)'); // research
      const c2 = document.querySelector('.matrix-card:nth-child(2)'); // architecture
      const c3 = document.querySelector('.matrix-card:nth-child(3)'); // research
      const f1 = getComputedStyle(c1.querySelector('.matrix-media img')).filter;
      const o1 = Number(getComputedStyle(c1.querySelector('.matrix-center-overlay')).opacity);
      const f3 = getComputedStyle(c3.querySelector('.matrix-media img')).filter;
      const o3 = Number(getComputedStyle(c3.querySelector('.matrix-center-overlay')).opacity);
      const op2 = Number(getComputedStyle(c2).opacity);
      const c3Same = c3.classList.contains('is-same-discipline');
      const c2Other = c2.classList.contains('is-other-discipline');
      return { f1, o1, f3, o3, op2, c3Same, c2Other };
    });
    console.log('[QA CONSTELLATION]', JSON.stringify(constellation));
    if (!constellation.c3Same || !constellation.c2Other || constellation.o1 < 0.9 || constellation.o3 > 0.05 || constellation.op2 > 0.6) {
      throw new Error(`Constellation hover check failed: ${JSON.stringify(constellation)}`);
    }

    // Verify zero-reflow ASCII cells on homepage (.bio-statement, .works-title, .matrix-center-title)
    const homeAsciiCheck = await page.evaluate(() => ({
      bioCells: document.querySelectorAll('.bio-statement .ascii-cell').length,
      worksTitleCells: document.querySelectorAll('.works-title .ascii-cell').length,
      cardTitleCells: document.querySelectorAll('.matrix-center-title .ascii-cell').length
    }));
    console.log('[QA HOME ASCII]', JSON.stringify(homeAsciiCheck));
    if (!homeAsciiCheck.bioCells || !homeAsciiCheck.worksTitleCells || !homeAsciiCheck.cardTitleCells) {
      throw new Error(`Missing homepage .ascii-cell wrappers: ${JSON.stringify(homeAsciiCheck)}`);
    }

    // 3: 4-column Index view with clean project names + zero-reflow hover check
    results.push(await auditRoute(page, baseUrl, '/', {
      waitForSelector: '.matrix-card',
      clickSelector: 'button[data-view="index"]',
      scrollToSelector: '#works',
      screenshotName: '03_index_four_columns.png',
      viewport: { width: 1440, height: 900 }
    }));

    // Zero-reflow width stability & settled glyphs on Index .track-title
    const firstTrackTitle = page.locator('.track-wrapper:first-child .track-title');
    await firstTrackTitle.scrollIntoViewIfNeeded();
    await page.locator('.track-wrapper:first-child').hover();
    await page.waitForTimeout(90);
    const trackHoverWidth = await firstTrackTitle.evaluate((el) => el.getBoundingClientRect().width);
    await page.waitForTimeout(700);
    const trackSettled = await firstTrackTitle.evaluate((el) => ({
      cells: el.querySelectorAll('.ascii-cell').length,
      width: el.getBoundingClientRect().width,
      nonEmptyGlyphs: Array.from(el.querySelectorAll('.ascii-glyph')).filter((g) => g.textContent !== '').length
    }));
    console.log('[QA INDEX ASCII]', JSON.stringify({ trackHoverWidth, ...trackSettled }));
    if (!trackSettled.cells || Math.abs(trackHoverWidth - trackSettled.width) >= 0.5 || trackSettled.nonEmptyGlyphs > 0) {
      throw new Error(`Index title zero-reflow/settle failed: hoverW=${trackHoverWidth}, ${JSON.stringify(trackSettled)}`);
    }

    // 4: Scrollable Editorial Case-Study Page — Mid-wave + Big Cover + Seamless 2-up Grid + Lightbox
    results.push(await auditRoute(page, baseUrl, '/projects/project.html?slug=structural-shell-playground', {
      waitForSelector: '.case-cover-plate',
      scrollToSelector: '#case-media-stack',
      screenshotName: '04_case_study_page.png',
      viewport: { width: 1440, height: 900 }
    }));

    // Assert Big Cover + Seamless 2-up Grid
    const caseMediaCheck = await page.evaluate(() => {
      const coverCount = document.querySelectorAll('.case-cover-plate').length;
      const grid = document.querySelector('.case-seamless-grid');
      const cellCount = grid ? grid.querySelectorAll('.case-grid-cell').length : 0;
      const gap = grid ? getComputedStyle(grid).gap : null;
      return { coverCount, cellCount, gap };
    });
    console.log('[QA CASE MEDIA]', JSON.stringify(caseMediaCheck));
    if (caseMediaCheck.coverCount !== 1 || caseMediaCheck.cellCount !== 2 || (caseMediaCheck.gap !== '0px' && caseMediaCheck.gap !== '0px 0px')) {
      throw new Error(`Case study seamless grid assertion failed: ${JSON.stringify(caseMediaCheck)}`);
    }

    // Capture Mid-Wave ASCII screenshot on #case-title & verify zero-reflow + settle
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.hover('#case-title');
    await page.waitForTimeout(110);
    const waveState = await page.evaluate(() => ({
      width: document.getElementById('case-title').getBoundingClientRect().width,
      glitching: document.querySelectorAll('#case-title .ascii-cell.is-glitching').length,
      cells: document.querySelectorAll('#case-title .ascii-cell').length
    }));
    await page.screenshot({ path: path.join(OUT_DIR, '04b_case_study_ascii_wave.png'), fullPage: false });
    await page.waitForTimeout(700);
    const settledCaseTitle = await page.evaluate(() => ({
      width: document.getElementById('case-title').getBoundingClientRect().width,
      nonEmptyGlyphs: Array.from(document.querySelectorAll('#case-title .ascii-glyph')).filter((g) => g.textContent !== '').length,
      nextAnchorCells: document.querySelectorAll('#case-next-anchor .ascii-cell').length
    }));
    console.log('[QA CASE ASCII]', JSON.stringify({ waveState, settledCaseTitle }));
    if (!waveState.cells || waveState.glitching <= 0 || Math.abs(waveState.width - settledCaseTitle.width) >= 0.5 || settledCaseTitle.nonEmptyGlyphs > 0 || !settledCaseTitle.nextAnchorCells) {
      throw new Error(`Case title ASCII wave assertion failed: wave=${JSON.stringify(waveState)}, settled=${JSON.stringify(settledCaseTitle)}`);
    }

    // Open Multi-Media Lightbox, advance with ArrowRight, capture, close with Esc
    await page.locator('.case-grid-cell').first().scrollIntoViewIfNeeded();
    await page.locator('.case-grid-cell').first().click();
    await page.waitForTimeout(350);
    const lbActive = await page.locator('#lightbox').evaluate((el) => el.classList.contains('is-active'));
    if (!lbActive) throw new Error('Lightbox did not activate on grid cell click');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(350);
    const lbCounter = await page.locator('#lightbox-counter').textContent();
    await page.screenshot({ path: path.join(OUT_DIR, '04c_case_study_lightbox.png'), fullPage: false });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    const lbClosed = await page.locator('#lightbox').evaluate((el) => !el.classList.contains('is-active'));
    console.log('[QA LIGHTBOX]', JSON.stringify({ lbActive, lbCounter, lbClosed }));
    if (!lbClosed) throw new Error('Lightbox did not close on Escape');

    // 4d: Verify optimized WebP case study route & test live PNG -> WebP upload compression
    const gabonDbCheck = await page.evaluate(async () => {
      const res = await fetch('/portfolio-db.json');
      const db = await res.json();
      const gabon = db.projects.find((p) => p.slug === 'tower-of-gabon-ai');
      return {
        count: gabon?.mediaItems?.length || 0,
        allWebp: Boolean(gabon?.mediaItems?.length && gabon.mediaItems.every((m) => m.src.endsWith('.webp')))
      };
    });
    console.log('[QA GABON WEBP]', JSON.stringify(gabonDbCheck));
    if (gabonDbCheck.count !== 5 || !gabonDbCheck.allWebp) {
      throw new Error(`Expected 5 optimized .webp items on tower-of-gabon-ai: ${JSON.stringify(gabonDbCheck)}`);
    }

    results.push(await auditRoute(page, baseUrl, '/projects/project.html?slug=tower-of-gabon-ai', {
      waitForSelector: '.case-cover-plate',
      screenshotName: '04d_case_study_gabon_webp.png',
      viewport: { width: 1440, height: 900 }
    }));

    // Live upload PNG -> WebP compression test + immediate cleanup
    const sharp = require('C:\\Users\\ali_m\\.gemini\\antigravity\\scratch\\design-studio\\node_modules\\sharp');
    const bigPng = await sharp({
      create: { width: 2800, height: 1800, channels: 3, background: { r: 220, g: 220, b: 220 } }
    }).png({ compressionLevel: 0 }).toBuffer();
    const uploadRes = await fetch(`${baseUrl}/api/upload?slug=tower-of-gabon-ai&filename=qa-temp-upload.png`, {
      method: 'POST',
      body: bigPng
    });
    const uploadJson = await uploadRes.json();
    console.log('[QA UPLOAD COMPRESS]', JSON.stringify({
      ok: uploadJson.ok,
      filename: uploadJson.filename,
      originalBytes: uploadJson.originalBytes,
      optimizedBytes: uploadJson.optimizedBytes
    }));
    await fetch(`${baseUrl}/api/media?slug=tower-of-gabon-ai&filename=${encodeURIComponent(uploadJson.filename)}`, {
      method: 'DELETE'
    });
    if (!uploadJson.ok || uploadJson.filename !== 'qa-temp-upload.webp' || uploadJson.optimizedBytes >= uploadJson.originalBytes) {
      throw new Error(`Live upload compression failed: ${JSON.stringify(uploadJson)}`);
    }

    // 5: Studio Manager with 4 categories, 22 projects, and Sub-Page Multi-Media Gallery dropzone
    results.push(await auditRoute(page, baseUrl, '/studio/uploader.html', {
      waitForSelector: '.project-item',
      screenshotName: '05_studio_uploader.png',
      viewport: { width: 1440, height: 900 }
    }));

    // 6: Mobile Grid check (390x844)
    results.push(await auditRoute(page, baseUrl, '/', {
      waitForSelector: '.matrix-card',
      scrollToSelector: '#works',
      screenshotName: '06_mobile_grid.png',
      viewport: { width: 390, height: 844 }
    }));

    let hasFailure = false;
    for (const r of results) {
      const ok =
        r.consoleErrors.length === 0 &&
        r.pageErrors.length === 0 &&
        r.failedRequests.length === 0 &&
        r.brokenImages.length === 0 &&
        !r.overflow;
      if (!ok) hasFailure = true;
      console.log(`[QA ${ok ? 'PASS' : 'FAIL'}] ${r.screenshotName} | navOpacity=${r.navOpacity} broken=${r.brokenImages.length} overflow=${r.overflow} consoleErr=${r.consoleErrors.length} httpErr=${r.failedRequests.length}`);
      if (!ok) console.log(JSON.stringify(r, null, 2));
    }

    if (hasFailure) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('[QA FATAL]', err);
  process.exit(1);
});
