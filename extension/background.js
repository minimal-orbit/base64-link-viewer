async function refreshBadge() {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  await chrome.action.setBadgeText({ text: enabled ? 'ON' : 'OFF' });
  await chrome.action.setBadgeBackgroundColor({ color: enabled ? '#167044' : '#555555' });
  await chrome.action.setTitle({ title: `Base64 Link Viewer: ${enabled ? 'ON' : 'OFF'} (settings)` });
}

chrome.runtime.onInstalled.addListener(refreshBadge);
chrome.runtime.onStartup.addListener(refreshBadge);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'enabled' in changes) refreshBadge().catch(console.error);
});
