// Older versions kept a false entry after the user re-enabled a site.
async function cleanSiteSettings() {
  const settings = await chrome.storage.local.get(null);
  const stale = Object.keys(settings).filter(key => key.startsWith('site:') && settings[key] === false);
  if (stale.length) await chrome.storage.local.remove(stale);
}
chrome.runtime.onInstalled.addListener(cleanSiteSettings);

// The top frame knows the effective state. No tab URL or hostname is needed here.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.frameId !== 0 || !sender.tab || message?.type !== 'decoding-state') return;
  const tabId = sender.tab.id;
  const enabled = message.enabled === true;
  const text = enabled ? 'ON' : 'OFF';
  Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: enabled ? '#167044' : '#59667a' }),
    chrome.action.setTitle({ tabId, title: 'Base64 Link Viewer · ' + text })
  ]).catch(() => {}); // The tab may close while Chrome applies the badge.
});
