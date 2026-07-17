// ── Cloudflare Sync ──────────────────────────────────
const WORKER_URL = "https://newtab-sync.fshare-ayush-demo.workers.dev";
let syncPassphrase = "";
let syncInFlight = false;

function getSyncPassphrase() {
  return localStorage.getItem("newtab_sync_passphrase") || "";
}
function setSyncPassphrase(val) {
  syncPassphrase = val;
  localStorage.setItem("newtab_sync_passphrase", val);
  updateSyncStatus();
}

function syncEnabled() {
  return syncPassphrase.length > 0;
}

function updateSyncStatus() {
  const el = document.getElementById("syncStatus");
  if (!el) return;
  if (!syncPassphrase) {
    el.textContent = "⚪ No passphrase set";
    el.className = "sync-status offline";
  } else {
    el.textContent = "⚪ Ready";
    el.className = "sync-status offline";
  }
}

function setSyncStatus(state, msg) {
  const el = document.getElementById("syncStatus");
  if (!el) return;
  el.textContent = msg;
  el.className = "sync-status " + state;
}

function buildSyncPayload() {
  return {
    links,
    settings: {
      columns: gridColumns,
      rows: gridRows,
      bg: bgColor,
      wallpaper: loadSetting("wallpaper", null),
      iconSize,
      padGap,
      colGap,
      rowGap,
      tileH,
      fontSize,
      boldText,
      highContrast,
    },
    updatedAt: Date.now(),
  };
}

function applySyncPayload(data) {
  if (!data) return;

  // Merge links: remote links become the source of truth (order preserved)
  if (Array.isArray(data.links)) {
    links = data.links;
    saveLinks(links);
  }

  // Apply settings from server
  if (data.settings) {
    const s = data.settings;
    if (s.columns != null) { gridColumns = s.columns; saveSetting("columns", gridColumns); }
    if (s.rows != null) { gridRows = s.rows; saveSetting("rows", gridRows); }
    if (s.bg != null) { bgColor = s.bg; saveSetting("bg", bgColor); }
    if (s.wallpaper !== undefined) saveSetting("wallpaper", s.wallpaper);
    if (s.iconSize != null) { iconSize = s.iconSize; saveSetting("iconSize", iconSize); }
    if (s.padGap !== undefined) { padGap = s.padGap; saveSetting("padGap", padGap); }
    if (s.colGap !== undefined) { colGap = s.colGap; saveSetting("colGap", colGap); }
    if (s.rowGap !== undefined) { rowGap = s.rowGap; saveSetting("rowGap", rowGap); }
    if (s.tileH != null) { tileH = s.tileH; saveSetting("tileH", tileH); }
    if (s.fontSize != null) { fontSize = s.fontSize; saveSetting("fontSize", fontSize); }
    if (s.boldText != null) { boldText = s.boldText; saveSetting("boldText", boldText); }
    if (s.highContrast != null) { highContrast = s.highContrast; saveSetting("highContrast", highContrast); }
  }

  if (data.serverUpdatedAt) saveSetting("sync_updatedAt", data.serverUpdatedAt);
  else if (data.updatedAt) saveSetting("sync_updatedAt", data.updatedAt);
  
  applyAllSettings();
  currentPage = 0;
  doRender();
}

async function pushToWorker() {
  if (!syncEnabled() || syncInFlight) return;
  syncInFlight = true;
  setSyncStatus("syncing", "🔄 Syncing…");

  const payload = buildSyncPayload();

  try {
    const res = await fetch(WORKER_URL + "/sync", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Sync-Key": syncPassphrase,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const data = await res.json();
      saveSetting("sync_updatedAt", data.serverUpdatedAt);
      const now = new Date();
      setSyncStatus("synced", `✓ Synced ${now.toLocaleTimeString()}`);
    } else if (res.status === 401) {
      setSyncStatus("error", "✕ Wrong passphrase");
    } else {
      setSyncStatus("error", `✕ Error ${res.status}`);
    }
  } catch (e) {
    setSyncStatus("error", "✕ Connection failed");
  }
  syncInFlight = false;
}

async function pullFromWorker() {
  if (!syncEnabled()) return;
  setSyncStatus("syncing", "🔄 Pulling…");

  // Backup local state before overwriting
  const backup = buildSyncPayload();
  localStorage.setItem("newtab_sync_backup", JSON.stringify(backup));

  try {
    const res = await fetch(WORKER_URL + "/sync", {
      method: "GET",
      headers: { "X-Sync-Key": syncPassphrase },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.exists === false) {
        setSyncStatus("synced", "✓ Server empty — push first");
        return;
      }
      applySyncPayload(data);
      const now = new Date();
      setSyncStatus("synced", `✓ Pulled ${now.toLocaleTimeString()}`);
    } else if (res.status === 401) {
      setSyncStatus("error", "✕ Wrong passphrase");
    } else {
      setSyncStatus("error", `✕ Error ${res.status}`);
    }
  } catch (e) {
    setSyncStatus("error", "✕ Connection failed");
  }
}

// ── Clock ──────────────────────────────────────────
let use24h = true;
function updateClock() {
  const now = new Date();
  let h = now.getHours(), m = now.getMinutes().toString().padStart(2, "0");
  if (!use24h) {
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    document.getElementById("clock").textContent = h + ":" + m + " " + ampm;
  } else {
    document.getElementById("clock").textContent = h.toString().padStart(2, "0") + ":" + m;
  }
  document.getElementById("date").textContent = now.toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric",
  });
}
updateClock();
setInterval(updateClock, 1000);
document.getElementById("clock").addEventListener("click", () => { use24h = !use24h; updateClock(); });

// ── Persistent settings ────────────────────────────
function loadSetting(key, fallback) {
  try { const v = localStorage.getItem("newtab_" + key); if (v !== null) return JSON.parse(v); } catch {}
  return fallback;
}
function saveSetting(key, val) { localStorage.setItem("newtab_" + key, JSON.stringify(val)); }

// ── Links data ─────────────────────────────────────
function loadLinks() {
  try { const raw = localStorage.getItem("newtab_links"); if (raw) return JSON.parse(raw); } catch {}
  return [];
}
function saveLinks(arr) { localStorage.setItem("newtab_links", JSON.stringify(arr)); }
let links = loadLinks();

// ── Settings ───────────────────────────────────────
let gridColumns = loadSetting("columns", 12), gridRows = loadSetting("rows", 4), bgColor = loadSetting("bg", "#3b3b3f");
let iconSize = loadSetting("iconSize", 52);
let padGap = loadSetting("padGap", 7);
let colGap = loadSetting("colGap", 0);
let rowGap = loadSetting("rowGap", 4);
let tileH = loadSetting("tileH", 99);
let fontSize = loadSetting("fontSize", 1.0);
let boldText = loadSetting("boldText", false);
let highContrast = loadSetting("highContrast", false);

function applyFontSize() {
  document.documentElement.style.setProperty("--font-scale", fontSize);
  const el = document.getElementById("fontVal"); if (el) el.textContent = fontSize.toFixed(1);
  saveSetting("fontSize", fontSize);
}
function applyBold() {
  document.documentElement.style.setProperty("--font-bold", boldText ? "600" : "400");
  const btn = document.getElementById("boldToggle");
  if (btn) { btn.textContent = boldText ? "On" : "Off"; btn.classList.toggle("on", boldText); }
  saveSetting("boldText", boldText);
}
function applyContrast() {
  const opacity = highContrast ? "0.9" : "0.7";
  document.documentElement.style.setProperty("--text-secondary", `rgba(255,255,255,${opacity})`);
  const btn = document.getElementById("contrastToggle");
  if (btn) { btn.textContent = highContrast ? "On" : "Off"; btn.classList.toggle("on", highContrast); }
  saveSetting("highContrast", highContrast);
}

function applyIconSize() {
  document.documentElement.style.setProperty("--tile-size", iconSize + "px");
  document.documentElement.style.setProperty("--tile-radius", Math.round(iconSize * 0.27) + "px");
  const fav = Math.round(iconSize * 0.56);
  document.documentElement.style.setProperty("--favicon-size", fav + "px");
  const el = document.getElementById("iconVal"); if (el) el.textContent = iconSize;
  saveSetting("iconSize", iconSize);
}
function applyPadGap() {
  document.documentElement.style.setProperty("--pad-gap", padGap + "px");
  const el = document.getElementById("padVal"); if (el) el.textContent = padGap;
  saveSetting("padGap", padGap);
}
function applyColGap() {
  document.documentElement.style.setProperty("--col-gap", colGap + "px");
  const el = document.getElementById("cgapVal"); if (el) el.textContent = colGap;
  saveSetting("colGap", colGap);
}
function applyRowGap() {
  document.documentElement.style.setProperty("--row-gap", rowGap + "px");
  const el = document.getElementById("rgapVal"); if (el) el.textContent = rowGap;
  saveSetting("rowGap", rowGap);
}
function applyTileH() {
  document.documentElement.style.setProperty("--tile-height", tileH + "px");
  const el = document.getElementById("thVal"); if (el) el.textContent = tileH;
  saveSetting("tileH", tileH);
}
function applyBg() {
  const wp = loadSetting("wallpaper", null);
  const cred = document.getElementById("wallpaperCredit");
  const reloadBtn = document.getElementById("wpReloadBtn");
  if (wp) {
    document.documentElement.style.setProperty("--bg-gradient", `url(${wp})`);
    document.documentElement.style.setProperty("--bg", "transparent");
    document.documentElement.style.setProperty("--bg-gradient-overlay", "block");
    if (reloadBtn) reloadBtn.classList.add("visible");
    if (cred) {
      if (wp.startsWith("data:")) {
        cred.innerHTML = `<span class="wl-cred-link">🎨 Custom upload</span>`;
      } else if (wp.includes("picsum.photos")) {
        const savedInfo = loadSetting("wallpaperInfo", null);
        if (savedInfo && savedInfo.author) {
          const info = savedInfo;
          cred.innerHTML =
            `<span class="wl-cred-link">📷 ${escHtml(info.author)} · ${info.width}×${info.height}</span>` +
            ` <a href="${wp}" target="_blank" class="wl-cred-link" style="opacity:0.6">🔗 image</a>` +
            ` <a href="${info.url}" target="_blank" class="wl-cred-link" style="opacity:0.6">🌐 source</a>` +
            ` <a href="https://picsum.photos/id/${info.id}/info" target="_blank" class="wl-cred-link" style="opacity:0.5">📋 raw</a>`;
        } else {
          cred.innerHTML = `<span class="wl-cred-link">📷 Loading…</span>`;
          fetchPicsumCredit(wp, cred);
        }
      } else {
        let label = wp;
        if (label.length > 55) label = label.slice(0, 52) + "…";
        cred.innerHTML = `<a href="${wp}" target="_blank" class="wl-cred-link" title="${wp.replace(/"/g, '&quot;')}">🖼 ${label}</a>`;
      }
    }
  } else {
    document.documentElement.style.setProperty("--bg-gradient", "none");
    document.documentElement.style.setProperty("--bg", bgColor);
    document.documentElement.style.setProperty("--bg-gradient-overlay", "none");
    if (cred) cred.innerHTML = "";
    if (reloadBtn) reloadBtn.classList.remove("visible");
  }
  document.querySelectorAll(".bg-swatch").forEach(s => s.classList.toggle("active", !wp && s.dataset.bg === bgColor));
}

async function fetchPicsumCredit(wallpaperUrl, credEl) {
  try {
    const res = await fetch(wallpaperUrl);
    const finalUrl = res.url;
    const picsumId = res.headers.get("picsum-id");
    if (picsumId) {
      const infoRes = await fetch(`https://picsum.photos/id/${picsumId}/info`);
      if (infoRes.ok) {
        const info = await infoRes.json();
        credEl.innerHTML =
          `<span class="wl-cred-link">📷 ${escHtml(info.author)} · ${info.width}×${info.height}</span>` +
          ` <a href="${finalUrl}" target="_blank" class="wl-cred-link" style="opacity:0.6">🔗 image</a>` +
          ` <a href="${info.url}" target="_blank" class="wl-cred-link" style="opacity:0.6">🌐 source</a>` +
          ` <a href="https://picsum.photos/id/${picsumId}/info" target="_blank" class="wl-cred-link" style="opacity:0.5">📋 raw</a>`;
        return;
      }
    }
    const label = finalUrl.length > 55 ? finalUrl.slice(0, 52) + "…" : finalUrl;
    credEl.innerHTML = `<a href="${finalUrl}" target="_blank" class="wl-cred-link">🖼 ${label}</a>`;
  } catch {
    credEl.innerHTML = `<span class="wl-cred-link">📷 picsum.photos</span>`;
  }
}

function escHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}
function applyAllSettings() {
  applyBg();
  applyIconSize();
  applyFontSize();
  applyBold();
  applyContrast();
  applyPadGap();
  applyColGap();
  applyRowGap();
  applyTileH();
  const gridEl = document.getElementById("colsVal"); if (gridEl) gridEl.textContent = gridColumns;
  const rowsEl = document.getElementById("rowsVal"); if (rowsEl) rowsEl.textContent = gridRows;
}

applyAllSettings();

const settingsPanel = document.getElementById("settingsPanel"), container = document.getElementById("links"), navdotsEl = document.getElementById("navdots");

// ── Pagination ─────────────────────────────────────
let currentPage = 0;
function perPage() { return gridColumns * gridRows; }
function setGrid() {
  document.documentElement.style.setProperty("--grid-columns", gridColumns);
  const colsEl = document.getElementById("colsVal"); if (colsEl) colsEl.textContent = gridColumns;
  const rowsEl = document.getElementById("rowsVal"); if (rowsEl) rowsEl.textContent = gridRows;
  saveSetting("columns", gridColumns); saveSetting("rows", gridRows);
  currentPage = 0; doRender();
}
function totalPages() { return Math.max(1, Math.ceil((links.length + 1) / perPage())); }
function getPageLinks(p) { const s = p * perPage(); return links.slice(s, s + perPage()); }
function pageHasAddButton(p) { return p === totalPages() - 1; }

// ── Drag ───────────────────────────────────────────
let dragIndex = null, dragOverIdx = null, dragGhost = null, dragMoved = false, contextTarget = null;
function createGhost() {
  const el = document.createElement("div"); el.className = "drag-ghost";
  el.innerHTML = '<span class="link-icon"></span><span class="link-label"></span>';
  document.body.appendChild(el); return el;
}
function updateGhost(item, x, y) {
  if (!dragGhost) dragGhost = createGhost();
  const d = new URL(item.url).hostname;
  dragGhost.querySelector(".link-icon").innerHTML =
    `<span class="fallback" style="font-size:14px">${d.charAt(0)}</span>` +
    `<img src="https://www.google.com/s2/favicons?domain=${d}&sz=64" style="width:29px;height:29px;border-radius:7px;position:absolute;inset:0;margin:auto" />`;
  dragGhost.querySelector(".link-label").textContent = item.label;
  dragGhost.style.left = x + "px"; dragGhost.style.top = y + "px";
  dragGhost.classList.add("visible");
}
function hideGhost() {
  if (dragGhost) { dragGhost.classList.remove("visible"); setTimeout(() => { if (dragGhost && !dragGhost.classList.contains("visible")) { dragGhost.remove(); dragGhost = null; } }, 150); }
}

function applyShiftOffsets() {
  if (dragIndex === null || dragOverIdx === null || dragIndex === dragOverIdx) {
    container.querySelectorAll(".link").forEach(el => { el.style.transform = ""; el.style.opacity = ""; el.classList.remove("dragging"); });
    return;
  }
  const tiles = [...container.querySelectorAll(".link")];
  const minI = Math.min(dragIndex, dragOverIdx), maxI = Math.max(dragIndex, dragOverIdx);
  tiles.forEach(el => {
    const gi = parseInt(el.dataset.index);
    if (gi === dragIndex) { el.classList.add("dragging"); el.style.transition = "none"; el.style.transform = "scale(0.9)"; el.style.opacity = "0.35"; }
    else if (gi >= minI && gi <= maxI) {
      el.style.transform = dragIndex < dragOverIdx ? "translateX(-74px)" : "translateX(74px)";
      el.style.opacity = ""; el.classList.remove("dragging");
    } else { el.style.transform = ""; el.style.opacity = ""; el.classList.remove("dragging"); }
  });
}

// ── Favicon ────────────────────────────────────────
const SOURCES = ["chrome", "google", "ddg", "direct"];
// Cache: maps domain → successful source URL (persisted across reloads)
const faviconCache = {};
// In-memory blob cache: maps domain → blob URL (survives re-renders within same page)
const blobCache = {};

// Load persisted favicon cache on startup
try {
  const saved = JSON.parse(localStorage.getItem("newtab_favicon_cache") || "{}");
  Object.assign(faviconCache, saved);
} catch {}

function saveFaviconCache() {
  try { localStorage.setItem("newtab_favicon_cache", JSON.stringify(faviconCache)); } catch {}
}

function getFaviconURL(domain, source, pageUrl) {
  if (source === "chrome") {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL) {
        return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(pageUrl || `https://${domain}/`)}&size=64`);
      }
    } catch (e) {}
    return null;
  }
  if (source === "google") return `https://www.google.com/s2/favicons?domain=${domain}&sz=64&default=404`;
  if (source === "ddg") return `https://icons.duckduckgo.com/ip3/${domain}.ico`;
  if (source === "direct") return `https://${domain}/favicon.ico`;
  return null;
}

function buildFavicon(url) {
  const domain = new URL(url).hostname;
  const pageUrl = url;

  const fb = document.createElement("span");
  fb.className = "fallback";
  fb.textContent = domain.charAt(0).toUpperCase();

  function insertIcon(blobUrl) {
    if (!fb.parentNode) return;
    const img = document.createElement("img");
    img.draggable = false;
    img.src = blobUrl;
    img.onerror = () => {
      if (img.parentNode) {
        img.parentNode.insertBefore(fb, img);
        img.remove();
      }
    };
    fb.parentNode.insertBefore(img, fb);
    fb.remove();
  }

  function tryFetchAndCache(sourceUrl, onSuccess, onFail) {
    fetch(sourceUrl)
      .then(res => {
        if (!res.ok || res.status === 404) { onFail(); return null; }
        return res.blob();
      })
      .then(blob => {
        if (!blob) return;
        const blobUrl = URL.createObjectURL(blob);
        const test = new Image();
        test.onload = () => {
          if (test.naturalWidth < 2) {
            URL.revokeObjectURL(blobUrl);
            onFail();
            return;
          }
          blobCache[domain] = blobUrl;
          onSuccess(blobUrl, sourceUrl);
        };
        test.onerror = () => {
          URL.revokeObjectURL(blobUrl);
          onFail();
        };
        test.src = blobUrl;
      })
      .catch(() => onFail());
  }

  function trySource(idx) {
    if (idx >= SOURCES.length) return;
    const src = SOURCES[idx];
    const imgUrl = getFaviconURL(domain, src, pageUrl);
    if (!imgUrl) { trySource(idx + 1); return; }

    tryFetchAndCache(imgUrl,
      (blobUrl, sourceUrl) => {
        faviconCache[domain] = sourceUrl;
        saveFaviconCache();
        insertIcon(blobUrl);
      },
      () => trySource(idx + 1)
    );
  }

  // 1. In-memory blob cache hit → instant
  if (blobCache[domain]) {
    setTimeout(() => insertIcon(blobCache[domain]), 0);
    return fb;
  }

  // 2. localStorage cache hit → try cached URL first (fast path)
  if (faviconCache[domain]) {
    tryFetchAndCache(faviconCache[domain],
      (blobUrl, sourceUrl) => {
        faviconCache[domain] = sourceUrl;
        saveFaviconCache();
        insertIcon(blobUrl);
      },
      () => {
        delete faviconCache[domain];
        saveFaviconCache();
        setTimeout(() => trySource(0), 0);
      }
    );
    return fb;
  }

  // 3. No cache — full fallback chain
  setTimeout(() => trySource(0), 0);
  return fb;
}

// ── Tile builder ───────────────────────────────────
function buildTile(item, globalIndex) {
  const wrapper = document.createElement("div"); wrapper.className = "link-wrapper";
  const a = document.createElement("a"); a.className = "link"; a.href = item.url; a.draggable = true; a.dataset.index = globalIndex;

  a.addEventListener("dragstart", (e) => {
    dragIndex = globalIndex; dragOverIdx = globalIndex; dragMoved = false;
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(globalIndex));
    const img = new Image(); img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    e.dataTransfer.setDragImage(img, 0, 0); updateGhost(item, e.clientX, e.clientY); applyShiftOffsets();
  });
  a.addEventListener("drag", (e) => {
    if (e.clientX === 0 && e.clientY === 0) return; dragMoved = true;
    if (dragGhost) { dragGhost.style.left = e.clientX + "px"; dragGhost.style.top = e.clientY + "px"; }
    const tiles = [...container.querySelectorAll(".link")]; let hoverIdx = null;
    for (const tile of tiles) { const rect = tile.getBoundingClientRect(); if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) { hoverIdx = parseInt(tile.dataset.index); break; } }
    if (hoverIdx !== null && hoverIdx !== dragOverIdx) { dragOverIdx = hoverIdx; applyShiftOffsets(); }
    if (totalPages() > 1) {
      const gridRect = container.getBoundingClientRect(), edgeZone = 60;
      if (e.clientX > gridRect.right - edgeZone && currentPage < totalPages() - 1) { if (!a._ps) { a._ps = setTimeout(() => { currentPage++; doRender(); a._ps = null; }, 600); } }
      else if (e.clientX < gridRect.left + edgeZone && currentPage > 0) { if (!a._ps) { a._ps = setTimeout(() => { currentPage--; doRender(); a._ps = null; }, 600); } }
      else { clearTimeout(a._ps); a._ps = null; }
    }
  });
  a.addEventListener("dragend", () => {
    clearTimeout(a._ps); a._ps = null;
    if (dragIndex !== null && dragOverIdx !== null && dragIndex !== dragOverIdx) { const [moved] = links.splice(dragIndex, 1); links.splice(dragOverIdx, 0, moved); saveLinks(links); }
    hideGhost();
    dragIndex = null; dragOverIdx = null;
    doRender();
  });
  a.addEventListener("dragover", (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; });
  a.addEventListener("drop", (e) => { e.preventDefault(); });
  a.addEventListener("click", (e) => {
    if (dragMoved) { e.preventDefault(); e.stopPropagation(); dragMoved = false; return; }
    dragMoved = false;
  });
  a.addEventListener("contextmenu", (e) => { e.preventDefault(); contextTarget = globalIndex; showContextMenu(e.clientX, e.clientY); });

  const iconWrap = document.createElement("span"); iconWrap.className = "link-icon"; iconWrap.appendChild(buildFavicon(item.url)); a.appendChild(iconWrap);
  const label = document.createElement("span"); label.className = "link-label"; label.textContent = item.label; a.appendChild(label);
  wrapper.appendChild(a); return wrapper;
}

// ── Render ─────────────────────────────────────────
function doRender() {
  container.innerHTML = ""; container.style.gridTemplateColumns = `repeat(${gridColumns}, var(--col-width))`;
  container.style.minHeight = "";
  const pageLinks = getPageLinks(currentPage), startIdx = currentPage * perPage();
  pageLinks.forEach((item, i) => container.appendChild(buildTile(item, startIdx + i)));
  if (pageHasAddButton(currentPage)) {
    const addBtn = document.createElement("button"); addBtn.className = "add-tile"; addBtn.title = "Add shortcut";
    addBtn.innerHTML = '<span class="add-tile-icon">+</span><span class="add-tile-label">Add</span>';
    addBtn.addEventListener("click", () => showAddModal()); container.appendChild(addBtn);
  }
  renderNavdots(); updateStats();
}
function renderNavdots() {
  const pages = totalPages(); navdotsEl.innerHTML = ""; if (pages <= 1) return;
  for (let i = 0; i < pages; i++) {
    const dot = document.createElement("button"); dot.className = "navdot" + (i === currentPage ? " active" : "");
    dot.setAttribute("aria-label", `Page ${i + 1}`);
    dot.addEventListener("click", () => { if (i !== currentPage) { currentPage = i; doRender(); } });
    navdotsEl.appendChild(dot);
  }
}
function updateStats() {
  const now = new Date();
  const g = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";
  document.getElementById("statsBar").innerHTML = `<span>${g}</span><span>${links.length} shortcuts · ${totalPages()}p · ${gridColumns}×${gridRows}</span>`;
}

// ── Context menu ───────────────────────────────────
let ctxMenu = null;
function createContextMenu() {
  if (ctxMenu) return; ctxMenu = document.createElement("div"); ctxMenu.className = "context-menu";
  ctxMenu.innerHTML = `<button class="cm-edit"><span class="cm-icon">✎</span> Edit</button><div class="divider"></div><button class="cm-delete"><span class="cm-icon">✕</span> Remove</button>`;
  document.body.appendChild(ctxMenu);
  ctxMenu.querySelector(".cm-edit").addEventListener("click", () => { if (contextTarget !== null) showEditModal(contextTarget); hideContextMenu(); });
  ctxMenu.querySelector(".cm-delete").addEventListener("click", () => { if (contextTarget !== null) { links.splice(contextTarget, 1); saveLinks(links); if (currentPage >= totalPages()) currentPage = Math.max(0, totalPages() - 1); doRender(); } hideContextMenu(); });
}
function showContextMenu(x, y) { createContextMenu(); ctxMenu.style.left = x + "px"; ctxMenu.style.top = y + "px"; ctxMenu.classList.add("visible"); }
function hideContextMenu() { if (ctxMenu) { ctxMenu.classList.remove("visible"); contextTarget = null; } }

// ── Settings events ────────────────────────────────
["colsDec","colsInc","rowsDec","rowsInc","iconDec","iconInc","fontDec","fontInc","padDec","padInc","cgapDec","cgapInc","rgapDec","rgapInc","thDec","thInc"].forEach(id => {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener("click", () => {
    if (id === "colsDec" && gridColumns > 9) gridColumns--;
    if (id === "colsInc" && gridColumns < 21) gridColumns++;
    if (id === "rowsDec" && gridRows > 2) gridRows--;
    if (id === "rowsInc" && gridRows < 8) gridRows++;
    if (id === "iconDec" && iconSize > 32) { iconSize -= 4; applyIconSize(); doRender(); }
    if (id === "iconInc" && iconSize < 72) { iconSize += 4; applyIconSize(); doRender(); }
    if (id === "fontDec" && fontSize > 0.7) { fontSize -= 0.1; applyFontSize(); }
    if (id === "fontInc" && fontSize < 2.0) { fontSize += 0.1; applyFontSize(); }
    if (id === "padDec" && padGap > -6) { padGap--; applyPadGap(); doRender(); }
    if (id === "padInc" && padGap < 16) { padGap++; applyPadGap(); doRender(); }
    if (id === "cgapDec" && colGap > -20) { colGap--; applyColGap(); doRender(); }
    if (id === "cgapInc" && colGap < 24) { colGap++; applyColGap(); doRender(); }
    if (id === "rgapDec" && rowGap > -20) { rowGap--; applyRowGap(); doRender(); }
    if (id === "rgapInc" && rowGap < 24) { rowGap++; applyRowGap(); doRender(); }
    if (id === "thDec" && tileH > 56) { tileH -= 2; applyTileH(); doRender(); }
    if (id === "thInc" && tileH < 150) { tileH += 2; applyTileH(); doRender(); }
    if (id.startsWith("cols") || id.startsWith("rows")) setGrid();
    if (!id.startsWith("cols") && !id.startsWith("rows")) {}
  });
});

if (document.getElementById("bgSwatches")) {
  document.getElementById("bgSwatches").addEventListener("click", (e) => {
    const sw = e.target.closest(".bg-swatch");
    if (sw) { bgColor = sw.dataset.bg; saveSetting("bg", bgColor); saveSetting("wallpaper", null); applyBg(); }
  });
}

// Reset
document.getElementById("resetBtn").addEventListener("click", () => {
  if (confirm("Remove all shortcuts?")) { links = []; saveLinks(links); currentPage = 0; doRender(); settingsPanel.classList.remove("visible"); }
});

// Bold toggle
document.getElementById("boldToggle").addEventListener("click", () => {
  boldText = !boldText;
  applyBold();
});
// Contrast toggle
document.getElementById("contrastToggle").addEventListener("click", () => {
  highContrast = !highContrast;
  applyContrast();
});

// Wallpaper URL
document.getElementById("applyUrl").addEventListener("click", () => { const u = document.getElementById("wallpaperUrl").value.trim(); if (u) { saveSetting("wallpaper", u); applyBg(); } });
// Random wallpaper — pick image first via API, then use exact URL
async function randomWallpaper() {
  try {
    const listRes = await fetch("https://picsum.photos/v2/list?limit=1&page=" + Math.floor(Math.random() * 100));
    if (listRes.ok) {
      const list = await listRes.json();
      if (list.length > 0) {
        const img = list[0];
        const url = img.download_url + "?t=" + Date.now();
        saveSetting("wallpaper", url);
        saveSetting("wallpaperInfo", { author: img.author, url: img.url, width: img.width, height: img.height, id: img.id });
        applyBg();
        return;
      }
    }
  } catch {}
  // Fallback
  const randomUrl = "https://picsum.photos/1920/1080?random=" + Date.now();
  saveSetting("wallpaper", randomUrl);
  saveSetting("wallpaperInfo", null);
  applyBg();
}

document.getElementById("randomBg").addEventListener("click", randomWallpaper);
document.getElementById("wpReloadBtn").addEventListener("click", randomWallpaper);
// Reload button next to credits

// File upload
document.getElementById("fileUpload").addEventListener("change", function() { const f = this.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { saveSetting("wallpaper", r.result); applyBg(); }; r.readAsDataURL(f); });
// Clear wallpaper
document.getElementById("clearBg").addEventListener("click", () => { saveSetting("wallpaper", null); applyBg(); });

// Export
document.getElementById("exportBtn").addEventListener("click", () => {
  const data = JSON.stringify(buildSyncPayload(), null, 2);
  const blob = new Blob([data], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "newtab-backup.json"; a.click();
});
// Import
const importFile = document.getElementById("importFile");
document.getElementById("importBtn").addEventListener("click", () => importFile.click());
importFile.addEventListener("change", function() { const f = this.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); applySyncPayload(d); doRender(); settingsPanel.classList.remove("visible"); } catch(e) { alert("Invalid file"); } }; r.readAsText(f); });

// ── Sync UI events ─────────────────────────────────
const syncPassphraseInput = document.getElementById("syncPassphrase");
syncPassphraseInput.value = getSyncPassphrase();
syncPassphraseInput.addEventListener("input", () => {
  setSyncPassphrase(syncPassphraseInput.value.trim());
});
// Enter key on passphrase field = pull from worker
syncPassphraseInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    if (syncEnabled()) pullFromWorker();
    else setSyncStatus("error", "✕ Enter passphrase first");
  }
});

document.getElementById("syncPullBtn").addEventListener("click", () => {
  if (syncEnabled()) pullFromWorker();
  else setSyncStatus("error", "✕ Enter passphrase first");
});

document.getElementById("syncPushBtn").addEventListener("click", () => {
  if (syncEnabled()) pushToWorker();
  else setSyncStatus("error", "✕ Enter passphrase first");
});

// ── Search overlay ─────────────────────────────────
const searchOverlay = document.getElementById("searchOverlay"), searchInput = document.getElementById("searchInput");
function openSearch(ch) {
  searchOverlay.classList.add("visible"); searchInput.focus();
  if (ch) { searchInput.value = ch; searchInput.setSelectionRange(1, 1); } else { searchInput.select(); }
}
function closeSearch() { searchOverlay.classList.remove("visible"); searchInput.value = ""; searchInput.blur(); }
function doSearch(q) {
  if (/^https?:\/\//i.test(q) || /\.\w{2,}(\/|$)/.test(q)) { window.location.href = /^https?:\/\//i.test(q) ? q : "https://" + q; }
  else { window.location.href = "https://www.google.com/search?q=" + encodeURIComponent(q); }
}
searchInput.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSearch(); if (e.key === "Enter") { const q = searchInput.value.trim(); if (q) { closeSearch(); doSearch(q); } } });
searchOverlay.addEventListener("click", (e) => { if (e.target === searchOverlay) closeSearch(); });

// ── Modal ──────────────────────────────────────────
let currentModal = null;
function closeModal() { if (currentModal) { currentModal.remove(); currentModal = null; } }
function esc(str) { const d = document.createElement("div"); d.textContent = str; return d.innerHTML; }
function showEditModal(index) {
  closeModal(); const item = links[index];
  const overlay = document.createElement("div"); overlay.className = "modal-overlay"; overlay.addEventListener("click", (e) => e.target === overlay && closeModal());
  overlay.innerHTML = `<div class="modal"><h3>Edit shortcut</h3><label>Name<input id="modal-name" value="${esc(item.label)}" autofocus></label><label>URL<input id="modal-url" value="${esc(item.url)}"></label><div class="modal-actions"><button class="btn-remove" id="modal-remove">Remove</button><button class="btn-cancel" id="modal-cancel">Cancel</button><button class="btn-save" id="modal-save">Save</button></div></div>`;
  document.body.appendChild(overlay); currentModal = overlay;
  const n = overlay.querySelector("#modal-name"), u = overlay.querySelector("#modal-url");
  const saveEdit = () => { const label = n.value.trim(); let url = u.value.trim(); if (!label || !url) return; if (!/^https?:\/\//i.test(url)) url = "https://" + url; links[index] = { label, url }; saveLinks(links); doRender(); closeModal(); };
  overlay.querySelector("#modal-save").addEventListener("click", saveEdit);
  overlay.querySelector("#modal-remove").addEventListener("click", () => { links.splice(index, 1); saveLinks(links); if (currentPage >= totalPages()) currentPage = Math.max(0, totalPages() - 1); doRender(); closeModal(); });
  overlay.querySelector("#modal-cancel").addEventListener("click", closeModal);
  overlay.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveEdit(); } });
  n.select();
}
function showAddModal() {
  closeModal(); const overlay = document.createElement("div"); overlay.className = "modal-overlay"; overlay.addEventListener("click", (e) => e.target === overlay && closeModal());
  overlay.innerHTML = `<div class="modal"><h3>Add shortcut</h3><label>Name<input id="modal-name" placeholder="e.g. GitHub" autofocus></label><label>URL<input id="modal-url" placeholder="https://..."></label><div class="modal-actions"><button class="btn-cancel" id="modal-cancel">Cancel</button><button class="btn-save" id="modal-save">Add</button></div></div>`;
  document.body.appendChild(overlay); currentModal = overlay;
  const n = overlay.querySelector("#modal-name"), u = overlay.querySelector("#modal-url");
  const saveAdd = () => { const label = n.value.trim(); let url = u.value.trim(); if (!label || !url) return; if (!/^https?:\/\//i.test(url)) url = "https://" + url; links.push({ label, url }); saveLinks(links); currentPage = totalPages() - 1; doRender(); closeModal(); };
  overlay.querySelector("#modal-save").addEventListener("click", saveAdd);
  overlay.querySelector("#modal-cancel").addEventListener("click", closeModal);
  overlay.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveAdd(); } });
}

// ── Settings button toggle ─────────────────────────
document.getElementById("settingsBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  document.getElementById("settingsPanel").classList.toggle("visible");
});

// ── Global listeners ───────────────────────────────
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  if (currentModal) return;
  if (e.key === "Escape") { closeSearch(); hideContextMenu(); settingsPanel.classList.remove("visible"); return; }
  if (e.key === "ArrowRight" && totalPages() > 1) { if (currentPage < totalPages() - 1) { currentPage++; doRender(); } return; }
  if (e.key === "ArrowLeft" && totalPages() > 1) { if (currentPage > 0) { currentPage--; doRender(); } return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openSearch(e.key); }
});
document.addEventListener("click", (e) => {
  if (ctxMenu && !ctxMenu.contains(e.target)) hideContextMenu();
  if (settingsPanel && settingsPanel.classList.contains("visible") && !settingsPanel.contains(e.target) && e.target.id !== "settingsBtn") settingsPanel.classList.remove("visible");
});

// ── Init ───────────────────────────────────────────
syncPassphrase = getSyncPassphrase();
updateSyncStatus();

setGrid();
doRender();
