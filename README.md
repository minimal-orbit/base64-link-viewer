# Base64 Link Viewer

**Version 1.1.0 · Manifest V3 · Free, local, no tracking**

Base64 Link Viewer automatically detects Base64-encoded HTTP(S) URLs in web page text and displays clickable links in place. It continues working when the toolbar popup is closed. No external runtime dependencies or backend.

[Website](https://minimal-orbit.github.io/) · [Privacy](https://minimal-orbit.github.io/privacy/) · [Report a bug](https://github.com/minimal-orbit/base64-link-viewer/issues) · [Support development](https://buymeacoffee.com/minimalorbit)

## Install from source

1. Download or clone this repository. Extract it if downloaded as ZIP.
2. Open `chrome://extensions`, enable Developer mode, and select **Load unpacked**.
3. Select the `extension/` folder. Disable older development versions and reload open web pages. Do not run two copies at once.
4. Pin the extension if desired. Automatic decoding is enabled by default. Use the toolbar popup to turn it off globally or for the current hostname.

Chrome Web Store listing is not yet published. Use source installation only until the official listing is available.

## Features

- Automatic detection of standard and URL-safe Base64, unpadded input, UTF-8, up to three encoding layers, common percent-encoded variants, and `www.` URLs. Conservative line-wrap support within a single text node.
- Manual decoding of any UTF-8 Base64 text in the popup, pasted or taken from the page selection on request.
- Global/per-host controls, three display modes, English and Korean (browser locale), light/dark popup themes. Settings apply immediately, with no account required.
- Incremental DOM scans, a bounded in-memory cache, viewport sampling, idle-time work, and support for discovered open Shadow DOM roots.
- URL validation limits conversion to HTTP(S). Credentials in URLs are rejected. Canonical destinations are displayed, and HTTP, IP addresses, Punycode, non-default ports, and single-label hosts are flagged. These are cues, not malware screening. Links open only on user interaction, using a new tab and `noopener noreferrer`.

## Privacy and limitations

`storage` saves the enable flag, display mode, and disabled hostnames locally. `activeTab` is used to identify the current site's hostname when the popup is opened. Static content scripts match HTTP(S) pages and frames to provide automatic decoding. Selected text is read only when you press Use selection. Page text, pasted text and decoded results are processed in browser memory; the extension does not send them to a server or save a browsing history. In-page replacements are visible to that page's scripts. Voluntary donation, source and privacy links open external sites only on a click; those sites have their own privacy practices.

Editable controls, existing links and buttons are skipped. Multi-element tokens, closed Shadow DOM, and some late-attached open shadow roots are not supported. Wrapped tokens are ambiguous; turn the extension off on sites where it conflicts with page behavior. Restore is best effort if a website has already modified/reinserted converted content. Host exclusions are exact hostnames, not entire domains. The toolbar badge follows the top frame's global and site settings on supported tabs. Re-enabling a site removes its local exclusion. Version 1.0.1 also clears obsolete disabled-host flags on update. Hidden elements are skipped during conversion, but fully transparent text is not. Changes to hidden, aria-hidden, class or inline style, and finished CSS transitions, can trigger a retry. CSS-only visibility changes may require a reload. See [privacy policy](https://minimal-orbit.github.io/privacy/).

## Development

```sh
node tests/test.mjs
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/test_browser.py
python tests/test_performance.py --cycles 40 --pause-ms 100
python tests/test_extension.py
python scripts/package.py
```

Set `CHROMIUM_PATH` to a system Chromium binary for the browser tests if necessary. The first two browser tests use real Chromium DOM with mocked Chrome extension APIs. `test_extension.py` uses an actual unpacked extension and a synthetic loopback site. CI runs all of these and packages only `extension/` with a root manifest. The release workflow attaches the ZIP on version tag pushes after CI. Store submission remains manual. Never put credentials in this repository.

## 한국어

웹페이지에서 Base64로 인코딩된 웹 주소를 자동으로 감지하고 클릭 가능한 링크로 변환합니다. 팝업을 열지 않아도 동작하며 전체/사이트별 ON/OFF, 전체 주소/축약/도메인 표시를 지원합니다. 팝업에 붙여넣거나 페이지에서 선택한 Base64 텍스트도 디코딩할 수 있습니다. 복호화는 브라우저에서만 이루어집니다. 데이터 수집 서버, 광고, 유료 기능은 없습니다. 후원은 자율이며 모든 기능은 무료입니다. 현재 탭의 사이트 제외 여부를 배지에 반영하며 다시 켠 사이트의 제외 기록은 삭제됩니다.

## License

MIT. Voluntary donations are optional and do not unlock any features.
