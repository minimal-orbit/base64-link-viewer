function message(key, fallback) { return globalThis.chrome?.i18n?.getMessage(key) || fallback; }

const MAX_TOKEN = 16384;
const MAX_LAYERS = 3;

function decodeBase64(input) {
  if (input.length > MAX_TOKEN) throw new Error('Base64 input too long');
  const encoded = (input.includes('%') ? decodeURIComponent(input) : input)
    .replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('Invalid Base64');
  const raw = encoded.replace(/=+$/, '');
  const padded = raw.padEnd(Math.ceil(raw.length / 4) * 4, '=');
  if (raw.length % 4 === 1 || (encoded.includes('=') && encoded !== padded)) throw new Error('Invalid padding');
  const binary = atob(padded);
  if (btoa(binary) !== padded) throw new Error('Noncanonical Base64');
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
}

function parseLink(decoded) {
  let text = decoded.trim();
  try {
    if (/^(?:https?%3a|www%2e)/i.test(text)) text = decodeURIComponent(text);
    if (/^www\./i.test(text)) text = 'https://' + text;
    if (!/^https?:\/\/[^/]/i.test(text) || /[\s\x00-\x1f\x7f\\\u202a-\u202e\u2066-\u2069]/u.test(text)) return null;
    const url = new URL(text);
    if (!url.hostname || url.username || url.password) return null;
    return { text, href: url.href, host: url.hostname };
  } catch { return null; }
}

function decodeLink(input) {
  const first = decodeBase64(input);
  let decoded = first;
  for (let i = 0; i < MAX_LAYERS; i++) {
    const link = parseLink(decoded);
    if (link) return link;
    if (i + 1 === MAX_LAYERS || !hasPrefix(decoded.trim())) break;
    try { decoded = decodeBase64(decoded.trim()); } catch { break; }
  }
  return { text: first, href: null, host: null };
}

// Four Base64 characters encode three input bytes, independent of the remaining URL.
const prefixes = new Set();
for (const word of ['htt', 'www']) {
  for (let mask = 0; mask < 8; mask++) {
    let prefix = btoa([...word].map((c, i) => mask & (1 << i) ? c.toUpperCase() : c).join(''));
    for (let i = 0; i < MAX_LAYERS; i++) {
      prefixes.add(prefix);
      prefix = btoa(prefix.slice(0, 3));
    }
  }
}
function hasPrefix(text) { return prefixes.has(text.slice(0, 4)); }
const prefixPattern = [...prefixes].join('|');

function createLinkCache() {
  const cache = new Map();
  return function lookup(token) {
    if (cache.has(token)) return cache.get(token);
    let result = null;
    try { const link = decodeLink(token); if (link.href) result = { ...link, warnings: linkWarnings(link.href) }; } catch { /* Not a URL. */ }
    if (token.length <= 2048) {
      if (cache.size >= 256) cache.delete(cache.keys().next().value);
      cache.set(token, result);
    }
    return result;
  };
}

const pattern = new RegExp(`(?<![A-Za-z0-9+/_%-])(?:${prefixPattern})(?:[A-Za-z0-9+/_-]|%[0-9a-fA-F]{2})*={0,2}(?![A-Za-z0-9+/_%=-])`, 'g');
const continuation = /[ \t]*\r?\n[ \t]*([A-Za-z0-9+/_-]+={0,2})(?=[ \t]*(?:\r?\n|$))/y;
function* findEncodedLinks(text, lookup) {
  if (text.length < 8) return;
  pattern.lastIndex = 0;
  for (let match; (match = pattern.exec(text));) {
    let token = match[0];
    if (token.length > MAX_TOKEN) continue;
    let link = lookup(token);
    const initial = token;
    // shortcut: only join probable line wraps within one text node; short unpadded tails are ambiguous.
    if (!token.includes('%') && !token.endsWith('=') && token.length >= 8 && token.length % 4 === 0) {
      let candidate = token;
      let cursor = pattern.lastIndex;
      let bestEnd = cursor;
      let bestToken = token;
      for (let count = 0; count < 256; count++) {
        continuation.lastIndex = cursor;
        const next = continuation.exec(text);
        if (!next) break;
        const part = next[1];
        if (hasPrefix(part) || part.length < 4 || (link && !part.endsWith('=') && (initial.length < 32 || part.length < 8))) break;
        if (candidate.length + part.length > MAX_TOKEN || continuation.lastIndex - match.index > MAX_TOKEN) break;
        candidate += part;
        cursor = continuation.lastIndex;
        const result = lookup(candidate);
        if (result) { link = result; bestEnd = cursor; bestToken = text.slice(match.index, cursor); }
        if (part.endsWith('=') || part.length % 4 !== 0 || part.length < initial.length) break;
      }
      token = bestToken;
      pattern.lastIndex = bestEnd;
    }
    if (link) yield { index: match.index, token, link };
  }
}

function linkWarnings(href) {
  const url = new URL(href);
  const warnings = [];
  if (url.protocol === 'http:') warnings.push(message('warnHttp', 'HTTP (unencrypted connection)'));
  if (/^\[|^\d+(?:\.\d+){3}$/.test(url.hostname)) warnings.push(message('warnIp', 'IP address'));
  if (/(?:^|\.)xn--/i.test(url.hostname)) warnings.push(message('warnPunycode', 'Internationalized domain (Punycode)'));
  if (url.port) warnings.push(message('warnPort', 'Non-default port') + ': ' + url.port);
  if (!url.hostname.includes('.') && !url.hostname.startsWith('[')) warnings.push(message('warnSingleHost', 'Single-label host'));
  return warnings;
}

function compactParts(href) {
  const url = new URL(href);
  const tail = url.pathname + url.search + url.hash;
  return [url.origin, tail === '/' ? '' : tail.length > 42 ? tail.slice(0, 41) + '…' : tail];
}

function siteKey(url) {
  try { const parsed = new URL(url); if (/^https?:$/.test(parsed.protocol) && parsed.hostname) return 'site:' + parsed.hostname; } catch { /* Restricted or opaque URL. */ }
  return null;
}
