# Media Downloader – Browser Extension + Local Server

A Chrome-compatible browser extension that detects when a video or audio is playing on **YouTube** or **X (Twitter)** and automatically sends the URL to a local Node.js server, which downloads the media using **yt-dlp**.

---

## Repository Structure

```
├── media-downloader-extension/   # Chrome extension
│   ├── manifest.json
│   ├── content.js                # Detects play events in the page
│   ├── background.js             # Forwards URLs to the local server
│   └── popup.html                # Extension popup UI
│
└── downloader-server/            # Node.js + Express server
    ├── package.json
    └── server.js
```

---

## Prerequisites

| Tool | Install |
|------|---------|
| **Node.js** (v14+) | https://nodejs.org |
| **yt-dlp** | `pip install yt-dlp` or https://github.com/yt-dlp/yt-dlp |
| **Chrome** (or Chromium-based browser) | https://www.google.com/chrome |

---

## Setup

### 1 – Start the local download server

```bash
cd downloader-server
npm install        # install Express
npm start          # server starts on http://localhost:5000
```

Downloaded files are saved to `downloader-server/downloads/`.

### 2 – Load the browser extension

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** and select the `media-downloader-extension/` folder.
4. The **Media Downloader** extension icon will appear in your toolbar.

---

## Usage

1. Make sure the local server is running (`npm start`).
2. Browse to **YouTube** or **X (Twitter)** and play a video (or audio).
3. The extension detects the play event and the server begins downloading automatically.
4. Check the server terminal for progress output.

### Audio-only downloads

Send a POST request manually (or modify the extension) with `"audioOnly": true`:

```bash
curl -X POST http://localhost:5000/download \
     -H "Content-Type: application/json" \
     -d '{"url": "https://www.youtube.com/watch?v=EXAMPLE", "audioOnly": true}'
```

Or append `?audioOnly=true` to the query string.

---

## How it works

| Component | Role |
|-----------|------|
| `content.js` | Listens for `play` events on `<video>`/`<audio>` elements. Sends the YouTube **page URL** or X/Twitter **direct media URL** to the background script. |
| `background.js` | Receives the message and POSTs `{ url }` to `http://localhost:5000/download`. |
| `server.js` | Validates the URL, checks `yt-dlp` is installed, builds a `yt-dlp` command, and executes it. |

---

## Security notes

- The server binds **only to `127.0.0.1`** (localhost) and rejects all other origins.
- URLs are validated to `http`/`https` schemes before being passed to `yt-dlp`.
- The `--` separator in the `yt-dlp` command prevents argument injection from malicious URLs.

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| *yt-dlp not found* | Run `pip install yt-dlp` and ensure it's on your PATH. |
| *Server not reachable* | Make sure `npm start` is running before playing a video. |
| *Extension not triggering* | Reload the extension after loading it; refresh the YouTube/X tab. |
| *X/Twitter video not downloading* | Some videos require authentication. Pass cookies with `--cookies cookies.txt` in `server.js`. |

---

## License

MIT