# Ali Mzannar Portfolio System

Static website for `alimzannar.com`. Projects live in individual folders under `content/projects/` and compile into `portfolio-db.json` and `sitemap.xml` with zero external runtime dependencies.

## 1. Quick Start

Run the local server from `alimzannar.github.io`:

```powershell
cd d:\11_Website\alimzannar.github.io
npm run studio
```

Open either URL in your browser:
- Website preview: `http://127.0.0.1:4173/`
- Studio Manager (upload and edit projects): `http://127.0.0.1:4173/studio/uploader.html`

Press `Ctrl + C` in the terminal to stop the server when finished.

## 2. How to Add or Update a Project

### Option A: Drag-and-Drop in the Studio Manager
1. Start `npm run studio` and open `http://127.0.0.1:4173/studio/uploader.html`.
2. Filter by `All`, `BAD`, `ITECH`, `Personal`, or `Needs Media`.
3. Click an existing project on the left (or click `+ New Project` in the top bar).
4. Drag and drop any image (`.jpg`, `.png`, `.webp`, `.tiff`, `.bmp`, `.avif`), animated `.gif`, or video (`.mp4`, `.mov`, `.webm`, `.mkv`) onto a slot or the **Sub-Page Gallery** dropzone.
   - Images resize inside `2200×1600` and convert automatically to `.webp`.
   - Animated GIFs resize inside `1280×1080` and convert automatically to animated `.webp`.
   - Videos transcode automatically to `1080p` H.264 `.mp4`.
   - Compressed files save directly into `content/projects/<slug>/media/` and the database rebuilds automatically.
   - Additional media items appear in a clickable borderless seamless grid directly underneath the large cover image on the project page.
5. Edit the title, category, priority order, origin (`BAD`, `ITECH`, or `PERSONAL`), year, tools, credits, or notes, then click `Save & Rebuild`.

### Option B: Edit Folders Directly
1. Create a lowercase kebab-case folder:
   `content/projects/my-new-project/media/`
2. Drop your raw images, GIFs, or videos inside `media/`:
   - Name your main lead still or video `cover.*` (e.g. `cover.png`, `cover.jpg`, or `cover.mov`). It converts automatically to `cover.webp` (or `cover.mp4`) and shows on the homepage grid card plus the large top cover plate on the sub-page.
   - Name your optional homepage hover animation `motion.*` (`motion.mp4`, `motion.mov`, or `motion.gif`).
   - Drop any number of extra stills, GIFs, or videos (`01-facade.png`, `02-diagram.jpg`, `03-robotic.mov`, etc.) into `media/`. On `npm run build` (or `npm run optimize`), they automatically compress, sort naturally by filename, and arrange into the clickable borderless seamless grid below the large cover on the project sub-page.
3. Add `content/projects/my-new-project/project.json`:
```json
{
  "slug": "my-new-project",
  "category": "architecture",
  "priority": 10,
  "title": "Project Title",
  "subtitle": "Short focus line (e.g. Tower Massing & Sightline Geometry)",
  "source": "BAD",
  "year": "2026",
  "location": "Stuttgart",
  "role": "Architectural & Computational Designer",
  "team": "Ali Mzannar",
  "software": ["Rhino", "Grasshopper", "Python"],
  "description": "Short factual explanation of the design and geometry.",
  "challenge": "Core spatial or geometric problem.",
  "methodology": "How the system solved it.",
  "projectLogos": ["assets/logo/BAD.svg"],
  "existingMedia": {},
  "suggestedMedia": [
    {
      "slot": "cover",
      "filename": "cover.webp",
      "recommendedFormat": "1600×900 WebP or JPG",
      "brief": "What image belongs in this slot."
    }
  ]
}
```
4. Valid `category` values (defined in `content/categories.json`):
   - `architecture` (`Architecture`)
   - `facades` (`Facades`)
   - `research` (`Research`)
   - `systems` (`Systems`)
5. Rebuild the database:
```powershell
npm run build
```

## 3. Hero Computational Artwork

The landing screen renders a spring-displaced kinetic ASCII glyph field in `js/hero-field.js` built around `assets/logo/am-logo.svg`. Moving the pointer sweeps glyphs outward with Hookean spring damping while morphing character density along the logo silhouette.

## 4. Verification and Publishing to GitHub Pages

Before committing or pushing to `alimzannar.github.io`:

```powershell
npm run build
npm run qa
```

`npm run qa` checks desktop and mobile layouts in headless Chrome and verifies zero console errors, zero broken images, and zero horizontal overflow. Never hand-edit `portfolio-db.json`, `sitemap.xml`, or `assets/placeholders/*.svg`, as `npm run build` regenerates them automatically.
