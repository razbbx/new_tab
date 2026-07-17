# New Tab Sync

A minimal, dark-themed custom browser new tab page with **Cloudflare-synced shortcuts** across all your browsers.

![New Tab](https://img.shields.io/badge/version-2.0-blue) ![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Link grid** — user-configurable grid of shortcut tiles with favicons
- **Cross-browser sync** — Cloudflare Worker + KV stores your links and settings. Type a passphrase once, everything stays in sync
- **Drag-and-drop** — reorder tiles within and across pages
- **Favicon cache** — multi-source fallback (Chrome API → Google S2 → DuckDuckGo → direct), cached in localStorage for instant reloads
- **Clock** — 12h/24h toggle on click, shows full date
- **Search overlay** — press any key to search Google or type a URL
- **Wallpapers** — 12 color swatches, custom URL, file upload, or random Picsum with photographer credit
- **Settings panel** — grid size, icon size, gaps, tile height, font scale, bold toggle, high contrast
- **Import/Export** — backup your settings as JSON
- **Zero telemetry** — no analytics, no tracking

## Project structure

```
├── index.html          # Main new tab page
├── main.js             # All logic — clock, grid, sync, favicons, settings
├── style.css           # Dark theme styles (CSS custom properties)
├── package.json        # Vite dev/build scripts
├── extension/          # Chrome extension manifest + assets
│   ├── manifest.json
│   ├── index.html
│   ├── main.js
│   ├── style.css
│   └── package.json
└── worker/             # Cloudflare Worker for sync
    ├── worker.js
    └── wrangler.toml
```

## Quick start (extension only)

```bash
git clone https://github.com/razbbx/new_tab.git
cd new_tab
npm install
npm run build
```

Then in Chrome:
1. Go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `extension/` folder

## Sync setup (optional)

Sync keeps your links and settings identical across all your browsers.

### 1. Deploy the Cloudflare Worker

```bash
cd worker

# Install Wrangler if you haven't
npm install -g wrangler

# Login to Cloudflare
wrangler login

# Create KV namespace
wrangler kv namespace create "NEWTAB_SYNC"
# → Copy the ID and paste it into wrangler.toml replacing the existing one

# Set your passphrase (pick something strong)
wrangler secret put SYNC_PASSPHRASE
# → Type your passphrase and press Enter

# Deploy
wrangler deploy
# → Note the URL (e.g. https://newtab-sync.YOURNAME.workers.dev)
```

### 2. Configure the extension

1. Open the Settings panel (⚙ top-right)
2. The worker URL is **hardcoded** (`https://newtab-sync.fshare-ayush-demo.workers.dev`) — replace it in `main.js` with yours
3. Type your passphrase in the **Sync passphrase** field
4. Press **Enter** or click **Pull** to download synced data
5. Any changes you make are saved locally — click **Push** to upload

### Sync flow

| Action | What happens |
|---|---|
| **Pull** (blue button / Enter on passphrase) | Downloads links + settings from server. Backs up current local state to `localStorage` before overwriting |
| **Push** (green button) | Uploads current local state to server |
| Edits (add/remove/reorder/settings) | Saved to `localStorage` only — no automatic network calls |

## Settings reference

| Section | Options | Default |
|---|---|---|
| **Grid** | Columns (9–20), Rows (2–7) | 12×4 |
| **Appearance** | Icon size (32–72), Col gap (−20–24), Row gap (−20–24), Inner gap (−6–16), Tile height (56–150) | — |
| **Font** | Scale (0.7×–2.0×), Bold toggle, High contrast toggle | 1.0×, Off, Off |
| **Background** | 12 color swatches, wallpaper URL, file upload, random Picsum | #3b3b3f |
| **Sync** | Passphrase field, Pull/Push buttons | — |
| **Data** | Export/Import JSON, Reset all shortcuts | — |

## localStorage keys

All prefixed with `newtab_`:

| Key | Purpose |
|---|---|
| `links` | Shortcut data array |
| `columns`, `rows` | Grid dimensions |
| `iconSize`, `padGap`, `colGap`, `rowGap`, `tileH` | Appearance |
| `bg`, `wallpaper`, `wallpaperInfo` | Background |
| `fontSize`, `boldText`, `highContrast` | Typography |
| `sync_passphrase` | User's passphrase |
| `sync_backup` | Auto-backup before pull |
| `favicon_cache` | Domain → source URL mapping |

## Commands

```bash
npm run dev       # Vite dev server
npm run build     # Build to dist/
npm run preview   # Preview build
```

## Tech stack

- **Build:** Vite 8
- **Language:** Vanilla JavaScript (ES modules)
- **Styling:** CSS custom properties (dark theme)
- **Storage:** `localStorage` for persistence
- **Platform:** Chrome extension (Manifest v3)
- **Sync:** Cloudflare Workers + KV

## License

MIT
