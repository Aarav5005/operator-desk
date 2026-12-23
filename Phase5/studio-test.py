from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 page=b.new_page(reduced_motion='reduce')
 page.route('**/app.js',lambda r:r.fulfill(body='',content_type='application/javascript'))
 page.goto(Path('index.html').resolve().as_uri())
 page.evaluate("""()=>{statusEl=document.querySelector('#status');statusEl.textContent='0 documents';document.querySelector('#mode').textContent='Simulator only  ·  Supervised'}""")
 for w,h in [(1366,768),(1024,640),(800,600)]:
  page.set_viewport_size(dict(width=w,height=h))
  page.screenshot(path=f'studio-{w}.png')
  assert page.evaluate("['body','header','#rail','#workspace'].every(s=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth+1})"),w
 page.evaluate("""()=>{document.querySelector('#jobs').innerHTML='<button>Oak</button><button>Elm</button>'}""")
 page.fill('#findDoc','elm')
 assert page.locator('#jobs button:visible').all_text_contents()==['Elm']
 page.evaluate('''()=>{window.operator=async(cmd,p)=>{
 if(cmd==='scanBill'){window.scanned=true;return {busy:true,message:'Reading page 1 of 1'}}
 if(cmd==='scanStatus')return {busy:false,message:window.scanned?'Practice draft ready':''}
 if(cmd==='draftPreview'){window.openedDraft=p.id;return true}
 return {pending:0,items:[
 {id:'one',supplier:'Meadow Paper Works',invoice:'INV-2904',rows:3,amount:642000,total:650000,freight:8000,warnings:['Freight requires separate entry']},
 {id:'two',supplier:'North Studio',invoice:'INV-001',rows:0,warnings:['Missing quantity']}
 ]}}}''')
 page.click('#draftList')
 assert page.locator('#billResults article').count()==2
 assert page.locator('#billResults button').count()==1
 assert 'below' in page.inner_text('#billResults')
 page.screenshot(path='studio-review.png')
 page.click('#scanBill')
 assert page.is_disabled('#scanBill')
 assert page.is_visible('#scanProgress')
 page.screenshot(path='studio-reading.png')
 page.get_by_text('Practice draft ready').wait_for(timeout=5000)
 assert not page.is_disabled('#scanBill')
 page.click('#billResults button')
 assert page.evaluate('window.openedDraft')=='one'
 page.keyboard.press('Escape')
 assert not page.is_visible('#bills')
 page.evaluate('()=>{window.operator=async()=>{throw Error()}}')
 page.click('#draftList')
 page.get_by_text('Unable to read local drafts.',exact=False).wait_for(timeout=3000)
 b.close()

