import JSZip from 'jszip';

export async function buildVSCodeExtensionZip(appOrigin: string, defaultColabUrl = ''): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('comer-price-automation')!;

  const packageJson = {
    name: 'comer-price-automation',
    displayName: 'COMER Price Comparison & Visual Automation',
    description:
      'Compare supermarket, organic grocery, drink, snack, toiletry, and restaurant prices in real time, connect to your Google Colab Ollama tunnel, and run visual storefront DOM automation directly from VS Code.',
    version: '2.0.0',
    publisher: 'comer-labs',
    engines: {
      vscode: '^1.85.0',
    },
    categories: ['Other', 'Data Science'],
    activationEvents: ['onStartupFinished'],
    main: './extension.js',
    contributes: {
      commands: [
        {
          command: 'comer.openVisualMatrix',
          title: 'COMER: Open Real-Time Price Matrix',
        },
        {
          command: 'comer.connectColabTunnel',
          title: 'COMER: Connect Google Colab Ollama Tunnel',
        },
        {
          command: 'comer.runVisualScan',
          title: 'COMER: Run Visual Storefront Price Scan',
        },
      ],
      configuration: {
        title: 'COMER Automation',
        properties: {
          'comer.serverUrl': {
            type: 'string',
            default: appOrigin,
            description: 'COMER backend URL for live supermarket, grocery, and restaurant price feeds.',
          },
          'comer.colabTunnelUrl': {
            type: 'string',
            default: defaultColabUrl,
            description: 'Google Colab Cloudflare Quick Tunnel URL (https://xxxx.trycloudflare.com).',
          },
        },
      },
    },
  };

  const extensionJs = `const vscode = require('vscode');

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'comer.openVisualMatrix';
  statusBar.text = '$(pulse) COMER Prices';
  statusBar.tooltip = 'Open COMER Real-Time Price Matrix & Visual Automation';
  statusBar.show();
  context.subscriptions.push(statusBar);

  const connectCmd = vscode.commands.registerCommand('comer.connectColabTunnel', async () => {
    const config = vscode.workspace.getConfiguration('comer');
    const current = config.get('colabTunnelUrl') || '';
    const url = await vscode.window.showInputBox({
      prompt: 'Paste your Google Colab Cloudflare Tunnel URL',
      placeHolder: 'https://xxxx.trycloudflare.com',
      value: current,
    });
    if (!url) return;
    await config.update('colabTunnelUrl', url.trim(), vscode.ConfigurationTarget.Global);
    const serverUrl = (config.get('serverUrl') || '${appOrigin}').replace(/\\/$/, '');
    try {
      const res = await fetch(serverUrl + '/api/colab/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ colabUrl: url.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        statusBar.text = '$(check) COMER: qwen3:8b';
        vscode.window.showInformationMessage('COMER connected to Colab Ollama: ' + (data.models || []).join(', '));
      } else {
        vscode.window.showWarningMessage('Colab tunnel check failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      vscode.window.showErrorMessage('Unable to reach COMER gateway: ' + err.message);
    }
  });

  const scanCmd = vscode.commands.registerCommand('comer.runVisualScan', async () => {
    const config = vscode.workspace.getConfiguration('comer');
    const serverUrl = (config.get('serverUrl') || '${appOrigin}').replace(/\\/$/, '');
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'COMER Visual Automation: Scanning supermarket & restaurant prices...' },
      async () => {
        const res = await fetch(serverUrl + '/api/catalog');
        const catalog = await res.json();
        const quotes = catalog.priceQuotes || [];
        const doc = await vscode.workspace.openTextDocument({
          language: 'json',
          content: JSON.stringify({ scannedAt: new Date().toISOString(), totalQuotes: quotes.length, quotes }, null, 2),
        });
        await vscode.window.showTextDocument(doc);
      }
    );
  });

  const matrixCmd = vscode.commands.registerCommand('comer.openVisualMatrix', async () => {
    const panel = vscode.window.createWebviewPanel(
      'comerVisualMatrix',
      'COMER · Live Price Matrix',
      vscode.ViewColumn.One,
      { enableScripts: true }
    );
    const config = vscode.workspace.getConfiguration('comer');
    const serverUrl = (config.get('serverUrl') || '${appOrigin}').replace(/\\/$/, '');
    const colabUrl = config.get('colabTunnelUrl') || '';
    let quotes = [];
    try {
      const res = await fetch(serverUrl + '/api/catalog');
      const data = await res.json();
      quotes = data.priceQuotes || [];
    } catch {
      quotes = [];
    }
    panel.webview.html = renderWebviewHtml(quotes, serverUrl, colabUrl);
  });

  context.subscriptions.push(connectCmd, scanCmd, matrixCmd);
}

function renderWebviewHtml(quotes, serverUrl, colabUrl) {
  const rows = quotes
    .map(
      (q) =>
        '<tr><td>' +
        escapeHtml(q.itemName) +
        '</td><td>' +
        escapeHtml(q.merchantName) +
        '</td><td>' +
        escapeHtml(q.merchantType) +
        '</td><td style="font-family:monospace;font-weight:600">KES ' +
        Number(q.priceKes).toLocaleString() +
        '</td><td>' +
        escapeHtml(q.unitSize) +
        '</td></tr>'
    )
    .join('');

  return '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'body{font-family:system-ui,-apple-system,sans-serif;padding:20px;color:#e4e4e7;background:#09090b;}' +
    'h1{font-size:20px;margin:0 0 6px;color:#fafafa;} p{color:#a1a1aa;font-size:13px;margin:0 0 16px;}' +
    '.meta{font-family:monospace;font-size:12px;padding:10px 12px;border:1px solid #27272a;border-radius:8px;margin-bottom:16px;background:#141417;}' +
    'table{width:100%;border-collapse:collapse;font-size:13px;} th,td{text-align:left;padding:10px;border-bottom:1px solid #27272a;}' +
    'th{color:#a1a1aa;font-weight:600;} .accent{color:#06C167;}' +
    '</style></head><body>' +
    '<h1>COMER <span class="accent">Visual Price Matrix</span></h1>' +
    '<p>Real-time supermarket, organic grocery, drink, snack, toiletry &amp; restaurant quotes synced from COMER gateway.</p>' +
    '<div class="meta">Gateway: ' + escapeHtml(serverUrl) + ' · Colab: ' + escapeHtml(colabUrl || 'Not configured') + '</div>' +
    '<table><thead><tr><th>Item</th><th>Merchant</th><th>Type</th><th>Price</th><th>Unit</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></body></html>';
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function deactivate() {}

module.exports = { activate, deactivate };
`;

  const readme = `# COMER Price Comparison & Visual Automation (VS Code Extension)

## Quick Start
1. Unzip \`comer-price-automation-vscode.zip\`.
2. Open the \`comer-price-automation\` folder in VS Code.
3. Press **F5** (Run Extension) or package with \`npx @vscode/vsce package\`.
4. Open the Command Palette (\`Ctrl+Shift+P\` / \`Cmd+Shift+P\`) and run:
   - **COMER: Connect Google Colab Ollama Tunnel** — paste your \`https://xxxx.trycloudflare.com\` URL.
   - **COMER: Open Real-Time Price Matrix** — opens the live side-by-side supermarket & restaurant comparison table.
   - **COMER: Run Visual Storefront Price Scan** — pulls live price comparison quotes into a formatted JSON buffer.
`;

  root.file('package.json', JSON.stringify(packageJson, null, 2));
  root.file('extension.js', extensionJs);
  root.file('README.md', readme);
  root.file('.vscodeignore', 'node_modules/**\n');

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
