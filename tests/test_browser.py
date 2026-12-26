"""Chromium DOM regression test with mocked extension APIs (requires Playwright)."""
import base64
import re
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "extension"
encode = lambda s: base64.b64encode(s.encode()).decode()
a = encode('https://example.com')
b = encode('HTTPs://example.org/path')
unsafe = encode('javascript:alert(1)')
mock = '''
(() => {
  let state = {"site:old.test":false,"site:keep.test":true}, receive, badge = '', changes = [], installed;
  window.chrome = {
    tabs: {query: async () => [{url: 'https://example.test/'}]},
    storage: {local: {
      get: async keys => ({...(keys && !Array.isArray(keys) && typeof keys === 'object' ? keys : {}), ...state}),
      remove: async keys => {for(const key of [keys].flat()){const oldValue=state[key];delete state[key];for(const fn of changes)fn({[key]:{oldValue}}, "local");}},
      set: async values => {const diff = {}; for (const [key, value] of Object.entries(values)) {diff[key] = {oldValue:state[key], newValue:value}; state[key] = value;} for (const fn of changes) fn(diff, 'local');}
    }, onChanged: {addListener: fn => changes.push(fn)}},
    action: {setBadgeText: async ({text}) => {badge = text;}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {}},
    runtime: {id:"test", getURL:path=>path,onMessage:{addListener:fn=>receive??=fn},sendMessage:async msg=>receive(msg,{tab:{id:1},frameId:0}),onInstalled: {addListener: fn => {installed = fn;}}, onStartup: {addListener: () => {}}}
  };
  window.testStorage = () => state; window.testBadge = () => badge; window.testInstall = () => installed();
})();
'''
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    page = browser.new_page()
    page.set_content(f'''<title>{a}</title><p id="main">Before ({a}), {b}!</p><p id="unsafe">{unsafe}</p><p id="invalid">{a}extra</p><a id="existing" href="https://example.org">{a}</a><textarea id="field">{a}</textarea><div id="editable" contenteditable>{a}</div><p id="dynamic"></p><p id="changing">initial</p>''')
    page.evaluate(mock)
    page.evaluate("messages => {chrome.i18n = {getMessage: key => messages[key]?.message || '', getUILanguage: () => 'ko'};}", json.loads((ROOT / '_locales/ko/messages.json').read_text()))
    for f in ['background.js', 'decode.js']:
        page.add_script_tag(path=ROOT / f)
    # The environment blocks HTTP(S) navigation, so emulate the host of about:blank.
    page.evaluate("const realSiteKey = siteKey; siteKey = url => url === 'about:blank' ? 'site:example.test' : realSiteKey(url)")
    page.add_script_tag(path=ROOT / 'content.js')
    page.evaluate('testInstall()')
    assert page.evaluate('testStorage()') == {'site:keep.test': True}
    page.wait_for_function("document.querySelectorAll('#main a').length === 2")
    assert page.locator('#main').inner_text() == 'Before (https://example.com/), https://example.org/path!'
    link = page.locator('#main a').first
    assert link.get_attribute('href') == 'https://example.com/'
    assert link.get_attribute('target') == '_blank'
    assert link.get_attribute('rel') == 'noopener noreferrer'
    assert link.get_attribute('title').startswith('Base64: ' + a)
    assert page.title() == a
    for id_, expected in [('unsafe',unsafe),('invalid',a+'extra'),('existing',a),('editable',a)]:
        assert page.locator('#'+id_).inner_text() == expected
    assert page.locator('#field').input_value() == a
    assert page.evaluate('testBadge()') == 'ON'
    popup_body = re.search(r'<body>(.*?)</body>', (ROOT / 'popup.html').read_text(), re.S).group(1)
    page.evaluate('(html) => {const panel = document.createElement("div"); panel.innerHTML = html; document.body.append(panel)}', popup_body)
    page.add_script_tag(path=ROOT / 'popup.js')
    page.wait_for_function("document.querySelector('#enabled').checked && !document.querySelector('#enabled').disabled")
    assert 'ON' in page.locator('#status').inner_text()
    page.locator('#display').select_option('origin')
    page.wait_for_function("document.querySelectorAll('#main a')[1].textContent === 'https://example.org'")
    assert page.locator('#main a').nth(1).get_attribute('href') == 'https://example.org/path'
    assert page.locator('#preview').inner_text() == 'https://example.com'
    page.locator('#display').select_option('full')
    page.wait_for_function("document.querySelectorAll('#main a')[1].textContent === 'https://example.org/path'")
    page.evaluate('(s) => {document.querySelector("#dynamic").append(s);document.querySelector("#changing").firstChild.data=s}', a)
    page.wait_for_function("document.querySelectorAll('#dynamic a,#changing a').length===2")
    page.locator('#enabled').click()
    page.wait_for_function("document.querySelectorAll('a.base64-link-viewer-decoded').length === 0 && testBadge() === 'OFF'")
    assert 'OFF' in page.locator('#status').inner_text()
    assert page.locator('#main').inner_text() == f'Before ({a}), {b}!'
    assert page.locator('#dynamic').inner_text() == a
    assert page.evaluate('testBadge()') == 'OFF'
    page.evaluate('(s) => document.querySelector("#dynamic").append(" "+s)', b)
    page.wait_for_timeout(150)
    assert page.locator('#dynamic a').count() == 0
    page.locator('#enabled').click()
    page.wait_for_function("document.querySelectorAll('#dynamic a').length===2")
    assert page.locator('#main a').count() == 2
    assert page.evaluate('testBadge()') == 'ON'
    page.locator('#display').select_option('origin')
    page.wait_for_function("document.querySelectorAll('#main a')[1].textContent === 'https://example.org'")
    # Site switch and compact UI, without reloading.
    page.locator('#site-enabled').click()
    page.wait_for_function("document.querySelectorAll('a.base64-link-viewer-decoded').length === 0")
    assert '현재 사이트 제외' in page.locator('#status').inner_text()
    assert page.evaluate('testBadge()') == 'OFF'
    page.locator('#site-enabled').click()
    page.wait_for_function("document.querySelectorAll('#main a').length === 2")
    assert 'site:example.test' not in page.evaluate('testStorage()')
    assert page.evaluate('testBadge()') == 'ON'
    page.locator('#display').select_option('compact')
    page.wait_for_function("document.querySelector('#main a strong') !== null")
    assert page.locator('#main a').nth(1).inner_text() == 'https://example.org/path'
    page.evaluate("""({a,b,wrapped,nested,percent,ip}) => {
      const host = document.createElement('div'); host.id = 'shadow';
      const root = host.attachShadow({mode:'open'}); root.innerHTML = '<p id="first"></p><button id="blocked"></button><p id="later"></p>';
      root.querySelector('#first').textContent = a; root.querySelector('#blocked').textContent = b;
      document.body.append(host);
      for (const [id, token] of Object.entries({wrapped,nested,percent,ip})) {
        const p = document.createElement('p'); p.id = id; p.textContent = token; document.body.append(p);
      }
    }""", dict(a=a,b=b,wrapped='\n'.join(re.findall('.{1,32}', encode('https://example.com/'+'a'*90))), nested=encode(encode('https://example.net')),percent=a.replace('=', '%3D'),ip=encode('http://127.0.0.1:8080/')))
    page.wait_for_function("document.querySelector('#shadow').shadowRoot.querySelector('#first a') && document.querySelectorAll('#wrapped a,#nested a,#percent a,#ip a').length === 4")
    assert page.locator('#shadow #blocked').inner_text() == b
    assert page.locator('#ip a').inner_text().startswith('⚠ ')
    assert 'HTTP' in page.locator('#ip a').get_attribute('title')
    page.evaluate('(s) => document.querySelector("#shadow").shadowRoot.querySelector("#later").append(s)', b)
    page.wait_for_function("document.querySelector('#shadow').shadowRoot.querySelector('#later a') !== null")
    # Site-modified links are preserved, detached links are restored if they return.
    page.evaluate("""() => {
      window.detached = document.querySelector('#nested a'); detached.remove();
      document.querySelector('#percent a').textContent = 'edited by site';
    }""")
    page.wait_for_timeout(200)
    page.evaluate("document.querySelector('#nested').append(detached)")
    page.wait_for_timeout(200)
    page.locator('#enabled').click()
    page.wait_for_function("document.querySelector('#shadow').shadowRoot.querySelector('#first a') === null && !document.querySelector('#nested a')")
    assert page.locator('#percent a').inner_text() == 'edited by site'
    assert page.locator('#nested').inner_text() == encode(encode('https://example.net'))
    assert page.locator('#shadow #first').inner_text() == a
    assert page.locator('#shadow #later').inner_text() == b
    assert page.locator('a.support-link').get_attribute('href') == 'https://buymeacoffee.com/minimalorbit'
    assert page.locator('a.support-link').get_attribute('rel') == 'noopener noreferrer'
    assert page.locator('a.support-link').inner_text() == '후원하기'
    assert page.locator('html').get_attribute('lang') == 'ko'
    # English fallback on another page with popup only.
    english = browser.new_page()
    english.set_content(popup_body)
    english.evaluate(mock)
    english.evaluate("messages => {chrome.i18n = {getMessage: key => messages[key]?.message || '', getUILanguage: () => 'en'};}", json.loads((ROOT / '_locales/en/messages.json').read_text()))
    for file in ['decode.js','popup.js']: english.add_script_tag(path=ROOT / file)
    english.wait_for_function("!document.querySelector('#enabled').disabled")
    assert english.locator('#status').inner_text() == 'ON'
    assert english.locator('a.support-link').inner_text() == 'Support'
    english.close()
    # The page keeps and changes its own text nodes, as React and similar frameworks do.
    live = browser.new_page()
    ids = ['update', 'clear', 'remove', 'move', 'normalize', 'detached', 'restore']
    live.set_content('<style>#fade{opacity:0;transition:opacity .2s}#menu{visibility:hidden;transition:visibility .2s}'
                     '.on #fade{opacity:1}.on #menu{visibility:visible}#never{display:none}</style>'
                     + ''.join(f'<p id="{i}">see {a} ok</p>' for i in ids)
                     + f'<div id="box"><p id="fade">{a}</p><p id="menu">{a}</p></div><p id="never">{a}</p><p id="target"></p>')
    live.evaluate(mock)
    live.evaluate("ids => {window.el = id => document.getElementById(id); window.nodes = Object.fromEntries(ids.map(id => [id, el(id).firstChild]))}", ids)
    for file in ['decode.js', 'content.js']: live.add_script_tag(path=ROOT / file)
    live.wait_for_function("ids => ids.every(id => el(id).querySelector('a'))", arg=ids)
    live.evaluate("""() => {
      nodes.update.data = 'new message';
      nodes.clear.data = '';
      el('remove').removeChild(nodes.remove);
      el('target').append(nodes.move);
      el('normalize').normalize();
      const p = el('detached'); p.remove(); nodes.detached.data = 'changed while detached'; document.body.append(p);
    }""")
    live.wait_for_function("el('target').querySelector('a') && el('detached').textContent === 'changed while detached'")
    text = lambda id_: live.evaluate('id => el(id).textContent', id_)
    assert text('update') == 'new message'
    assert text('clear') == text('remove') == text('move') == ''
    assert text('target') == text('normalize') == 'see https://example.com/ ok'
    # A class change on a common ancestor retries only the hidden tokens, without walking the page.
    live.evaluate("() => {window.walks = 0; const real = document.createTreeWalker; document.createTreeWalker = function(...args) {walks++; return real.apply(this, args);}; document.body.className = 'on'}")
    live.wait_for_function("document.querySelector('#fade a') && document.querySelector('#menu a')")
    assert live.evaluate('walks') == 0
    assert live.locator('#never a').count() == 0
    live.evaluate('chrome.storage.local.set({enabled: false})')
    live.wait_for_function("!document.querySelector('a')")
    assert text('restore') == text('target') == text('normalize') == f'see {a} ok'
    assert live.evaluate("el('restore').firstChild === nodes.restore && el('restore').childNodes.length === 1")
    live.close()
    browser.close()
print('Chromium DOM regression checks passed (mocked extension APIs).')
