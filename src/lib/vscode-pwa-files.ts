export interface VSCodePwaCatalogSample {
  name: string;
  merchant: string;
  category: string;
  priceKes: number;
  unit: string;
}

export interface VSCodeTextEntry {
  path: string;
  content: string;
}

export function createVSCodePwaEntries(
  appOrigin: string,
  defaultColabUrl = '',
  catalogSample: VSCodePwaCatalogSample[] = []
): VSCodeTextEntry[] {
  const cleanOrigin = (appOrigin || 'http://localhost:3000').replace(/\/$/, '');
  const fallbackItems =
    catalogSample.length > 0
      ? catalogSample.slice(0, 24)
      : [
          { name: 'Fresh Whole Milk 2L', merchant: 'Quickmart Supermarket', category: 'supermarket', priceKes: 295, unit: '2 Litres' },
          { name: 'Basmati Rice 2kg', merchant: 'Naivas Kilimani', category: 'supermarket', priceKes: 485, unit: '2 kg' },
          { name: 'Hass Avocados (4pk)', merchant: 'Greenspoon Kenya', category: 'organic', priceKes: 240, unit: '4 Pack' },
          { name: 'Streetwise 3 Combo', merchant: 'KFC Kenya', category: 'fast_food', priceKes: 790, unit: 'Combo' },
          { name: 'Sourdough Boule', merchant: 'Artcaffe Bakery', category: 'coffee', priceKes: 540, unit: 'Loaf' },
          { name: 'Kenyan AA Ground Coffee', merchant: 'Java House', category: 'coffee', priceKes: 980, unit: '250g' },
          { name: 'Sparkling Hibiscus Tonic', merchant: 'Oaks & Corks', category: 'drinks', priceKes: 360, unit: '500ml' },
          { name: 'Aloe Vera Body Wash', merchant: 'Carrefour Kenya', category: 'toiletries', priceKes: 650, unit: '400ml' },
        ];

  const manifestJson = {
    id: './',
    name: 'COMER — Food, Groceries & Price Comparison',
    short_name: 'COMER',
    description:
      'Compare Nairobi supermarket, organic grocery, drink, snack, toiletry & restaurant prices with offline PWA support and Colab AI search.',
    start_url: './index.html',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0C0907',
    theme_color: '#EA580C',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };

  const swJs = `/* COMER PWA Service Worker — Offline Shell, Media & Live Catalog Caching */
const VERSION = "comer-pwa-v1";
const PREFIX = "comer-pwa:" + new URL(self.registration.scope).pathname + ":";
const CACHE = PREFIX + VERSION;

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cachePut(request, response) {
  if (response && (response.ok || response.type === "opaque")) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => cachePut(request, response))
        .catch(() => caches.match(request, { ignoreSearch: true }))
    );
    return;
  }

  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => cachePut(request, res)))
    );
  }
});
`;

  const pwaIndexHtml = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
    '  <title>COMER — PWA Edition</title>',
    '  <link rel="manifest" href="manifest.json" />',
    '  <meta name="theme-color" content="#EA580C" />',
    '  <meta name="mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-title" content="COMER" />',
    '  <link rel="icon" type="image/png" sizes="192x192" href="icon-192.png" />',
    '  <link rel="apple-touch-icon" href="icon-192.png" />',
    '  <link rel="preconnect" href="https://fonts.googleapis.com" />',
    '  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />',
    '  <style>',
    '    :root { --bg: #0C0907; --surface: #16110E; --card: #1E1713; --text: #FFFAF6; --muted: #B8A99E; --border: #31251E; --accent: #FF6B00; --accent-fg: #FFFFFF; }',
    '    * { box-sizing: border-box; }',
    '    body { margin: 0; background: var(--bg); color: var(--text); font-family: "DM Sans", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }',
    '    button, input { font: inherit; }',
    '    header { position: sticky; top: 0; z-index: 20; background: rgba(12,9,7,0.92); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); }',
    '    .bar { max-width: 1120px; margin: 0 auto; padding: 12px 20px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }',
    '    .brand { display: inline-flex; align-items: center; gap: 10px; font-family: "Plus Jakarta Sans", sans-serif; font-weight: 800; font-size: 20px; letter-spacing: 0.04em; }',
    '    .brand img { width: 32px; height: 32px; border-radius: 9px; border: 1px solid var(--border); }',
    '    .brand span em { font-style: normal; color: var(--accent); }',
    '    .search-box { flex: 1; min-width: 220px; max-width: 440px; display: flex; gap: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 4px; }',
    '    .search-box input { flex: 1; background: transparent; border: none; color: var(--text); padding: 7px 10px; outline: none; font-size: 14px; }',
    '    .btn { min-height: 36px; border-radius: 10px; border: 1px solid var(--border); background: var(--card); color: var(--text); padding: 7px 14px; font-size: 13px; font-weight: 600; cursor: pointer; transition: transform 190ms cubic-bezier(0.34,1.56,0.64,1), border-color 180ms, box-shadow 180ms; }',
    '    .btn:hover { transform: translateY(-2.5px) scale(1.03); border-color: var(--accent); box-shadow: 0 10px 22px -10px rgba(255,107,0,0.45); }',
    '    .btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }',
    '    main { max-width: 1120px; margin: 0 auto; padding: 24px 20px 64px; }',
    '    .hero { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 20px; margin-bottom: 20px; }',
    '    .hero h1 { font-family: "Plus Jakarta Sans", sans-serif; margin: 0 0 6px; font-size: clamp(26px, 4vw, 40px); line-height: 1.1; }',
    '    .hero p { margin: 0; color: var(--muted); font-size: 14px; }',
    '    .status-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; color: var(--muted); }',
    '    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }',
    '    .chip { background: var(--surface); color: var(--muted); border: 1px solid var(--border); border-radius: 10px; padding: 7px 13px; font-size: 12px; font-weight: 600; cursor: pointer; text-transform: capitalize; transition: transform 180ms cubic-bezier(0.34,1.56,0.64,1), border-color 180ms, color 180ms; }',
    '    .chip:hover { transform: translateY(-2px) scale(1.03); color: var(--text); border-color: var(--accent); }',
    '    .chip.on { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }',
    '    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 14px; }',
    '    .card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 8px; transition: transform 200ms cubic-bezier(0.34,1.56,0.64,1), border-color 180ms, box-shadow 180ms; }',
    '    .card:hover { transform: translateY(-4px) scale(1.02); border-color: var(--accent); box-shadow: 0 14px 28px -14px rgba(255,107,0,0.42); }',
    '    .cat { font-size: 11px; font-weight: 700; color: var(--accent); text-transform: uppercase; letter-spacing: 0.05em; }',
    '    .title { font-family: "Plus Jakarta Sans", sans-serif; font-weight: 700; font-size: 16px; }',
    '    .merchant { font-size: 13px; color: var(--muted); }',
    '    .price-row { margin-top: auto; padding-top: 8px; border-top: 1px solid var(--border); display: flex; align-items: baseline; justify-content: space-between; }',
    '    .price { font-family: "JetBrains Mono", monospace; font-size: 17px; font-weight: 700; color: var(--accent); }',
    '    .unit { font-size: 12px; color: var(--muted); }',
    '    .tunnel-bar { margin-top: 16px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }',
    '    .tunnel-bar input { flex: 1; min-width: 200px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 9px; padding: 7px 10px; font-size: 12px; }',
    '  </style>',
    '</head>',
    '<body>',
    '  <header>',
    '    <div class="bar">',
    '      <div class="brand"><img src="icon-192.png" alt="COMER" /><span>COMER <em>PWA</em></span></div>',
    '      <div class="search-box">',
    '        <input id="q" placeholder="Search milk, avocados, burgers, toiletries..." />',
    '        <button id="clearBtn" class="btn">Reset</button>',
    '      </div>',
    '      <button id="installBtn" class="btn btn-primary" style="display:none">Install COMER App</button>',
    '    </div>',
    '  </header>',
    '  <main>',
    '    <section class="hero">',
    '      <div>',
    '        <h1>COMER Nairobi · Offline-Ready PWA</h1>',
    '        <p>Live food, grocery &amp; price comparison storefront synced from your VS Code workspace.</p>',
    '      </div>',
    '      <div class="status-bar">',
    '        <span id="netStatus">Online</span>',
    '        <span>·</span>',
    '        <span id="quoteCount">Loading quotes...</span>',
    '      </div>',
    '    </section>',
    '    <div class="tunnel-bar">',
    '      <input id="serverInput" placeholder="COMER API or Colab URL (https://...)" />',
    '      <button id="syncBtn" class="btn">Sync Live Prices</button>',
    '    </div>',
    '    <div id="chips" class="chips" style="margin-top:18px"></div>',
    '    <div id="grid" class="grid"></div>',
    '  </main>',
    '  <script>',
    `    const DEFAULT_SERVER = ${JSON.stringify(cleanOrigin)};`,
    `    const DEFAULT_COLAB = ${JSON.stringify(defaultColabUrl)};`,
    `    const FALLBACK_ITEMS = ${JSON.stringify(fallbackItems)};`,
    '    const STORAGE_KEY = "comer_vscode_pwa_cache_v1";',
    '    let items = FALLBACK_ITEMS.slice();',
    '    let activeCategory = "all";',
    '    let deferredInstall = null;',
    '',
    '    const $ = (id) => document.getElementById(id);',
    '    const urlParams = new URLSearchParams(location.search);',
    '    const savedServer = localStorage.getItem("comer_pwa_server") || urlParams.get("server") || DEFAULT_SERVER;',
    '    $("serverInput").value = savedServer;',
    '    if (urlParams.get("server")) {',
    '      localStorage.setItem("comer_pwa_server", urlParams.get("server"));',
    '      history.replaceState(null, "", location.pathname);',
    '    }',
    '',
    '    window.addEventListener("beforeinstallprompt", (e) => {',
    '      e.preventDefault();',
    '      deferredInstall = e;',
    '      $("installBtn").style.display = "inline-flex";',
    '    });',
    '    $("installBtn").onclick = async () => {',
    '      if (!deferredInstall) return;',
    '      await deferredInstall.prompt();',
    '      deferredInstall = null;',
    '      $("installBtn").style.display = "none";',
    '    };',
    '',
    '    function updateOnlineBadge() {',
    '      $("netStatus").textContent = navigator.onLine ? "Online · Synced" : "Offline · Cached Catalog";',
    '    }',
    '    window.addEventListener("online", updateOnlineBadge);',
    '    window.addEventListener("offline", updateOnlineBadge);',
    '    updateOnlineBadge();',
    '',
    '    function render() {',
    '      const query = $("q").value.trim().toLowerCase();',
    '      const cats = ["all", ...new Set(items.map((i) => i.category))];',
    '      const chipsEl = $("chips");',
    '      chipsEl.innerHTML = "";',
    '      cats.forEach((cat) => {',
    '        const btn = document.createElement("button");',
    '        btn.className = "chip" + (cat === activeCategory ? " on" : "");',
    '        btn.textContent = cat.replace("_", " ");',
    '        btn.onclick = () => { activeCategory = cat; render(); };',
    '        chipsEl.appendChild(btn);',
    '      });',
    '      const filtered = items.filter((item) => {',
    '        const matchCat = activeCategory === "all" || item.category === activeCategory;',
    '        const matchQ = !query || (item.name + " " + item.merchant + " " + item.category).toLowerCase().includes(query);',
    '        return matchCat && matchQ;',
    '      });',
    '      $("quoteCount").textContent = filtered.length + " live items";',
    '      const gridEl = $("grid");',
    '      gridEl.innerHTML = "";',
    '      filtered.forEach((item) => {',
    '        const card = document.createElement("article");',
    '        card.className = "card";',
    '        const cEl = document.createElement("div"); cEl.className = "cat"; cEl.textContent = item.category.replace("_", " ");',
    '        const tEl = document.createElement("div"); tEl.className = "title"; tEl.textContent = item.name;',
    '        const mEl = document.createElement("div"); mEl.className = "merchant"; mEl.textContent = item.merchant;',
    '        const row = document.createElement("div"); row.className = "price-row";',
    '        const pEl = document.createElement("span"); pEl.className = "price"; pEl.textContent = "KES " + Number(item.priceKes).toLocaleString();',
    '        const uEl = document.createElement("span"); uEl.className = "unit"; uEl.textContent = item.unit || "";',
    '        row.appendChild(pEl); row.appendChild(uEl);',
    '        card.appendChild(cEl); card.appendChild(tEl); card.appendChild(mEl); card.appendChild(row);',
    '        gridEl.appendChild(card);',
    '      });',
    '    }',
    '',
    '    async function syncLiveCatalog() {',
    '      const target = ($("serverInput").value || DEFAULT_SERVER).replace(/\\/$/, "");',
    '      localStorage.setItem("comer_pwa_server", target);',
    '      try {',
    '        const res = await fetch(target + "/api/catalog");',
    '        if (!res.ok) throw new Error("HTTP " + res.status);',
    '        const data = await res.json();',
    '        if (Array.isArray(data.priceQuotes) && data.priceQuotes.length > 0) {',
    '          items = data.priceQuotes.slice(0, 80).map((q) => ({',
    '            name: q.itemName,',
    '            merchant: q.merchantName,',
    '            category: q.merchantType || "supermarket",',
    '            priceKes: q.priceKes,',
    '            unit: q.unitSize || "Item",',
    '          }));',
    '          localStorage.setItem(STORAGE_KEY, JSON.stringify(items));',
    '          render();',
    '        }',
    '      } catch {',
    '        try {',
    '          const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");',
    '          if (Array.isArray(cached) && cached.length > 0) items = cached;',
    '        } catch {}',
    '        render();',
    '      }',
    '    }',
    '',
    '    $("q").oninput = render;',
    '    $("clearBtn").onclick = () => { $("q").value = ""; activeCategory = "all"; render(); };',
    '    $("syncBtn").onclick = syncLiveCatalog;',
    '    render();',
    '    syncLiveCatalog();',
    '    if ("serviceWorker" in navigator && window.isSecureContext && location.protocol.startsWith("http")) {',
    '      navigator.serviceWorker.register("sw.js").catch(() => {});',
    '    }',
    '  </scr' + 'ipt>',
    '</body>',
    '</html>',
  ].join('\n');

  const pwaServerJs = `/* Zero-dependency local HTTP server for testing COMER PWA inside VS Code */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 4173);
const PWA_DIR = path.join(__dirname, 'pwa');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\\/+/, '');
  const filePath = path.join(PWA_DIR, relPath);
  if (!filePath.startsWith(PWA_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('COMER PWA running at http://localhost:' + PORT);
});
`;

  const vscodePackageJson = {
    name: 'comer-pwa-vscode',
    displayName: 'COMER PWA Edition for VS Code',
    description:
      'Run and inspect the offline-capable COMER Food, Groceries & Price Comparison PWA directly inside VS Code with manifest, service worker, and local preview server.',
    version: '1.0.0',
    publisher: 'comer-labs',
    engines: { vscode: '^1.85.0' },
    categories: ['Other', 'Debuggers'],
    activationEvents: ['onStartupFinished'],
    main: './extension.js',
    contributes: {
      commands: [
        {
          command: 'comerPwa.previewInBrowser',
          title: 'COMER PWA: Start Local PWA Server & Open Preview',
        },
        {
          command: 'comerPwa.openEmbeddedPanel',
          title: 'COMER PWA: Open Embedded Storefront Panel',
        },
        {
          command: 'comerPwa.syncManifestCatalog',
          title: 'COMER PWA: Sync Live Prices from COMER Server',
        },
      ],
      configuration: {
        title: 'COMER PWA',
        properties: {
          'comerPwa.serverUrl': {
            type: 'string',
            default: cleanOrigin,
            description: 'COMER API origin for live price updates.',
          },
          'comerPwa.colabTunnelUrl': {
            type: 'string',
            default: defaultColabUrl,
            description: 'Optional Google Colab Cloudflare Tunnel URL.',
          },
          'comerPwa.port': {
            type: 'number',
            default: 4173,
            description: 'Local HTTP port used to serve the COMER PWA bundle.',
          },
        },
      },
    },
  };

  const extensionJs = `const vscode = require('vscode');
const http = require('http');
const fs = require('fs');
const path = require('path');

let localServer = null;

function startPwaHttpServer(pwaDir, port) {
  return new Promise((resolve, reject) => {
    if (localServer) {
      return resolve('http://localhost:' + port);
    }
    const mime = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/manifest+json; charset=utf-8',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
    };
    localServer = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\\/+/, '');
      const target = path.join(pwaDir, rel);
      if (!target.startsWith(pwaDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(target, (err, buf) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    localServer.on('error', reject);
    localServer.listen(port, '127.0.0.1', () => resolve('http://localhost:' + port));
  });
}

function activate(context) {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 99);
  statusBar.command = 'comerPwa.previewInBrowser';
  statusBar.text = '$(device-mobile) COMER PWA';
  statusBar.tooltip = 'Launch COMER PWA Local Preview & Service Worker';
  statusBar.show();
  context.subscriptions.push(statusBar);

  const pwaDir = path.join(context.extensionPath, 'pwa');

  const previewCmd = vscode.commands.registerCommand('comerPwa.previewInBrowser', async () => {
    const config = vscode.workspace.getConfiguration('comerPwa');
    const port = Number(config.get('port') || 4173);
    try {
      const url = await startPwaHttpServer(pwaDir, port);
      const colab = String(config.get('colabTunnelUrl') || '').trim();
      const target = colab ? url + '/?server=' + encodeURIComponent(colab) : url;
      await vscode.env.openExternal(vscode.Uri.parse(target));
      vscode.window.showInformationMessage('COMER PWA serving at ' + url + ' (manifest + service worker active)');
    } catch (err) {
      vscode.window.showErrorMessage('Failed to launch COMER PWA server: ' + err.message);
    }
  });

  const panelCmd = vscode.commands.registerCommand('comerPwa.openEmbeddedPanel', async () => {
    const panel = vscode.window.createWebviewPanel(
      'comerPwaView',
      'COMER PWA · Embedded Storefront',
      vscode.ViewColumn.One,
      { enableScripts: true }
    );
    const htmlPath = path.join(pwaDir, 'index.html');
    panel.webview.html = fs.readFileSync(htmlPath, 'utf8');
  });

  const syncCmd = vscode.commands.registerCommand('comerPwa.syncManifestCatalog', async () => {
    const config = vscode.workspace.getConfiguration('comerPwa');
    const serverUrl = String(config.get('serverUrl') || '${cleanOrigin}').replace(/\\/$/, '');
    try {
      const res = await fetch(serverUrl + '/api/catalog');
      const data = await res.json();
      const outPath = path.join(pwaDir, 'catalog-snapshot.json');
      fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
      const doc = await vscode.workspace.openTextDocument(outPath);
      await vscode.window.showTextDocument(doc);
      vscode.window.showInformationMessage('Synced live COMER catalog into pwa/catalog-snapshot.json');
    } catch (err) {
      vscode.window.showErrorMessage('Unable to sync catalog: ' + err.message);
    }
  });

  context.subscriptions.push(previewCmd, panelCmd, syncCmd);
}

function deactivate() {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
}

module.exports = { activate, deactivate };
`;

  const launchJson = {
    version: '0.2.0',
    configurations: [
      {
        name: 'Run COMER PWA Extension in VS Code',
        type: 'extensionHost',
        request: 'launch',
        args: ['--extensionDevelopmentPath=${workspaceFolder}'],
      },
    ],
  };

  const tasksJson = {
    version: '2.0.0',
    tasks: [
      {
        label: 'Serve COMER PWA (localhost:4173)',
        type: 'shell',
        command: 'node pwa-server.js',
        problemMatcher: [],
      },
    ],
  };

  const readme = `# COMER PWA Edition for VS Code

This ZIP packages the installable **COMER Progressive Web App (PWA)** alongside a ready-to-run **VS Code Extension** and zero-dependency local server.

## Included Files
- \`pwa/index.html\` — Offline-capable COMER PWA storefront with live Nairobi price comparison & hover animations
- \`pwa/manifest.json\` — Web App Manifest (\`#EA580C\` COMER orange, \`standalone\`, portrait)
- \`pwa/sw.js\` — Service worker caching the PWA shell, fonts, and live catalog
- \`pwa/icon-192.png\`, \`pwa/icon-512.png\`, \`pwa/icon-maskable-512.png\` — COMER app icons
- \`extension.js\` & \`package.json\` — VS Code Extension commands to launch and preview the PWA
- \`pwa-server.js\` — Zero-dependency Node server for instant localhost PWA testing

## Quick Start in VS Code
1. Unzip \`comer-pwa-vscode.zip\` and open the \`comer-pwa-vscode\` folder in VS Code.
2. Press **F5** to launch the Extension Development Host, then run **COMER PWA: Start Local PWA Server & Open Preview** from the Command Palette.
3. Or run \`node pwa-server.js\` in the VS Code terminal and open \`http://localhost:4173\` in Chrome/Edge to install COMER directly to your desktop or Android device.
`;

  return [
    { path: 'comer-pwa-vscode/package.json', content: JSON.stringify(vscodePackageJson, null, 2) },
    { path: 'comer-pwa-vscode/extension.js', content: extensionJs },
    { path: 'comer-pwa-vscode/pwa-server.js', content: pwaServerJs },
    { path: 'comer-pwa-vscode/README.md', content: readme },
    { path: 'comer-pwa-vscode/.vscodeignore', content: 'node_modules/**\n' },
    { path: 'comer-pwa-vscode/.vscode/launch.json', content: JSON.stringify(launchJson, null, 2) },
    { path: 'comer-pwa-vscode/.vscode/tasks.json', content: JSON.stringify(tasksJson, null, 2) },
    { path: 'comer-pwa-vscode/pwa/index.html', content: pwaIndexHtml },
    { path: 'comer-pwa-vscode/pwa/manifest.json', content: JSON.stringify(manifestJson, null, 2) },
    { path: 'comer-pwa-vscode/pwa/sw.js', content: swJs },
  ];
}
