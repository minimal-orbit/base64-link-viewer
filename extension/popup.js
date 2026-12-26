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
  const effective = enabled.checked && currentSite && siteEnabled.checked;
  document.body.dataset.enabled = String(Boolean(effective));
  if (!enabled.checked) status.textContent = message('off', 'OFF');
  else if (!currentSite) status.textContent = message('unsupported', 'Unsupported page');
  else status.textContent = effective ? message('on', 'ON') : message('excluded', 'OFF · Site excluded');
  preview.replaceChildren();
  if (display.value === 'compact') {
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

async function save(values, removeKey) {
  lock(true);
  error.hidden = true;
  try {
    if (removeKey) await chrome.storage.local.remove(removeKey);
    else await chrome.storage.local.set(values);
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
  if (!currentSite) return;
  if (siteEnabled.checked) save(null, currentSite);
  else save({ [currentSite]: true });
});
init();

const input = document.getElementById('encoded');
const output = document.getElementById('decoded');
const selectionButton = document.getElementById('selection');
input.placeholder = message('pasteText', 'Paste Base64 here');
function showText(text, invalid = false) {
  output.hidden = !text;
  output.classList.toggle('invalid', invalid);
  output.textContent = text;
}
function convertText() {
  if (input.value.length > MAX_TOKEN) return showText(message('tooLong', 'Use up to 16,384 characters.'), true);
  if (!input.value.trim()) return showText('');
  try {
    const text = decodeBase64(input.value);
    if (!text.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text)) throw new Error();
    showText(text);
  } catch {
    showText(message('invalidText', 'Enter Base64 that decodes to UTF-8 text.'), true);
  }
}
input.addEventListener('input', convertText);
selectionButton.addEventListener('click', async () => {
  const previous = input.value;
  let selection;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    selection = await chrome.tabs.sendMessage(tab.id, {type: 'selected-text'}, {frameId: 0});
  } catch { /* Restricted page. Pasting still works. */ }
  if (previous !== input.value) return;
  if (!selection) return showText(message('noSelection', 'Select page text or paste it here.'), true);
  if (selection.length > MAX_TOKEN) return showText(message('tooLong', 'Use up to 16,384 characters.'), true);
  input.value = selection;
  convertText();
});
