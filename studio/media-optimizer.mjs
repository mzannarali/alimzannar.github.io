import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_ROOT = path.resolve(__dirname, '..');
const CACHE_FILE = path.join(__dirname, '.media-cache.json');
const DESIGN_STUDIO_PKG = 'C:\\Users\\ali_m\\.gemini\\antigravity\\scratch\\design-studio\\package.json';

export const RASTER_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.avif']);
export const GIF_EXTS = new Set(['.gif']);
export const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.avi', '.mkv', '.m4v']);
export const SVG_EXTS = new Set(['.svg']);
export const SUPPORTED_UPLOAD_EXTS = new Set([
  ...RASTER_EXTS,
  ...GIF_EXTS,
  ...VIDEO_EXTS,
  ...SVG_EXTS
]);

const STILL_MAX_W = 2200;
const STILL_MAX_H = 1600;
const STILL_QUALITY = 84;
const STILL_SKIP_MAX_BYTES = 1200 * 1024;

const ANIM_MAX_W = 1280;
const ANIM_MAX_H = 1080;
const ANIM_QUALITY = 78;
const ANIM_SKIP_MAX_BYTES = 3500 * 1024;

const VIDEO_MAX_W = 1920;
const VIDEO_CRF = '24';
const VIDEO_SKIP_MAX_BYTES = 4 * 1024 * 1024;

let sharpPromise = null;
let ffmpegPromise = null;

async function getSharp() {
  if (!sharpPromise) {
    sharpPromise = (async () => {
      try {
        const mod = await import('sharp');
        return mod.default || mod;
      } catch {
        try {
          const req = createRequire(DESIGN_STUDIO_PKG);
          return req('sharp');
        } catch {
          return null;
        }
      }
    })();
  }
  return sharpPromise;
}

async function getFfmpegPath() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      try {
        const mod = await import('ffmpeg-static');
        if (mod?.default) return mod.default;
      } catch {
        // Fallback below
      }
      try {
        const req = createRequire(DESIGN_STUDIO_PKG);
        const bin = req('ffmpeg-static');
        if (bin) return bin;
      } catch {
        // Fallback to system PATH
      }
      return 'ffmpeg';
    })();
  }
  return ffmpegPromise;
}

function sanitizeStem(rawStem) {
  return (
    String(rawStem || '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'asset'
  );
}

async function readCache() {
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeCache(cache) {
  try {
    await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
  } catch {
    // Non-fatal if cache cannot be persisted
  }
}

function cacheKeyFor(absPath) {
  return path.relative(SITE_ROOT, absPath).replace(/\\/g, '/').toLowerCase();
}

async function convertWithPillowFallback(inputPath, outWebpPath, maxW, maxH, quality) {
  const pyScript = `
import sys
from PIL import Image, ImageOps
src, dst, mw, mh, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
with Image.open(src) as im:
    is_anim = getattr(im, "is_animated", False) and getattr(im, "n_frames", 1) > 1
    if is_anim:
        frames, durations = [], []
        for idx in range(im.n_frames):
            im.seek(idx)
            fr = im.convert("RGBA")
            fr.thumbnail((mw, mh), Image.Resampling.LANCZOS)
            frames.append(fr)
            durations.append(im.info.get("duration", 80))
        frames[0].save(dst, format="WEBP", save_all=True, append_images=frames[1:], duration=durations, loop=im.info.get("loop", 0), quality=q, method=4)
    else:
        im = ImageOps.exif_transpose(im)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        im.thumbnail((mw, mh), Image.Resampling.LANCZOS)
        im.save(dst, format="WEBP", quality=q, method=5)
`;
  await execFileAsync('python', ['-c', pyScript, inputPath, outWebpPath, String(maxW), String(maxH), String(quality)], {
    timeout: 60000
  });
}

async function replaceOriginalWithTemp(originalPath, tempPath, targetPath) {
  if (originalPath !== targetPath) {
    await fs.rm(originalPath, { force: true }).catch(() => {});
  } else {
    await fs.rm(originalPath, { force: true }).catch(() => {});
  }
  await fs.rm(targetPath, { force: true }).catch(() => {});
  await fs.rename(tempPath, targetPath);
}

/**
 * Standardizes and compresses a single image, GIF, or video in place.
 * Raster stills -> <=2200x1600 .webp (q84)
 * Animated GIFs -> <=1280x1080 animated .webp (q78)
 * Videos        -> <=1920w H.264 .mp4 (CRF 24, yuv420p, +faststart)
 */
export async function optimizeMediaFile(filePath, { force = false, cache = null } = {}) {
  const ownCache = !cache;
  const mediaCache = cache || (await readCache());

  const dir = path.dirname(filePath);
  const inputFilename = path.basename(filePath);
  const origExt = path.extname(inputFilename).toLowerCase();
  const cleanStem = sanitizeStem(path.basename(inputFilename, origExt));
  const origStat = await fs.stat(filePath);
  const originalBytes = origStat.size;

  if (!SUPPORTED_UPLOAD_EXTS.has(origExt)) {
    return {
      changed: false,
      inputFilename,
      outputFilename: inputFilename,
      outputPath: filePath,
      originalBytes,
      optimizedBytes: originalBytes,
      kind: 'unsupported'
    };
  }

  // Vector SVG: preserve vector data, ensure exact lowercase safe filename
  if (SVG_EXTS.has(origExt)) {
    const outputFilename = `${cleanStem}.svg`;
    const outputPath = path.join(dir, outputFilename);
    let changed = false;
    if (inputFilename !== outputFilename) {
      const tmpSvg = path.join(dir, `${cleanStem}.__tmp__.svg`);
      await fs.rename(filePath, tmpSvg);
      await fs.rename(tmpSvg, outputPath);
      changed = true;
    }
    return {
      changed,
      inputFilename,
      outputFilename,
      outputPath,
      originalBytes,
      optimizedBytes: originalBytes,
      kind: 'svg'
    };
  }

  // Video -> standard web H.264 MP4 (1080p cap, even dimensions, faststart)
  if (VIDEO_EXTS.has(origExt)) {
    const outputFilename = `${cleanStem}.mp4`;
    const outputPath = path.join(dir, outputFilename);
    const key = cacheKeyFor(outputPath);
    const cached = mediaCache[key];

    if (
      !force &&
      origExt === '.mp4' &&
      inputFilename === outputFilename &&
      ((cached && cached.size === originalBytes && Math.abs(cached.mtimeMs - origStat.mtimeMs) < 1500) ||
        originalBytes <= VIDEO_SKIP_MAX_BYTES)
    ) {
      mediaCache[key] = { size: originalBytes, mtimeMs: origStat.mtimeMs };
      if (ownCache) await writeCache(mediaCache);
      return {
        changed: false,
        inputFilename,
        outputFilename,
        outputPath,
        originalBytes,
        optimizedBytes: originalBytes,
        kind: 'video'
      };
    }

    const ffmpegPath = await getFfmpegPath();
    const tempMp4 = path.join(dir, `${cleanStem}.__opt__.mp4`);
    await execFileAsync(
      ffmpegPath,
      [
        '-y',
        '-i',
        filePath,
        '-vf',
        `scale='min(${VIDEO_MAX_W},iw)':-2`,
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        VIDEO_CRF,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        tempMp4
      ],
      { timeout: 180000 }
    );

    await replaceOriginalWithTemp(filePath, tempMp4, outputPath);
    const newStat = await fs.stat(outputPath);
    mediaCache[key] = { size: newStat.size, mtimeMs: newStat.mtimeMs };
    if (ownCache) await writeCache(mediaCache);

    return {
      changed: true,
      inputFilename,
      outputFilename,
      outputPath,
      originalBytes,
      optimizedBytes: newStat.size,
      kind: 'video'
    };
  }

  // Raster stills & animated GIF / WebP -> lowercase .webp
  const outputFilename = `${cleanStem}.webp`;
  const outputPath = path.join(dir, outputFilename);
  const key = cacheKeyFor(outputPath);
  const cached = mediaCache[key];

  if (
    !force &&
    origExt === '.webp' &&
    inputFilename === outputFilename &&
    cached &&
    cached.size === originalBytes &&
    Math.abs(cached.mtimeMs - origStat.mtimeMs) < 1500
  ) {
    return {
      changed: false,
      inputFilename,
      outputFilename,
      outputPath,
      originalBytes,
      optimizedBytes: originalBytes,
      kind: 'webp'
    };
  }

  const sharp = await getSharp();
  const tempWebp = path.join(dir, `${cleanStem}.__opt__.webp`);

  if (sharp) {
    const inputBuffer = await fs.readFile(filePath);
    const meta = await sharp(inputBuffer, { animated: true, limitInputPixels: false }).metadata();
    const isAnimated = (meta.pages || 1) > 1 || GIF_EXTS.has(origExt);
    const maxW = isAnimated ? ANIM_MAX_W : STILL_MAX_W;
    const maxH = isAnimated ? ANIM_MAX_H : STILL_MAX_H;
    const maxSkipBytes = isAnimated ? ANIM_SKIP_MAX_BYTES : STILL_SKIP_MAX_BYTES;

    if (
      !force &&
      origExt === '.webp' &&
      inputFilename === outputFilename &&
      (meta.width || 0) <= maxW &&
      (meta.height || 0) <= maxH &&
      originalBytes <= maxSkipBytes
    ) {
      mediaCache[key] = { size: originalBytes, mtimeMs: origStat.mtimeMs };
      if (ownCache) await writeCache(mediaCache);
      return {
        changed: false,
        inputFilename,
        outputFilename,
        outputPath,
        originalBytes,
        optimizedBytes: originalBytes,
        kind: isAnimated ? 'animated-webp' : 'webp'
      };
    }

    const pipeline = sharp(inputBuffer, { animated: isAnimated, limitInputPixels: false })
      .rotate()
      .resize({
        width: maxW,
        height: maxH,
        fit: 'inside',
        withoutEnlargement: true
      });

    if (isAnimated) {
      await pipeline.webp({ quality: ANIM_QUALITY, effort: 4 }).toFile(tempWebp);
    } else {
      await pipeline.webp({ quality: STILL_QUALITY, effort: 5 }).toFile(tempWebp);
    }

    await replaceOriginalWithTemp(filePath, tempWebp, outputPath);
    const newStat = await fs.stat(outputPath);
    mediaCache[key] = { size: newStat.size, mtimeMs: newStat.mtimeMs };
    if (ownCache) await writeCache(mediaCache);

    return {
      changed: true,
      inputFilename,
      outputFilename,
      outputPath,
      originalBytes,
      optimizedBytes: newStat.size,
      kind: isAnimated ? 'animated-webp' : 'webp'
    };
  }

  // Fallback to Python Pillow if sharp is absent
  const maxW = GIF_EXTS.has(origExt) ? ANIM_MAX_W : STILL_MAX_W;
  const maxH = GIF_EXTS.has(origExt) ? ANIM_MAX_H : STILL_MAX_H;
  const quality = GIF_EXTS.has(origExt) ? ANIM_QUALITY : STILL_QUALITY;
  await convertWithPillowFallback(filePath, tempWebp, maxW, maxH, quality);
  await replaceOriginalWithTemp(filePath, tempWebp, outputPath);
  const newStat = await fs.stat(outputPath);
  mediaCache[key] = { size: newStat.size, mtimeMs: newStat.mtimeMs };
  if (ownCache) await writeCache(mediaCache);

  return {
    changed: true,
    inputFilename,
    outputFilename,
    outputPath,
    originalBytes,
    optimizedBytes: newStat.size,
    kind: GIF_EXTS.has(origExt) ? 'animated-webp' : 'webp'
  };
}

export async function optimizeProjectMediaDir(mediaDir, { force = false, cache = null } = {}) {
  const ownCache = !cache;
  const mediaCache = cache || (await readCache());
  await fs.mkdir(mediaDir, { recursive: true });

  const entries = (await fs.readdir(mediaDir, { withFileTypes: true }))
    .filter(
      (d) =>
        d.isFile() &&
        !d.name.startsWith('.') &&
        !d.name.includes('.__opt__') &&
        !d.name.includes('.__tmp__') &&
        SUPPORTED_UPLOAD_EXTS.has(path.extname(d.name).toLowerCase())
    )
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  const results = [];
  for (const fname of entries) {
    const res = await optimizeMediaFile(path.join(mediaDir, fname), { force, cache: mediaCache });
    results.push(res);
  }

  if (ownCache) await writeCache(mediaCache);
  return results;
}

export async function optimizeAllProjects(projectsDir = path.join(SITE_ROOT, 'content', 'projects'), { force = false } = {}) {
  const mediaCache = await readCache();
  const dirs = (await fs.readdir(projectsDir, { withFileTypes: true })).filter((d) => d.isDirectory());

  const allResults = [];
  for (const dir of dirs) {
    const mediaDir = path.join(projectsDir, dir.name, 'media');
    const items = await optimizeProjectMediaDir(mediaDir, { force, cache: mediaCache });
    items.forEach((item) => allResults.push({ slug: dir.name, ...item }));
  }

  await writeCache(mediaCache);

  const changedItems = allResults.filter((r) => r.changed);
  const totalBefore = changedItems.reduce((acc, r) => acc + r.originalBytes, 0);
  const totalAfter = changedItems.reduce((acc, r) => acc + r.optimizedBytes, 0);

  return {
    scannedCount: allResults.length,
    optimizedCount: changedItems.length,
    totalBeforeBytes: totalBefore,
    totalAfterBytes: totalAfter,
    savedBytes: Math.max(0, totalBefore - totalAfter),
    items: changedItems
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const force = process.argv.includes('--force');
  const summary = await optimizeAllProjects(path.join(SITE_ROOT, 'content', 'projects'), { force });
  const fmtMb = (b) => `${(b / (1024 * 1024)).toFixed(2)} MB`;
  console.log(
    `[AMZ MEDIA] Scanned ${summary.scannedCount} files | Optimized ${summary.optimizedCount} | ${fmtMb(summary.totalBeforeBytes)} -> ${fmtMb(summary.totalAfterBytes)} (saved ${fmtMb(summary.savedBytes)})`
  );
  for (const item of summary.items) {
    console.log(
      `  ${item.slug}: ${item.inputFilename} -> ${item.outputFilename} (${Math.round(item.originalBytes / 1024)} KB -> ${Math.round(item.optimizedBytes / 1024)} KB)`
    );
  }
}
