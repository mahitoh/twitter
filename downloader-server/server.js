/**
 * downloader-server/server.js
 *
 * Local Express server that receives media URLs from the browser extension
 * and downloads them using yt-dlp.
 *
 * Endpoints:
 *   POST /download
 *     Body: { "url": "<media URL>", "audioOnly": false }
 *     Query params (alternative): ?audioOnly=true
 *
 *   GET /health
 */

'use strict';

const express = require('express');
const { execFile, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 5000;
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');

// ---------------------------------------------------------------------------
// Simple in-memory rate limiter (max 5 requests per 10 seconds per IP)
// ---------------------------------------------------------------------------
const _rateLimitMap = new Map();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = _rateLimitMap.get(ip) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_LIMIT_WINDOW_MS;
  }
  entry.count += 1;
  _rateLimitMap.set(ip, entry);
  return entry.count > RATE_LIMIT_MAX;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// Only allow requests from localhost for security
app.use((req, res, next) => {
  const ip = req.socket.remoteAddress || '';
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden – localhost only' });
});

// CORS: only allow Chrome extension origins (chrome-extension://) or direct
// tool usage (no Origin header). Reject requests from arbitrary web pages.
app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  if (origin === '' || origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://')) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Rate limiting middleware (max 5 requests per 10 seconds per IP)
app.use((req, res, next) => {
  if (req.method === 'POST' && isRateLimited(req.socket.remoteAddress || '')) {
    return res.status(429).json({ error: 'Too many requests – please wait a moment' });
  }
  next();
});

app.use(express.json());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Verify that yt-dlp is installed and reachable on PATH.
 * Throws if it cannot be found.
 */
function checkYtDlp() {
  try {
    execSync('yt-dlp --version', { stdio: 'ignore' });
  } catch {
    throw new Error(
      'yt-dlp is not installed or not in PATH. ' +
        'Install it with: pip install yt-dlp  (or download from https://github.com/yt-dlp/yt-dlp)'
    );
  }
}

/**
 * Sanitise a URL – only http/https URLs are accepted.
 */
function validateUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Build yt-dlp argument list (no shell interpolation – uses execFile).
 * @param {string} url      – validated media URL
 * @param {boolean} audioOnly – download audio only
 * @returns {string[]} argument array for execFile('yt-dlp', args)
 */
function buildArgs(url, audioOnly) {
  // Ensure downloads directory exists
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

  // Use a safe, fixed output template – %(id)s avoids title-based path traversal
  const outputTemplate = path.join(DOWNLOADS_DIR, '%(extractor)s-%(id)s.%(ext)s');

  if (audioOnly) {
    return ['-x', '--audio-format', 'mp3', '-o', outputTemplate, '--', url];
  }
  return [
    '-f', 'bestvideo+bestaudio/best',
    '--merge-output-format', 'mp4',
    '-o', outputTemplate,
    '--', url
  ];
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

app.post('/download', (req, res) => {
  // Explicit rate-limit guard (also enforced globally by middleware above)
  if (isRateLimited(req.socket.remoteAddress || '')) {
    return res.status(429).json({ error: 'Too many requests – please wait a moment' });
  }

  const url = req.body.url;

  // Support audioOnly via JSON body or query param
  const audioOnly =
    req.body.audioOnly === true ||
    req.query.audioOnly === 'true' ||
    req.query.audioOnly === '1';

  if (!url) {
    return res.status(400).json({ error: 'No URL provided' });
  }

  if (!validateUrl(url)) {
    return res.status(400).json({ error: 'Invalid or unsupported URL' });
  }

  // Verify yt-dlp is available before trying to run it
  try {
    checkYtDlp();
  } catch (err) {
    console.error('[Media Downloader]', err.message);
    return res.status(500).json({ error: err.message });
  }

  const args = buildArgs(url, audioOnly);
  console.log('[Media Downloader] Running: yt-dlp', args.join(' '));

  // Respond immediately so the browser extension doesn't time out
  res.json({ message: 'Download started', audioOnly });

  execFile('yt-dlp', args, { maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) {
      console.error('[Media Downloader] yt-dlp error:', error.message);
      if (stderr) console.error(stderr);
    } else {
      console.log('[Media Downloader] Done:', stdout || '(no output)');
    }
  });
});

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Media Downloader] Server running on http://localhost:${PORT}`);
  console.log(`[Media Downloader] Downloads will be saved to ${DOWNLOADS_DIR}`);
  try {
    checkYtDlp();
    console.log('[Media Downloader] yt-dlp found ✓');
  } catch (err) {
    console.warn('[Media Downloader] WARNING:', err.message);
  }
});
