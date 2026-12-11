import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_ROOT, buildPortfolio } from './build-portfolio.mjs';
import {
  SUPPORTED_UPLOAD_EXTS,
  optimizeMediaFile,
  optimizeAllProjects
} from './media-optimizer.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

const ALLOWED_UPLOAD_EXTS = SUPPORTED_UPLOAD_EXTS;
const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;

function sanitizeSlug(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned || cleaned.includes('..')) {
    throw new Error('Invalid project slug.');
  }
  return cleaned;
}

function sanitizeFilename(raw) {
  const base = path.basename(String(raw || '').trim());
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
    throw new Error(`Unsupported file type "${ext}". Allowed: ${Array.from(ALLOWED_UPLOAD_EXTS).join(', ')}`);
  }
  const stem = path.basename(base, ext).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'asset';
  return `${stem}${ext}`;
}

async function hasExactCasePath(rootDir, targetAbsPath) {
  const rel = path.relative(rootDir, targetAbsPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const segments = rel.split(path.sep).filter(Boolean);
  let curr = rootDir;
  for (const seg of segments) {
    const entries = await fs.readdir(curr).catch(() => null);
    if (!entries || !entries.includes(seg)) return false;
    curr = path.join(curr, seg);
  }
  return true;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

async function readRequestBuffer(req, maxBytes = MAX_UPLOAD_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error(`Payload exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit.`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createStudioServer() {
  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);

      // API routes
      if (pathname === '/api/projects' && req.method === 'GET') {
        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, db);
      }

      if (pathname === '/api/build' && req.method === 'POST') {
        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, { ok: true, meta: db.meta });
      }

      if (pathname === '/api/projects' && req.method === 'POST') {
        const buf = await readRequestBuffer(req, 1024 * 1024);
        const payload = JSON.parse(buf.toString('utf8'));
        const slug = sanitizeSlug(payload.slug || payload.title);
        const projDir = path.join(SITE_ROOT, 'content', 'projects', slug);
        const mediaDir = path.join(projDir, 'media');
        await fs.mkdir(mediaDir, { recursive: true });

        const cleanProject = {
          slug,
          category: String(payload.category || 'architecture'),
          trackId: String(payload.trackId || ''),
          priority: Number(payload.priority) || 99,
          title: String(payload.title || slug).trim(),
          subtitle: String(payload.subtitle || '').trim(),
          source: ['BAD', 'ITECH', 'PERSONAL'].includes(payload.source) ? payload.source : 'PERSONAL',
          year: String(payload.year || new Date().getFullYear()).trim(),
          location: String(payload.location || 'Stuttgart').trim(),
          role: String(payload.role || 'Computational Designer').trim(),
          team: String(payload.team || 'Ali Mzannar').trim(),
          software: Array.isArray(payload.software)
            ? payload.software.map((s) => String(s).trim()).filter(Boolean)
            : String(payload.software || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
          description: String(payload.description || '').trim(),
          challenge: String(payload.challenge || '').trim(),
          methodology: String(payload.methodology || '').trim(),
          projectLogos: Array.isArray(payload.projectLogos) ? payload.projectLogos : [],
          existingMedia: payload.existingMedia && typeof payload.existingMedia === 'object' ? payload.existingMedia : {},
          suggestedMedia: Array.isArray(payload.suggestedMedia) ? payload.suggestedMedia : []
        };

        await fs.writeFile(path.join(projDir, 'project.json'), JSON.stringify(cleanProject, null, 2), 'utf8');
        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, { ok: true, slug, meta: db.meta });
      }

      if (pathname === '/api/optimize-all' && req.method === 'POST') {
        const force = reqUrl.searchParams.get('force') === '1';
        const summary = await optimizeAllProjects(path.join(SITE_ROOT, 'content', 'projects'), { force });
        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, { ok: true, summary, meta: db.meta });
      }

      if (pathname === '/api/upload' && req.method === 'POST') {
        const slug = sanitizeSlug(reqUrl.searchParams.get('slug'));
        const filename = sanitizeFilename(reqUrl.searchParams.get('filename'));
        const projJsonPath = path.join(SITE_ROOT, 'content', 'projects', slug, 'project.json');
        await fs.access(projJsonPath);

        const mediaDir = path.join(SITE_ROOT, 'content', 'projects', slug, 'media');
        await fs.mkdir(mediaDir, { recursive: true });
        const rawTarget = path.join(mediaDir, filename);
        const buffer = await readRequestBuffer(req, MAX_UPLOAD_BYTES);
        await fs.writeFile(rawTarget, buffer);

        const opt = await optimizeMediaFile(rawTarget, { force: true });
        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, {
          ok: true,
          slug,
          filename: opt.outputFilename,
          originalBytes: opt.originalBytes,
          optimizedBytes: opt.optimizedBytes,
          kind: opt.kind,
          savedTo: `content/projects/${slug}/media/${opt.outputFilename}`,
          meta: db.meta
        });
      }

      if (pathname === '/api/media' && req.method === 'DELETE') {
        const slug = sanitizeSlug(reqUrl.searchParams.get('slug'));
        const filename = sanitizeFilename(reqUrl.searchParams.get('filename'));
        const mediaPath = path.join(SITE_ROOT, 'content', 'projects', slug, 'media', filename);
        const compiledPath = path.join(SITE_ROOT, 'assets', 'projects', slug, filename);

        await fs.rm(mediaPath, { force: true });
        await fs.rm(compiledPath, { force: true });

        const db = await buildPortfolio({ quiet: true });
        return sendJson(res, 200, { ok: true, slug, filename, meta: db.meta });
      }

      // Static file server
      let relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolved = path.resolve(SITE_ROOT, relPath);
      if (!resolved.startsWith(SITE_ROOT)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      let target = resolved;
      const stat = await fs.stat(target).catch(() => null);
      if (stat && stat.isDirectory()) {
        target = path.join(target, 'index.html');
      }

      const fileStat = await fs.stat(target).catch(() => null);
      if (!fileStat || !fileStat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(`Not found: ${pathname}`);
      }

      if (!(await hasExactCasePath(SITE_ROOT, target))) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(`Case mismatch (GitHub Pages would 404): ${pathname}`);
      }

      const ext = path.extname(target).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const data = await fs.readFile(target);
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-store'
      });
      res.end(data);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('server.mjs')) {
  const port = Number(process.env.PORT || 4173);
  await buildPortfolio();
  const server = createStudioServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`\n[AMZ STUDIO SERVER] Running at:`);
    console.log(`  Portfolio Preview : http://127.0.0.1:${port}/`);
    console.log(`  Studio Uploader   : http://127.0.0.1:${port}/studio/uploader.html\n`);
  });
}
