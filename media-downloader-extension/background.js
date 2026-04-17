// background.js – service worker
// Receives messages from content scripts and forwards download requests to the local server.

const SERVER_URL = 'http://localhost:5000/download';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action !== 'download') return;

  const payload = { url: message.url };
  if (message.audioOnly) {
    payload.audioOnly = true;
  }

  fetch(SERVER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(async (res) => {
      const text = await res.text();
      if (!res.ok) {
        console.error('[Media Downloader] Server error:', text);
        sendResponse({ success: false, error: text });
      } else {
        console.log('[Media Downloader] Download triggered:', message.url);
        sendResponse({ success: true });
      }
    })
    .catch((err) => {
      console.error('[Media Downloader] Failed to reach local server:', err);
      sendResponse({ success: false, error: err.message });
    });

  // Keep the message channel open for the async response
  return true;
});
