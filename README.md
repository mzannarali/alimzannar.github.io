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
4. Drag and drop `cover.webp` (for the homepage grid card and large sub-page lead plate) or `motion.mp4` (for homepage grid hover motion) onto a top slot, or drop multiple numbered images and videos (`01-view.webp`, `02-detail.webp`, `03-clip.mp4`) at once into the **Sub-Page Gallery** dropzone.
   - Files save directly into `content/projects/<slug>/media/`.
   - The database and sitemap rebuild automatically.
   - Additional media items appear in a clickable borderless seamless grid directly underneath the large cover image on the project page.
5. Edit the title, category, priority order, origin (`BAD`, `ITECH`, or `PERSONAL`), year, tools, credits, or notes, then click `Save & Rebuild`.

### Option B: Edit Folders Directly
1. Create a lowercase kebab-case folder:
   `content/projects/my-new-project/media/`
2. Drop your files inside `media/`:
   - Name your main lead still or video `cover.webp` (or `.jpg`, `.png`, `.mp4`). It shows on the homepage grid card and as the large top cover plate on the sub-page. Recommended size: `1600×900`.
   - Name your optional homepage hover animation `motion.mp4` (or `.gif` / `.webm`). Keep `.mp4` clips under `3 MB` so GitHub Pages loads quickly.
   - Drop any number of extra stills or videos (`01-facade.webp`, `02-diagram.png`, `03-robotic.mp4`, etc.) into `media/`. They are sorted naturally by filename and arranged automatically into the clickable borderless seamless grid below the large cover on the project sub-page.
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
