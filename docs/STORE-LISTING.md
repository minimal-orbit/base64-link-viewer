# Chrome Web Store submission — Base64 Link Viewer 1.0.0

Publisher: Minimal Orbit. Pricing: free. Default locale: English; Korean localization. Suggested category: Tools / Workflow & planning (choose the closest available dashboard option).

## English description

Automatically reveal Base64-encoded web links on the pages you visit. Base64 Link Viewer detects supported encoded HTTP and HTTPS addresses in page text and replaces them with clickable links, without requiring you to copy, paste, or open a decoder.

- Automatic decoding in the background, including dynamically loaded page text.
- Global and per-host ON/OFF controls in the toolbar popup.
- Full URL, compact URL, or origin-only display; hover to inspect the complete destination and original token.
- Base64, URL-safe Base64, common percent-encoded variants and up to three encoding layers.
- Local processing, no ads, analytics, accounts, or external decoding server.
- English and Korean UI, light/dark popup themes. All features free; donations are optional.

The extension accesses HTTP(S) page text to detect encoded web addresses. It only saves settings and excluded hostnames locally. It never opens decoded links automatically; review the destination before clicking. Some wrapped strings, split HTML tokens, closed shadow roots and restricted browser pages are not supported. If a site conflicts with automatic decoding, disable it for that site in the popup.

## 한국어 상세 설명

웹페이지에 표시된 Base64 인코딩 웹 주소를 자동으로 감지해 클릭할 수 있는 링크로 바꿔주는 확장 프로그램입니다. 복사·붙여넣기나 별도의 복호화 사이트를 열 필요가 없습니다.

- 동적으로 추가되는 텍스트 자동 감지
- 전체 및 사이트별 ON/OFF, 전체 URL·축약 URL·도메인 표시 설정
- 일반 Base64, Base64URL, 일반적인 퍼센트 인코딩 혼합 및 최대 3단계 인코딩 지원
- 브라우저 내부 처리, 광고·추적·회원가입·외부 복호화 서버 없음
- 한국어 및 영어 UI, 라이트/다크 테마. 모든 기능 무료, 후원은 선택 사항

자동 복호화를 위해 HTTP(S) 페이지 텍스트에 접근하며 설정과 제외 호스트명만 로컬 저장소에 보관합니다. 링크는 사용자가 클릭할 때만 열립니다. 모든 인코딩 유형이나 웹사이트를 지원하지 않으므로 목적지 주소를 확인하고 문제가 있는 사이트에서는 자동 복호화를 끌 수 있습니다.

## Privacy practices (copy into dashboard)

Single purpose: Automatically convert supported Base64-encoded HTTP(S) URLs in web page text into clickable links, with controls to disable or change how the links are shown.

- storage justification: Saves the global enable flag, display mode and excluded hostnames locally so user preferences persist and are applied across tabs. No page text or decoded URLs are persisted.
- activeTab justification: When the user opens the extension popup, read the active tab URL to identify its hostname and provide the current-site toggle.
- Host access justification: Static content scripts match HTTP and HTTPS pages and supported frames to detect Base64 links automatically without a toolbar click. They scan page text in browser memory and replace only validated HTTP(S) links. Users can turn decoding off globally or for a hostname. No external transmission.
- Remote code: No. All executable JS and locale resources are in the ZIP; only user-clicked ordinary links navigate externally. No remote code loading or execution.
- Data use: Page text (which can include website content), active tab URL and excluded hostnames are processed locally for the single purpose. No analytics, server collection or sale/sharing for unrelated purposes. Local settings persist in chrome.storage.local. Follow the dashboard wording about collection and local-only processing; do not claim the extension never accesses website content. Review all disclosure fields against the actual implementation and policy before certifying.
- Privacy policy: https://minimal-orbit.github.io/privacy/ (must be live before submission).
- Website: https://minimal-orbit.github.io/projects/base64-link-viewer/
- Support: https://github.com/minimal-orbit/base64-link-viewer/issues
- Donation: https://buymeacoffee.com/minimalorbit (voluntary only; no paid features).

## Asset upload and final review

- Store upload: `base64-link-viewer-1.0.0.zip` with manifest.json at the root (NOT the repository source ZIP).
- Store icon: `store-icon.png` (128×128).
- Screenshots: `en-automatic.png`, `en-controls.png`, `ko-automatic.png`, `ko-controls.png` (1280×800). These are local synthetic demonstrations using the real content and popup code with mocked Chrome APIs, not screenshots of the live Chrome toolbar; validate against an actual installed build and replace if necessary before submitting.
- Small tile: `small-promo.png` (440×280); optional marquee `marquee-promo.png` (1400×560).
- Test installation on your actual Chrome profile: disable older development builds, load the extracted package, reload test pages, inspect full URLs, test site/global switches and persistence, open the donation link only if desired, test dynamic pages, verify no unexpected network requests. Confirm GitHub Actions has passed and GitHub Pages privacy URL is live.
- Dashboard > New item > upload package > Store listing > Privacy practices > Distribution > submit for review. Do not submit before the real-browser verification. This is an initial public release; if an existing store item already has a higher version, its next upload must instead have a higher version.

Official references:
- https://developer.chrome.com/docs/webstore/prepare
- https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- https://developer.chrome.com/docs/webstore/images
