import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SITE_ROOT = path.resolve(__dirname, '..');

const IMAGE_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.svg']);
const MOTION_EXTS = new Set(['.mp4', '.webm', '.gif']);
const ALL_MEDIA_EXTS = new Set([...IMAGE_EXTS, ...MOTION_EXTS]);

function getMediaType(relPath = '') {
  const ext = path.extname(relPath).toLowerCase();
  return ext === '.mp4' || ext === '.webm' ? 'video' : 'image';
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildAmzMarkSvg(x, y, scale = 0.2, opacity = 0.16) {
  return `
    <g transform="translate(${x}, ${y}) scale(${scale})" fill="#000000" fill-opacity="${opacity}">
      <polygon points="125 0 0 0 0 25 100 25 100 100 125 100 125 25 125 0"/>
      <polygon points="125 100 125 125 200 125 200 150 200 175 200 200 225 200 225 175 225 150 225 125 225 100 125 100"/>
      <rect y="125" width="25" height="50"/>
      <rect x="75" y="125" width="25" height="50"/>
      <rect x="100" y="175" width="25" height="25"/>
      <rect x="25" y="100" width="50" height="25"/>
      <rect x="25" y="175" width="50" height="25"/>
    </g>
  `;
}

function buildProceduralMotif(category, w, h, seed = 1) {
  const stroke = '#D2D2D2';
  const paths = [];
  const shift = (seed % 7) * 14;

  if (category === 'architecture') {
    const cx = w * 0.5;
    const baseY = h * 0.72;
    for (let level = 0; level < 8; level++) {
      const y = baseY - level * 52;
      const halfW = 190 - level * 10 + Math.sin(level * 0.6 + seed) * 18;
      const offset = Math.cos(level * 0.5 + seed) * 24;
      paths.push(`<polygon points="${cx - halfW + offset},${y} ${cx + offset},${y - 44} ${cx + halfW + offset},${y} ${cx + offset},${y + 44}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`);
    }
  } else if (category === 'facades') {
    for (let r = 1; r <= 7; r++) {
      const yBase = (h / 8) * r;
      let d = `M 120 ${yBase.toFixed(1)}`;
      for (let x = 160; x <= w - 120; x += 60) {
        const wave = Math.sin((x + shift * 5) * 0.006 + r * 0.55) * 26;
        d += ` L ${x} ${(yBase + wave).toFixed(1)}`;
      }
      paths.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`);
    }
  } else if (category === 'systems') {
    const cols = [260, 620, 980, 1340];
    for (let i = 0; i < 6; i++) {
      const y1 = 180 + i * 105;
      const y2 = 180 + ((i + (seed % 3)) % 6) * 105;
      paths.push(`<path d="M ${cols[0]} ${y1} C 440 ${y1}, 440 ${y2}, ${cols[1]} ${y2} S 800 ${y1}, ${cols[2]} ${y1} S 1160 ${y2}, ${cols[3]} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`);
      paths.push(`<circle cx="${cols[0]}" cy="${y1}" r="3.5" fill="#C8C8C8"/>`);
      paths.push(`<circle cx="${cols[3]}" cy="${y2}" r="3.5" fill="#C8C8C8"/>`);
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const x = 180 + i * 138;
      paths.push(`<path d="M ${x} 130 Q ${x + (i - 4.5) * 18} ${h * 0.55} ${x} ${h - 130}" fill="none" stroke="${stroke}" stroke-width="1.15"/>`);
    }
    for (let j = 0; j < 6; j++) {
      const y = 170 + j * 112;
      paths.push(`<path d="M 180 ${y} Q ${w * 0.5} ${y + Math.sin(j + seed) * 58} ${w - 180} ${y}" fill="none" stroke="${stroke}" stroke-width="1.15"/>`);
    }
  }
  return paths.join('');
}

function createProjectPlaceholderSvg(project) {
  const w = 1600;
  const h = 900;
  const seed = String(project.slug || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const motif = buildProceduralMotif(project.category, w, h, seed);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#F5F5F5"/>
  <g>${motif}</g>
  ${buildAmzMarkSvg(w - 120, h - 92, 0.18, 0.16)}
</svg>`;
}

async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function buildPortfolio({ quiet = false } = {}) {
  const contentDir = path.join(SITE_ROOT, 'content');
  const projectsDir = path.join(contentDir, 'projects');
  const categoriesPath = path.join(contentDir, 'categories.json');
  const placeholdersDir = path.join(SITE_ROOT, 'assets', 'placeholders');
  const compiledMediaDir = path.join(SITE_ROOT, 'assets', 'projects');

  await fs.mkdir(placeholdersDir, { recursive: true });
  await fs.mkdir(compiledMediaDir, { recursive: true });

  const categories = JSON.parse(await fs.readFile(categoriesPath, 'utf8'));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const slugEntries = await fs.readdir(projectsDir, { withFileTypes: true });
  const projects = [];

  for (const entry of slugEntries) {
    if (!entry.isDirectory()) continue;
    const slug = entry.name;
    const projDir = path.join(projectsDir, slug);
    const jsonPath = path.join(projDir, 'project.json');
    if (!(await fileExists(jsonPath))) continue;

    const proj = JSON.parse(await fs.readFile(jsonPath, 'utf8'));
    proj.slug = proj.slug || slug;
    proj.category = categoryMap.has(proj.category) ? proj.category : categories[0].id;
    proj.categoryLabel = categoryMap.get(proj.category)?.label || proj.category;
    proj.priority = Number(proj.priority) || 99;

    const mediaDropDir = path.join(projDir, 'media');
    await fs.mkdir(mediaDropDir, { recursive: true });

    const droppedFiles = (await fs.readdir(mediaDropDir, { withFileTypes: true }))
      .filter((f) => f.isFile() && ALL_MEDIA_EXTS.has(path.extname(f.name).toLowerCase()))
      .map((f) => f.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    const targetDir = path.join(compiledMediaDir, proj.slug);
    const copiedMediaPaths = [];
    if (droppedFiles.length > 0) {
      await fs.mkdir(targetDir, { recursive: true });
      const existingOutFiles = await fs.readdir(targetDir).catch(() => []);
      for (const oldFile of existingOutFiles) {
        if (!droppedFiles.includes(oldFile)) {
          await fs.rm(path.join(targetDir, oldFile), { force: true }).catch(() => {});
        }
      }
      for (const fname of droppedFiles) {
        await fs.copyFile(path.join(mediaDropDir, fname), path.join(targetDir, fname));
        copiedMediaPaths.push(`assets/projects/${proj.slug}/${fname}`);
      }
    } else if (await fileExists(targetDir)) {
      const staleFiles = await fs.readdir(targetDir).catch(() => []);
      for (const oldFile of staleFiles) {
        await fs.rm(path.join(targetDir, oldFile), { force: true }).catch(() => {});
      }
    }

    const existing = proj.existingMedia || {};
    const droppedImages = copiedMediaPaths.filter((p) => IMAGE_EXTS.has(path.extname(p).toLowerCase()));
    const droppedMotions = copiedMediaPaths.filter((p) => MOTION_EXTS.has(path.extname(p).toLowerCase()));

    const coverVideo =
      droppedMotions.find((p) => /^cover(\b|[-_.])/i.test(path.basename(p)) && /\.(mp4|webm)$/i.test(p)) ||
      (existing.cover && /\.(mp4|webm)$/i.test(existing.cover) && (await fileExists(path.join(SITE_ROOT, existing.cover)))
        ? existing.cover
        : null);

    let coverSrc =
      droppedImages.find((p) => /^cover(\b|[-_.])/i.test(path.basename(p))) ||
      droppedImages[0] ||
      null;

    if (!coverSrc && existing.cover && !/\.(mp4|webm)$/i.test(existing.cover) && (await fileExists(path.join(SITE_ROOT, existing.cover)))) {
      coverSrc = existing.cover;
    }

    let motionSrc =
      droppedMotions.find((p) => /^motion(\b|[-_.])/i.test(path.basename(p))) ||
      droppedMotions[0] ||
      null;

    if (!motionSrc && existing.motion && (await fileExists(path.join(SITE_ROOT, existing.motion)))) {
      motionSrc = existing.motion;
    }

    const gallery = [];
    for (const img of droppedImages) {
      if (!gallery.includes(img)) gallery.push(img);
    }
    if (existing.cover && !/\.(mp4|webm)$/i.test(existing.cover) && (await fileExists(path.join(SITE_ROOT, existing.cover))) && !gallery.includes(existing.cover)) {
      gallery.push(existing.cover);
    }
    if (Array.isArray(existing.gallery)) {
      for (const g of existing.gallery) {
        if ((await fileExists(path.join(SITE_ROOT, g))) && !gallery.includes(g)) {
          gallery.push(g);
        }
      }
    }

    if (!coverSrc && gallery.length > 0) {
      coverSrc = gallery.find((g) => !/\.(mp4|webm)$/i.test(g)) || gallery[0];
    }

    const hasRealMedia = Boolean(coverSrc || coverVideo || motionSrc || gallery.length > 0 || copiedMediaPaths.length > 0);
    const placeholderRel = `assets/placeholders/${proj.slug}-plate.svg`;

    await fs.writeFile(
      path.join(SITE_ROOT, placeholderRel),
      createProjectPlaceholderSvg(proj),
      'utf8'
    );

    const finalCover = coverSrc || (motionSrc && motionSrc.endsWith('.gif') ? motionSrc : placeholderRel);
    const finalGallery = gallery.length > 0 ? gallery : [placeholderRel];

    const mediaItems = [];
    const seenSrcs = new Set();
    const droppedSourceBySrc = new Map(copiedMediaPaths.map((p, i) => [p, droppedFiles[i]]));

    const pushMediaItem = (relPath) => {
      if (!relPath || seenSrcs.has(relPath)) return;
      seenSrcs.add(relPath);
      const item = {
        type: getMediaType(relPath),
        src: relPath
      };
      if (droppedSourceBySrc.has(relPath)) {
        item.sourceFile = droppedSourceBySrc.get(relPath);
      }
      mediaItems.push(item);
    };

    if (hasRealMedia) {
      if (coverVideo) {
        pushMediaItem(coverVideo);
      } else if (finalCover && finalCover !== placeholderRel) {
        pushMediaItem(finalCover);
      }

      for (const p of copiedMediaPaths) {
        pushMediaItem(p);
      }
      if (existing.cover && (await fileExists(path.join(SITE_ROOT, existing.cover)))) {
        pushMediaItem(existing.cover);
      }
      if (Array.isArray(existing.gallery)) {
        for (const g of existing.gallery) {
          if (await fileExists(path.join(SITE_ROOT, g))) {
            pushMediaItem(g);
          }
        }
      }
      if (existing.motion && (await fileExists(path.join(SITE_ROOT, existing.motion)))) {
        pushMediaItem(existing.motion);
      }
    } else {
      pushMediaItem(placeholderRel);
    }

    projects.push({
      ...proj,
      coverSrc: finalCover,
      motionSrc: motionSrc || '',
      gallery: finalGallery,
      mediaItems,
      droppedFiles,
      placeholderSrc: placeholderRel,
      hasRealMedia
    });
  }

  projects.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));

  const sourcesCount = {
    ALL: projects.length,
    BAD: projects.filter((p) => p.source === 'BAD').length,
    ITECH: projects.filter((p) => p.source === 'ITECH').length,
    PERSONAL: projects.filter((p) => p.source === 'PERSONAL').length
  };

  const today = new Date().toISOString().slice(0, 10);
  const db = {
    meta: {
      brand: 'AMZ',
      owner: 'Ali Mzannar',
      generatedAt: new Date().toISOString(),
      categoryCount: categories.length,
      projectCount: projects.length,
      realMediaCount: projects.filter((p) => p.hasRealMedia).length,
      sourcesCount
    },
    categories,
    projects
  };

  await fs.writeFile(path.join(SITE_ROOT, 'portfolio-db.json'), JSON.stringify(db, null, 2), 'utf8');

  const sitemapUrls = [
    { loc: 'https://alimzannar.com/', priority: '1.00' },
    ...projects.map((p) => ({
      loc: `https://alimzannar.com/projects/project.html?slug=${encodeURIComponent(p.slug)}`,
      priority: '0.80'
    }))
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  await fs.writeFile(path.join(SITE_ROOT, 'sitemap.xml'), sitemapXml, 'utf8');

  if (!quiet) {
    console.log(`[AMZ BUILD] Categories: ${categories.length} | Projects: ${projects.length} | Real Media: ${db.meta.realMediaCount}/${projects.length}`);
  }

  return db;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  buildPortfolio().catch((err) => {
    console.error('[AMZ BUILD ERROR]', err);
    process.exit(1);
  });
}
