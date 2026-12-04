import { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Loader2,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { createVSCodePwaEntries, type VSCodePwaCatalogSample } from '../lib/vscode-pwa-files';
import type { ColabStatus, PriceQuote } from '../types/kula';

interface VSCodeExtensionViewProps {
  colab: ColabStatus;
  priceQuotes: PriceQuote[];
}

type VSCodeEdition = 'pwa' | 'automation';

interface ReadyDownload {
  filename: string;
  url: string;
  sizeBytes: number;
  fileCount: number;
  source: 'server' | 'client';
}

function hasZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength > 256 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05)
  );
}

async function buildClientPwaZipBytes(
  origin: string,
  colabUrl: string,
  priceQuotes: PriceQuote[]
): Promise<{ bytes: Uint8Array; fileCount: number }> {
  const zip = new JSZip();
  const sample: VSCodePwaCatalogSample[] = priceQuotes.slice(0, 24).map((q) => ({
    name: q.itemName,
    merchant: q.merchantName,
    category: q.categoryGroup,
    priceKes: q.priceKes,
    unit: q.unitSize,
  }));

  const entries = createVSCodePwaEntries(origin, colabUrl, sample);
  for (const entry of entries) {
    zip.file(entry.path, entry.content);
  }

  const icons: Array<{ url: string; dest: string }> = [
    { url: '/pwa-192x192.png', dest: 'comer-pwa-vscode/pwa/icon-192.png' },
    { url: '/pwa-512x512.png', dest: 'comer-pwa-vscode/pwa/icon-512.png' },
    { url: '/pwa-maskable-512x512.png', dest: 'comer-pwa-vscode/pwa/icon-maskable-512.png' },
  ];
  await Promise.all(
    icons.map(async ({ url, dest }) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          zip.file(dest, new Uint8Array(buf));
        }
      } catch {
        // Optional icon fetch fallback
      }
    })
  );

  const fileCount = Object.keys(zip.files).length;
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { bytes, fileCount };
}

async function buildClientAutomationZipBytes(
  origin: string,
  colabUrl: string
): Promise<{ bytes: Uint8Array; fileCount: number }> {
  const zip = new JSZip();
  const cleanOrigin = origin.replace(/\/$/, '');
  const packageJson = {
    name: 'comer-price-automation',
    displayName: 'COMER Price Comparison & Visual Automation',
    description:
      'Compare supermarket, organic grocery, drink, snack, toiletry, and restaurant prices in real time and connect to your Google Colab Ollama tunnel from VS Code.',
    version: '2.0.0',
    publisher: 'comer-labs',
    engines: { vscode: '^1.85.0' },
    categories: ['Other', 'Data Science'],
    activationEvents: ['onStartupFinished'],
    main: './extension.js',
    contributes: {
      commands: [
        { command: 'comer.openVisualMatrix', title: 'COMER: Open Real-Time Price Matrix' },
        { command: 'comer.connectColabTunnel', title: 'COMER: Connect Google Colab Ollama Tunnel' },
        { command: 'comer.runVisualScan', title: 'COMER: Run Visual Storefront Price Scan' },
      ],
      configuration: {
        title: 'COMER Automation',
        properties: {
          'comer.serverUrl': {
            type: 'string',
            default: cleanOrigin,
            description: 'COMER backend URL for live price feeds.',
          },
          'comer.colabTunnelUrl': {
            type: 'string',
            default: colabUrl,
            description: 'Google Colab Cloudflare Quick Tunnel URL.',
          },
        },
      },
    },
  };

  const extensionJs = `const vscode = require('vscode');
function activate(context) {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'comer.openVisualMatrix';
  statusBar.text = '$(pulse) COMER Prices';
  statusBar.show();
  context.subscriptions.push(statusBar);

  const scanCmd = vscode.commands.registerCommand('comer.runVisualScan', async () => {
    const config = vscode.workspace.getConfiguration('comer');
    const serverUrl = (config.get('serverUrl') || '${cleanOrigin}').replace(/\\/$/, '');
    const res = await fetch(serverUrl + '/api/catalog');
    const catalog = await res.json();
    const doc = await vscode.workspace.openTextDocument({
      language: 'json',
      content: JSON.stringify({ scannedAt: new Date().toISOString(), quotes: catalog.priceQuotes || [] }, null, 2),
    });
    await vscode.window.showTextDocument(doc);
  });

  const matrixCmd = vscode.commands.registerCommand('comer.openVisualMatrix', async () => {
    const panel = vscode.window.createWebviewPanel('comerVisualMatrix', 'COMER · Live Price Matrix', vscode.ViewColumn.One, { enableScripts: true });
    const config = vscode.workspace.getConfiguration('comer');
    const serverUrl = (config.get('serverUrl') || '${cleanOrigin}').replace(/\\/$/, '');
    let quotes = [];
    try {
      const res = await fetch(serverUrl + '/api/catalog');
      const data = await res.json();
      quotes = data.priceQuotes || [];
    } catch {}
    panel.webview.html = '<!doctype html><html><body style="font-family:system-ui;background:#09090b;color:#fafafa;padding:20px"><h1>COMER Live Price Matrix</h1><p>Loaded ' + quotes.length + ' quotes from ' + serverUrl + '</p></body></html>';
  });

  context.subscriptions.push(scanCmd, matrixCmd);
}
function deactivate() {}
module.exports = { activate, deactivate };
`;

  const readme = `# COMER Price Comparison & Visual Automation (VS Code Extension)

1. Unzip \`comer-price-automation-vscode.zip\`.
2. Open the \`comer-price-automation\` folder in VS Code and press **F5**.
`;

  zip.file('comer-price-automation/package.json', JSON.stringify(packageJson, null, 2));
  zip.file('comer-price-automation/extension.js', extensionJs);
  zip.file('comer-price-automation/README.md', readme);
  zip.file('comer-price-automation/.vscodeignore', 'node_modules/**\n');

  const fileCount = Object.keys(zip.files).length;
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { bytes, fileCount };
}

export function VSCodeExtensionView({ colab, priceQuotes }: VSCodeExtensionViewProps) {
  const [edition, setEdition] = useState<VSCodeEdition>('pwa');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [downloadingTarget, setDownloadingTarget] = useState<VSCodeEdition | null>(null);
  const [readyDownload, setReadyDownload] = useState<ReadyDownload | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
      }
    };
  }, []);

  const encodedColab = encodeURIComponent(colab.url || '');
  const pwaDownloadHref = `/api/vscode-pwa/download?colab=${encodedColab}`;
  const automationDownloadHref = `/api/vscode-extension/download?colab=${encodedColab}`;

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => {
        setCopiedCmd((prev) => (prev === cmd ? null : prev));
      }, 1800);
    } catch {
      setCopiedCmd(cmd);
      window.setTimeout(() => {
        setCopiedCmd((prev) => (prev === cmd ? null : prev));
      }, 1800);
    }
  };

  const triggerZipDownload = async (target: VSCodeEdition) => {
    const filename =
      target === 'pwa' ? 'comer-pwa-vscode.zip' : 'comer-price-automation-vscode.zip';
    const endpoint = target === 'pwa' ? pwaDownloadHref : automationDownloadHref;

    setDownloadingTarget(target);
    setDownloadError(null);

    try {
      let finalBytes: Uint8Array | null = null;
      let fileCount = 0;
      let source: 'server' | 'client' = 'server';

      // 1. Try server endpoint first and verify it returned a real, non-empty PKZIP archive
      try {
        const res = await fetch(endpoint, { cache: 'no-store', credentials: 'same-origin' });
        if (res.ok) {
          const buf = await res.arrayBuffer();
          const candidate = new Uint8Array(buf);
          if (hasZipSignature(candidate)) {
            const parsed = await JSZip.loadAsync(candidate);
            const nonDirFiles = Object.values(parsed.files).filter((f) => !f.dir);
            if (nonDirFiles.length >= 3) {
              finalBytes = candidate;
              fileCount = nonDirFiles.length;
              source = 'server';
            }
          }
        }
      } catch {
        // Fallback to browser-side JSZip generation below
      }

      // 2. Client-side JSZip fallback guarantees the downloaded .zip is never empty
      if (!finalBytes) {
        const origin = window.location.origin;
        const built =
          target === 'pwa'
            ? await buildClientPwaZipBytes(origin, colab.url || '', priceQuotes)
            : await buildClientAutomationZipBytes(origin, colab.url || '');
        finalBytes = built.bytes;
        fileCount = built.fileCount;
        source = 'client';
      }

      const blobBytes = new Uint8Array(finalBytes.byteLength);
      blobBytes.set(finalBytes);
      const blob = new Blob([blobBytes.buffer], { type: 'application/zip' });
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(blob);
      lastBlobUrlRef.current = blobUrl;

      setReadyDownload({
        filename,
        url: blobUrl,
        sizeBytes: blob.size,
        fileCount,
        source,
      });

      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to package VS Code zip.');
    } finally {
      setDownloadingTarget(null);
    }
  };

  const pwaPreviewPayload = JSON.stringify(
    {
      package: 'comer-pwa-vscode',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#EA580C',
      background_color: '#0C0907',
      localServerPort: 4173,
      serviceWorker: 'pwa/sw.js (NetworkFirst + Offline Cache)',
      colabTunnel: colab.connected ? colab.url : 'Gateway fallback ready',
      syncedCatalogQuotes: priceQuotes.length,
      sampleItems: priceQuotes.slice(0, 4).map((q) => ({
        name: q.itemName,
        merchant: q.merchantName,
        priceKes: q.priceKes,
        unit: q.unitSize,
      })),
    },
    null,
    2
  );

  const automationSamplePayload = JSON.stringify(
    {
      colabTunnel: colab.connected ? colab.url : 'Not connected (using gateway fallback)',
      totalQuotes: priceQuotes.length,
      sample: priceQuotes.slice(0, 4).map((q) => ({
        sku: q.canonicalSku,
        merchant: q.merchantName,
        priceKes: q.priceKes,
        unit: q.unitSize,
      })),
    },
    null,
    2
  );

  const pwaCommands = [
    {
      title: 'COMER PWA: Start Local PWA Server & Open Preview',
      desc: 'Serves pwa/index.html, manifest.json, and sw.js on localhost:4173 so Chrome or Edge can install COMER directly.',
    },
    {
      title: 'COMER PWA: Open Embedded Storefront Panel',
      desc: 'Opens the dark COMER PWA storefront inside a VS Code Webview tab with live search and hover animations.',
    },
    {
      title: 'COMER PWA: Sync Live Prices from COMER Server',
      desc: 'Fetches /api/catalog and writes an offline pwa/catalog-snapshot.json bundle into your workspace.',
    },
  ];

  const automationCommands = [
    {
      title: 'COMER: Connect Google Colab Ollama Tunnel',
      desc: 'Prompts for your trycloudflare.com URL and tests /api/tags directly from the VS Code status bar.',
    },
    {
      title: 'COMER: Open Real-Time Price Matrix',
      desc: 'Opens an interactive Webview table inside VS Code displaying live supermarket and fast-food price quotes synced with Cloud SQL.',
    },
    {
      title: 'COMER: Run Visual Storefront Price Scan',
      desc: 'Streams normalized price quotes into a formatted JSON editor tab for automation scripts.',
    },
  ];

  return (
    <div className="space-y-8 pb-12">
      <section className="border-b border-[var(--border)] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--accent)]">
            VS Code Companion Extensions · PWA Storefront &amp; Price Automation
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)]">
            COMER for VS Code
          </h1>
          <p className="text-sm text-[var(--muted)] max-w-2xl">
            Download the installable COMER PWA edition for VS Code with offline Service Worker &amp;
            local server, or grab the real-time supermarket price automation extension.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start shrink-0">
          <button
            type="button"
            disabled={downloadingTarget !== null}
            onClick={() => void triggerZipDownload('pwa')}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            {downloadingTarget === 'pwa' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Smartphone className="w-4 h-4" />
            )}
            <span>
              {downloadingTarget === 'pwa' ? 'Packaging COMER PWA...' : 'Download COMER PWA (.zip)'}
            </span>
          </button>

          <button
            type="button"
            disabled={downloadingTarget !== null}
            onClick={() => void triggerZipDownload('automation')}
            className="min-h-[42px] px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] disabled:opacity-60 text-[var(--text)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {downloadingTarget === 'automation' ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            ) : (
              <Download className="w-4 h-4 text-[var(--accent)]" />
            )}
            <span>
              {downloadingTarget === 'automation'
                ? 'Packaging Extension...'
                : 'Download Price Extension (.zip)'}
            </span>
          </button>
        </div>
      </section>

      {readyDownload && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-[var(--text)] font-medium">
              Verified <code className="font-mono text-xs">{readyDownload.filename}</code> (
              {Math.max(1, Math.round(readyDownload.sizeBytes / 1024))} KB ·{' '}
              {readyDownload.fileCount} files)
            </span>
          </div>
          <a
            href={readyDownload.url}
            download={readyDownload.filename}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save Again</span>
          </a>
        </div>
      )}

      {downloadError && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          {downloadError}
        </div>
      )}

      <div
        role="tablist"
        aria-label="VS Code Package Editions"
        className="inline-flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={edition === 'pwa'}
          onClick={() => setEdition('pwa')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
            edition === 'pwa'
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
              : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--card)]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>COMER PWA Replica (.zip)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={edition === 'automation'}
          onClick={() => setEdition('automation')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
            edition === 'automation'
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
              : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--card)]'
          }`}
        >
          <Terminal className="w-4 h-4" />
          <span>Price Automation Extension (.zip)</span>
        </button>
      </div>

      {edition === 'pwa' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FolderArchive className="w-5 h-5 text-[var(--accent)]" />
                <h2 className="text-lg font-bold">COMER PWA Commands &amp; Bundle</h2>
              </div>
              <button
                type="button"
                disabled={downloadingTarget !== null}
                onClick={() => void triggerZipDownload('pwa')}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.zip</span>
              </button>
            </div>

            <div className="space-y-3 text-sm">
              {pwaCommands.map((cmd) => {
                const isCopied = copiedCmd === cmd.title;
                return (
                  <button
                    key={cmd.title}
                    type="button"
                    onClick={() => void handleCopyCommand(cmd.title)}
                    className="w-full text-left p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-xs font-semibold text-[var(--accent)]">
                        {cmd.title}
                      </p>
                      <span className="text-[11px] font-medium text-[var(--muted)] inline-flex items-center gap-1 shrink-0">
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100" />
                            <span>Copy</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-1">{cmd.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <FileCode2 className="w-4 h-4 text-[var(--accent)]" />
                <span>Included PWA &amp; VS Code Files</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-[var(--muted)]">
                <span>pwa/index.html</span>
                <span>pwa/manifest.json</span>
                <span>pwa/sw.js</span>
                <span>pwa/icon-192.png &amp; 512</span>
                <span>extension.js</span>
                <span>pwa-server.js</span>
                <span>package.json</span>
                <span>.vscode/launch.json</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border)] text-xs text-[var(--muted)] space-y-1">
              <p className="font-semibold text-[var(--text)]">How to run COMER PWA in VS Code:</p>
              <p>
                1. Download and unzip <code className="font-mono">comer-pwa-vscode.zip</code>.
              </p>
              <p>
                2. Open the <code className="font-mono">comer-pwa-vscode</code> folder in VS Code
                and press <code className="font-mono">F5</code> (or run{' '}
                <code className="font-mono">node pwa-server.js</code> for{' '}
                <code className="font-mono">localhost:4173</code>).
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Code2 className="w-5 h-5 text-[var(--accent)]" />
              <h2 className="text-lg font-bold">COMER PWA Manifest &amp; Catalog Feed</h2>
            </div>
            <pre className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-mono overflow-x-auto slim-scroll text-[var(--text)] leading-relaxed">
              {pwaPreviewPayload}
            </pre>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Terminal className="w-5 h-5 text-[var(--accent)]" />
                <h2 className="text-lg font-bold">Included Commands &amp; Setup</h2>
              </div>
              <button
                type="button"
                disabled={downloadingTarget !== null}
                onClick={() => void triggerZipDownload('automation')}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.zip</span>
              </button>
            </div>

            <div className="space-y-3 text-sm">
              {automationCommands.map((cmd) => {
                const isCopied = copiedCmd === cmd.title;
                return (
                  <button
                    key={cmd.title}
                    type="button"
                    onClick={() => void handleCopyCommand(cmd.title)}
                    className="w-full text-left p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-xs font-semibold text-[var(--accent)]">
                        {cmd.title}
                      </p>
                      <span className="text-[11px] font-medium text-[var(--muted)] inline-flex items-center gap-1 shrink-0">
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100" />
                            <span>Copy</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-1">{cmd.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[var(--border)] text-xs text-[var(--muted)] space-y-1">
              <p className="font-semibold text-[var(--text)]">How to launch in VS Code:</p>
              <p>
                1. Download and unzip{' '}
                <code className="font-mono">comer-price-automation-vscode.zip</code>.
              </p>
              <p>
                2. Open the <code className="font-mono">comer-price-automation</code> folder in VS
                Code and press <code className="font-mono">F5</code>.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Code2 className="w-5 h-5 text-[var(--accent)]" />
              <h2 className="text-lg font-bold">Live Extension JSON Feed Preview</h2>
            </div>
            <pre className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-mono overflow-x-auto slim-scroll text-[var(--text)] leading-relaxed">
              {automationSamplePayload}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
