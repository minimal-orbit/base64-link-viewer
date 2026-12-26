"""Deterministic viewport check and sustained feed churn with mocked extension storage."""
import argparse
import base64
import json
import statistics
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "extension"
TOKEN = base64.b64encode(b'https://example.com/research').decode()
MOCK = '''(() => {let listener; window.chrome={storage:{local:{get:async()=>({enabled:true})},onChanged:{addListener:f=>listener=f}}};window.setEnabled=value=>listener({enabled:{newValue:value}},'local');})();'''

def load(page):
    page.evaluate(MOCK)
    for filename in ['decode.js', 'content.js']:
        page.add_script_tag(path=ROOT/filename)

def viewport(browser):
    page = browser.new_page(viewport={'width': 900, 'height': 600})
    page.set_content('<style>body{margin:0}p{height:120px;margin:0;padding:0 5px}</style>' + ''.join(f'<p id="p{i}">{TOKEN}</p>' for i in range(1200)))
    page.evaluate('scrollTo(0, 900*120)')
    page.evaluate('''(() => {window.tasks=new Map(); let seq=0; window.requestIdleCallback=f=>{tasks.set(++seq,f);return seq};window.cancelIdleCallback=id=>tasks.delete(id);window.runSlice=()=>{const [id,f]=tasks.entries().next().value;tasks.delete(id);f({didTimeout:false,timeRemaining:()=>35})};})()''')
    load(page)
    page.wait_for_function('tasks.size>0')
    page.evaluate('runSlice()')
    result = page.evaluate('''() => ({visible: [...document.querySelectorAll('p a')].filter(a=>{const r=a.parentElement.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).length, first: !!document.querySelector('#p0 a'), total: document.querySelectorAll('p a').length})''')
    assert result['visible'] > 0 and not result['first'], result
    # Changes in a priority-scanned subtree before the ordinary scan starts must not be missed.
    page.evaluate('(token)=>document.querySelector("#p900").append(" ",token)', TOKEN)
    page.wait_for_timeout(30)
    page.evaluate('''() => {for(let i=0;tasks.size&&i<500;i++)runSlice()}''')
    assert page.locator('p a.base64-link-viewer-decoded').count() == 1201
    page.evaluate('setEnabled(false)')
    assert page.locator('p a.base64-link-viewer-decoded').count() == 0
    page.close()
    return result

def churn(browser, cycles, pause_ms):
    page=browser.new_page()
    page.set_content('<main id="feed"></main>')
    cdp=page.context.new_cdp_session(page)
    cdp.send('Performance.enable')
    load(page)
    page.wait_for_timeout(100)
    def metrics():
        cdp.send('HeapProfiler.collectGarbage')
        return {v['name']:v['value'] for v in cdp.send('Performance.getMetrics')['metrics']}
    samples=[]; durations=[]; start=time.monotonic()
    for i in range(cycles):
        t=time.monotonic()
        page.evaluate('''i => {const f=document.createDocumentFragment();for(let n=0;n<300;n++){const p=document.createElement('p');p.textContent=btoa('https://example.com/'+i+'/'+n);f.append(p)}document.querySelector('#feed').append(f)}''',i)
        page.wait_for_function("document.querySelectorAll('#feed a.base64-link-viewer-decoded').length===300")
        durations.append((time.monotonic()-t)*1000)
        page.evaluate("document.querySelector('#feed').replaceChildren()")
        page.wait_for_timeout(pause_ms)
        if i%max(1,cycles//8)==max(1,cycles//8)-1 or i==cycles-1:
            m=metrics(); samples.append({'cycle':i+1,'heap_mib':round(m['JSHeapUsedSize']/2**20,3),'task_duration_ms':round(m['TaskDuration']*1000,2),'nodes':m['Nodes']})
    # Disable while work remains queued; no new conversions, then enable and restore.
    page.evaluate('''token=>{document.querySelector('#feed').textContent=token;setEnabled(false)}''',TOKEN)
    page.wait_for_timeout(150)
    assert page.locator('#feed').inner_text()==TOKEN
    page.evaluate('setEnabled(true)')
    page.wait_for_function("document.querySelector('#feed a')!==null")
    page.evaluate('setEnabled(false)')
    assert page.locator('#feed').inner_text()==TOKEN
    page.close()
    return {'cycles':cycles,'links_per_cycle':300,'total_links':cycles*300,'pause_after_removal_ms':pause_ms,'elapsed_s':round(time.monotonic()-start,2),'conversion_wall_ms_median':round(statistics.median(durations),2),'samples_after_removal_gc':samples}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cycles',type=int,default=40)
    parser.add_argument('--pause-ms',type=int,default=100)
    args=parser.parse_args()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
        print(json.dumps({'viewport':viewport(browser),'churn':churn(browser,args.cycles,args.pause_ms)},indent=2))
        browser.close()
