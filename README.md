# TOEIC Study Hub v3

A mobile-first, offline-friendly TOEIC study workspace built with plain HTML, CSS, and JavaScript.

## Main changes in v3

- Purple Apple-inspired visual system with local SVG artwork
- Mobile-first controls with large tap targets
- **Current Score** and **Target Score** only
- Add a resource using only **Title / Link / Memo**
- Add additional memos to every saved resource at any time
- High-visibility **Open link ↗** buttons
- Quick Memo **Clear** button with a short **Undo** window
- Search across title, URL, original memo, and later memo entries
- No external fonts, images, libraries, or API requests
- PWA cache for the app shell, so the workspace remains available after its first successful online visit

## Important offline note

The application, its interface, and saved local data can be used offline after the site is first loaded while online. Links to external learning websites still require an internet connection because they are separate websites.

## Files

```text
toeic-study-hub-v3/
├─ index.html
├─ styles.css
├─ app.js
├─ manifest.webmanifest
├─ sw.js
├─ README.md
└─ assets/
   ├─ icon-192.svg
   ├─ icon-512.svg
   ├─ icon-192.png
   ├─ icon-512.png
   ├─ purple-orbit.svg
   ├─ listening-wave.svg
   ├─ reading-lens.svg
   ├─ speaking-pulse.svg
   └─ writing-pen.svg
```

## GitHub Pages deployment

1. Create or open a GitHub repository.
2. Upload every file and folder in this project to the repository root.
3. Open **Settings → Pages** in the repository.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select the `main` branch and `/ (root)`.
6. Save and open the published GitHub Pages URL once while online.

The service worker only works on HTTPS deployments such as GitHub Pages. It may not work from a local `file://` URL.

## Local testing

Use a simple local web server rather than opening `index.html` directly if you want to test PWA behavior. For example, with Python installed:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.
