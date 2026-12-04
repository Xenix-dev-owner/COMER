# Kula 2.0 — AI Food & Supermarket Price Comparison PWA

Kula 2.0 combines an Uber Eats-style restaurant and supermarket marketplace with real-time side-by-side price comparison, hybrid Google Colab Ollama (`qwen3:8b`, `nomic-embed-text`) + Gemini multimodal intelligence, Cloud SQL PostgreSQL + Firebase Auth/Firestore persistence, and a downloadable VS Code extension.

## Running Locally

```bash
npm install
npm run dev
```

The Express + Vite full-stack gateway runs on **port 3000** (`http://localhost:3000`).

## Connecting Google Colab (Ollama Quick Tunnel)

1. Run Sections 1 and 2 of your Colab notebook to start Ollama (`qwen3:8b`, `nomic-embed-text`) and open the Cloudflare quick tunnel (`https://xxxx.trycloudflare.com`).
2. Either scan the Section 2b QR code pointing to `https://<your-app-url>/?server=<tunnel-url>` for automatic connection, or click **Connect Colab AI** in the workspace bar and paste the tunnel URL.
3. When Colab is disconnected or paused, Text-to-SQL and the AI Concierge seamlessly fall back to Gemini and local catalog search.

## VS Code Extension (Visual Price Automation)

1. Open the **VS Code** tab in Kula 2.0 and click **Download VS Code Extension (.zip)**.
2. Unzip `kula-price-automation-vscode.zip`, open the folder in VS Code, and press **F5**.
3. Use `Ctrl+Shift+P` / `Cmd+Shift+P` and run **Kula: Open Real-Time Price Matrix**, **Kula: Connect Google Colab Ollama Tunnel**, or **Kula: Run Visual Storefront Price Scan**.
