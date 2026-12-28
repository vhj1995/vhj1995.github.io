# vhj1995.github.io

Modern, zero-dependency **GitHub Pages** portfolio & software download hub for [`https://github.com/vhj1995`](https://github.com/vhj1995).

## Features

- **Liquid Glass Dark & Light Themes** — Persisted in `localStorage` with subtle aurora ambient glow and pointer-tracking card spotlights.
- **Interactive App Showcase** — Real screenshots of **WinX Cleanup Free** and **Instant Download Manager Free** with tab switcher and full preview modal.
- **Real Project Icons & Auto-Discovery** — Lists all 5 public repositories with icons, badges, stack tags, and direct release download links.
- **Live GitHub API Sync** — Automatically fetches latest release tags, download counts, asset sizes, stars, and even newly published public repos (cached in `sessionStorage` for 15 minutes with instant bundled fallback data).
- **Direct Downloads Hub** — One-glance table of every `.exe`, `.msi`, `.zip`, browser extension, and `.sha256` checksum.
- **Quick Search (`Ctrl+K`) & Filters** — Category pills, text search, sort options, and keyboard-accessible command palette.
- **Zero Build Step** — Pure HTML5, CSS3, and Vanilla JS. Push directly to GitHub Pages!

## How to Publish on GitHub Pages

1. Go to [github.com/new](https://github.com/new) and create a **public** repository named **exactly**:
   ```text
   vhj1995.github.io
   ```
   *(Leave "Add a README" / `.gitignore` unchecked.)*

2. Push the files from this folder:
   ```powershell
   git init -b main
   git add .
   git commit -m "Launch vhj1995.github.io software hub"
   git remote add origin https://github.com/vhj1995/vhj1995.github.io.git
   git push -u origin main
   ```

3. On GitHub, open **Settings → Pages** and confirm **Source** is set to **Deploy from a branch** → **`main`** / **`/(root)`**.

4. Within ~1 minute, your site will be live at:
   **https://vhj1995.github.io**

## Customizing Projects

Edit [`data.js`](data.js) to customize descriptions, screenshots, icons, feature highlights, or accent colors. New GitHub releases and download counts update automatically without editing code!
