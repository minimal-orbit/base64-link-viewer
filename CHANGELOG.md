# Changelog

## 1.1.0

- Decode any Base64 text in the popup by pasting it or using the text selected on the page. Selecting a converted link uses its original Base64.
- Keep the page's own text nodes in place so sites that update or remove them (React and similar) no longer break or show stale links.
- Convert text that fades in or becomes visible through a CSS transition. Fully transparent text is now converted too.
- Retry only hidden tokens when a class or style changes, instead of rescanning the whole subtree.

## 1.0.1

- Remove the stored exclusion when a site is re-enabled and clear obsolete false entries on update.
- Skip hidden text during link conversion and retry when relevant attributes change.
- Show the top frame's effective ON/OFF state per tab.
- Reduce popup height and repeated copy.
- Align typography, spacing and controls with TableFlow in light and dark modes.
- Present voluntary support as a text link. All features remain free.

## 1.0.0 — Initial public release candidate

- Automatic Base64 web-link decoding with bounded caching and incremental, viewport-prioritized scanning.
- Global and per-site switches, reversible DOM conversion, full/compact/origin display, security cues, and open Shadow DOM support.
- English/Korean localization, canonical URL display, multi-resolution icons, optional donation and source/privacy links.
- Store-ready package layout, regression and browser tests, release automation, and privacy disclosures.

Private development builds are not public releases. The first public release uses 1.0.0.
