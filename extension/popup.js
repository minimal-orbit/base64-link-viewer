document.documentElement.lang = globalThis.chrome?.i18n?.getUILanguage?.() || 'en';
for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = message(element.dataset.i18n, element.textContent);

const enabled = document.getElementById('enabled');
const siteEnabled = document.getElementById('site-enabled');
const siteHost = document.getElementById('site-host');
const display = document.getElementById('display');
const status = document.getElementById('status');
const preview = document.getElementById('preview');
const error = document.getElementById('error');
const sample = 'https://example.com/research/article/long-document-address?version=1';
let currentSite = null;
let ready = false;

function render() {
  const effective = enabled.checked && (!currentSite || siteEnabled.checked);
  document.body.dataset.enabled = String(effective);
  status.textContent = !enabled.checked ? message('off', 'OFF · Automatic decoding paused') : effective ? message('on', 'ON · Automatic decoding') : message('excluded', 'ON · Current site excluded');
  preview.replaceChildren();
  if (!effective) preview.textContent = btoa(sample);
  else if (display.value === 'compact') {
    const [origin, tail] = compactParts(sample);
    const strong = document.createElement('strong');
    strong.textContent = origin;
    preview.append(strong, tail);
  } else preview.textContent = display.value === 'origin' ? new URL(sample).origin : sample;
}

function apply(values) {
  if ('enabled' in values) enabled.checked = values.enabled !== false;
  if ('display' in values) display.value = ['origin', 'compact'].includes(values.display) ? values.display : 'full';
  if (currentSite && currentSite in values) siteEnabled.checked = values[currentSite] !== true;
  render();
}

function lock(value) {
  enabled.disabled = display.disabled = value;
  siteEnabled.disabled = value || !currentSite;
}

async function save(values) {
  lock(true);
  error.hidden = true;
  try {
    await chrome.storage.local.set(values);
    render();
  } catch {
    error.textContent = message('saveError', 'Could not save settings. Please try again.');
    error.hidden = false;
    try { apply(await chrome.storage.local.get(defaults())); } catch { ready = false; }
  } finally { lock(!ready); }
}

function defaults() {
  return { enabled: true, display: 'full', ...(currentSite ? { [currentSite]: false } : {}) };
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentSite = siteKey(tab?.url);
  } catch { /* Global controls still work on restricted pages. */ }
  siteHost.textContent = currentSite ? currentSite.slice(5) : message('unsupported', 'Unsupported page');
  const changed = new Set();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const values = {};
    for (const key of Object.keys(defaults())) {
      if (key in changes) { changed.add(key); values[key] = changes[key].newValue; }
    }
    apply(values);
  });
  try {
    const values = await chrome.storage.local.get(defaults());
    for (const key of changed) delete values[key];
    apply(values);
    ready = true;
    lock(false);
  } catch {
    error.textContent = message('loadError', 'Could not load settings. Reopen the popup.');
    error.hidden = false;
  }
}

enabled.addEventListener('change', () => save({ enabled: enabled.checked }));
display.addEventListener('change', () => save({ display: display.value }));
siteEnabled.addEventListener('change', () => {
  if (currentSite) save({ [currentSite]: !siteEnabled.checked });
});
init();
