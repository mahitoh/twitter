// content.js – runs on YouTube, X (Twitter) pages
// Listens for play events on video/audio elements and notifies the background script.

// Track URLs already sent in this page session to avoid duplicate requests
const _sentUrls = new Set();

document.addEventListener('play', function (e) {
  const target = e.target;
  const tag = target.tagName.toLowerCase();

  if (tag !== 'video' && tag !== 'audio') return;

  // Use exact hostname matching to prevent subdomain spoofing
  const hostname = window.location.hostname;
  const isXOrTwitter =
    hostname === 'x.com' || hostname.endsWith('.x.com') ||
    hostname === 'twitter.com' || hostname.endsWith('.twitter.com');

  let url;

  if (isXOrTwitter) {
    // For X/Twitter use the direct media source URL
    url = target.currentSrc || target.src;
  } else {
    // For YouTube use the page URL (yt-dlp resolves the stream from there)
    url = window.location.href;
  }

  if (!url) return;

  // Deduplicate – don't send the same URL more than once per page load
  if (_sentUrls.has(url)) return;
  _sentUrls.add(url);

  chrome.runtime.sendMessage({ action: 'download', url: url });
}, true);
