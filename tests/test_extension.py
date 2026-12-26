"""Real Chromium extension integration against a local HTTP fixture (no external sites)."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from tempfile import TemporaryDirectory
import base64
import os
from playwright.sync_api import sync_playwright

EXT = Path(__file__).resolve().parents[1] / 'extension'
TOKEN = base64.b64encode(b'https://example.com/research').decode()

class Fixture(BaseHTTPRequestHandler):
    def do_GET(self):
        content = f'<!doctype html><meta charset="utf-8"><p id="link">{TOKEN}</p><textarea>{TOKEN}</textarea><div hidden id="hidden">{TOKEN}</div>'.encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), Fixture)
Thread(target=server.serve_forever, daemon=True).start()
try:
    with TemporaryDirectory() as profile, sync_playwright() as p:
        path = os.environ.get('CHROMIUM_PATH')
        args = ['--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}']
        options = {'executable_path': path} if path else {'channel': 'chromium'}
        context = p.chromium.launch_persistent_context(profile, headless=True, args=args, **options)
        try:
            worker = context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker', timeout=15000)
            assert worker.url.startswith('chrome-extension://'), worker.url
            page = context.pages[0]
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_selector('#link a')
            assert page.locator('#link a').get_attribute('href') == 'https://example.com/research'
            assert page.locator('#hidden a').count() == 0
            page.evaluate("document.querySelector('#hidden').hidden = false")
            page.wait_for_selector('#hidden a')
            assert page.locator('textarea').input_value() == TOKEN
            worker.evaluate("chrome.storage.local.set({enabled:false})")
            page.wait_for_function("document.querySelector('#link a') === null")
            assert page.locator('#link').inner_text() == TOKEN
            worker.evaluate("chrome.storage.local.set({enabled:true})")
            page.wait_for_selector('#link a')
            worker.evaluate("chrome.storage.local.set({'site:127.0.0.1':true})")
            page.wait_for_function("document.querySelector('#link a') === null")
            worker.evaluate("chrome.storage.local.remove('site:127.0.0.1')")
            page.wait_for_selector('#link a')
            popup = context.new_page()
            popup.goto(worker.url.rsplit('/', 1)[0] + '/popup.html')
            popup.wait_for_function("!document.querySelector('#enabled').disabled")
            assert popup.locator('a.support-link').get_attribute('href') == 'https://buymeacoffee.com/minimalorbit'
            popup.locator('#encoded').fill('7JWI64WV')
            assert popup.locator('#decoded').inner_text() == '안녕'
            popup.locator('#encoded').fill('not base64!')
            assert 'invalid' in popup.locator('#decoded').get_attribute('class')
            page.evaluate("getSelection().selectAllChildren(document.querySelector('#link'))")
            popup.evaluate("id => {chrome.tabs.query = async () => [{id}]}", worker.evaluate("chrome.tabs.query({}).then(tabs => tabs.find(tab => tab.index === 0).id)"))
            popup.locator('#encoded').fill('')
            popup.locator('#selection').click()
            popup.wait_for_function("document.querySelector('#encoded').value !== ''")
            assert popup.locator('#encoded').input_value() == TOKEN
            assert popup.locator('#decoded').inner_text() == 'https://example.com/research'
            page.evaluate("getSelection().removeAllRanges(); document.body.append(Object.assign(document.createElement('p'), {id: 'plain', textContent: '7JWI64WV'})); getSelection().selectAllChildren(document.querySelector('#plain'))")
            popup.locator('#selection').click()
            popup.wait_for_function("document.querySelector('#decoded').textContent === '안녕'")
            popup.locator('#enabled').click()
            page.wait_for_function("document.querySelector('#link a') === null")
            assert page.locator('#link').inner_text() == TOKEN
        finally:
            context.close()
finally:
    server.shutdown()
    server.server_close()
print('Real unpacked extension integration checks passed.')
