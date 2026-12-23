'use strict'
const $=id=>document.getElementById(id),api=window.operator
let state,current,watching=false,busy=false,signature='',corrected=false
const frame=()=>($('erp').hidden?$('rehearsal'):$('erp')).contentDocument
function registerFor(j){
 $('erp').hidden=j.source==='Practice'
 $('rehearsal').hidden=!$('erp').hidden
}
const say=e=>$('error').textContent=e.message||String(e)
const key=t=>JSON.stringify(Object.keys(t[0]||{}).sort())
const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'')
const aliases={quantity:['qty','quantityordered'],sku:['itemcode','skucode'],description:['itemdescription','skudescription'],image:['picture','itemphoto'],po:['ponumber','documentnumber','pono'],date:['podate','orderdate'],vendor:['vendorname','supplier'],invoice:['billnumber','invoiceno'],amount:['total','grandtotal']}
const modules=kind=>kind==='Order'?['SKU','PO','Service']:kind.split('+')
aliases.customer=['buyer','buyername','customername']
aliases.invoice.push('invoicenumber','billno','invoiceid')
aliases.vendor.push('suppliername')
aliases.amount.push('invoicetotal','totalamount','amountpayable')
function billColumns(table){
 const cols=Object.keys(table[0]||{})
 const result={}
 for(const field of ['invoice','vendor','date','amount','currency']){
   const options=cols.filter(col=>(field==='date'?['date','billdate','invoicedate']:[field,...aliases[field]||[]]).includes(normalize(col)))
   result[field]=options.length===1?options[0]:''
 }
 return result.invoice&&(result.vendor||result.amount)?result:null
}
const names=kind=>[...new Set(modules(kind).flatMap(k=>state.fields[k]))]
function routine(kind){
 if(![...$('routine').options].some(o=>o.value===kind))$('routine').add(new Option(modules(kind).join(' → '),kind))
 $('routine').value=kind
}
let alertView=''
function showAlerts(items){
 const signature=JSON.stringify(items.map(({digest,id,until,ack})=>[digest,id,until,ack]))
 if(signature===alertView)return
 alertView=signature
 $('reminders').hidden=!items.length
 $('alertCount').textContent='Reminders · '+items.filter(a=>!a.ack&&!a.until).length+' active · '+items.length+' total'
 $('alerts').replaceChildren()
 for(const a of items){
   const card=document.createElement('article'),title=document.createElement('strong'),info=document.createElement('p')
   title.textContent=a.body
   info.textContent=a.name+(a.ack?' · Acknowledged':a.until?' · Snoozed until '+new Date(a.until).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'')
   card.append(title,info)
   const add=(text,action)=>{
     const b=document.createElement('button');b.textContent=text
     b.onclick=async()=>{
       try{
         if(action==='open')return select(state.jobs.find(j=>j.digest===a.digest))
         draw(await api('alert',{digest:a.digest,id:a.id,action}))
       }catch(e){say(e)}
     }
     card.append(b)
   }
   add('Open job','open')
   if(a.ack||a.until)add('Restore','restore')
   else{add('Snooze 1 hour','snooze');add('Acknowledge','ack')}
   $('alerts').append(card)
 }
}
function setup(s){
 const status=k=>{
   if(!s[k])return 'Optional'
   if(s.errors[k])return 'Check connection'
   if(s.polling.includes(k))return 'Checking…'
   if(!s.lastSync[k])return 'Awaiting first sync'
   return 'Synced '+new Date(s.lastSync[k]).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})
 }
 $('folderHealth').textContent=s.errors.Folder?'Unavailable':'Watching'
 $('driveHealth').textContent=status('Drive')
 $('mailHealth').textContent=status('Gmail')
 $('drive').disabled=!!s.Drive
 if(s.Drive)$('drive').value=s.Drive
 $('autoHealth').textContent=s.auto?'Practice enabled':'Review required'
 const review=s.jobs.find(j=>j.status==='Review')
 const done=s.jobs.some(j=>j.status==='Done')
 $('nextTitle').textContent=review?'Review the next document':done?'Practice entry verified':s.jobs.length?'Preparing your document':'Rehearse your first order'
 $('nextText').textContent=review?review.name+' · '+review.reason:done?'Open a completed job to check its steps or prepare a browser draft.':s.jobs.length?'The workroom is reading your file.':'Use fictional data to practice. Your local inbox is ready. Google and browser setup can wait.'
 $('sample').hidden=!!s.jobs.length&&!review
 $('sample').textContent=review?'Open for review':'Try a two-product order'
}
function showERP(on){
 document.querySelector('main').classList.toggle('showERP',on)
 $('toggleERP').setAttribute('aria-pressed',String(on))
}
$('toggleERP').onclick=()=>showERP($('toggleERP').getAttribute('aria-pressed')!=='true')
$('settings').onclick=()=>$('connections').showModal()
$('closeSettings').onclick=()=>$('connections').close()
$('browse').onclick=$('import').onclick=()=>$('files').click()
async function importFiles(files){
 const errors=[]
 for(const f of files){
   try{
     if(f.size>12000000)throw Error('File exceeds 12 MB')
     const result=await api('import',{name:f.name,bytes:new Uint8Array(await f.arrayBuffer())})
     if(result.duplicate)errors.push(f.name+' is already in the inbox.')
   }catch(e){errors.push(f.name+' · '+e.message)}
 }
 $('error').textContent=errors.join(' ')
}
$('files').onchange=async()=>{await importFiles(Array.from($('files').files));$('files').value=''}
document.ondragover=e=>{e.preventDefault();$('workspace').classList.add('drag')}
document.ondragleave=()=>$('workspace').classList.remove('drag')
document.ondrop=e=>{e.preventDefault();document.ondragleave();importFiles(Array.from(e.dataTransfer.files))}
function summary(values){
 const table=document.createElement('table')
 const add=(tag,cells)=>{
   const tr=table.insertRow()
   for(const value of cells){const cell=document.createElement(tag);cell.textContent=value||'—';tr.append(cell)}
 }
 const keys=Object.keys(values[0]||{})
 const priority=['po','invoice','vendor','amount','currency','movement','sku','description','quantity','unit','warehouse','direction','date','deadline']
 const rank=k=>priority.includes(k)?priority.indexOf(k):100
 keys.sort((a,b)=>rank(a)-rank(b))
 add('th',['Field',...values.slice(0,25).map((v,i)=>'Row '+(i+1))])
 for(const k of keys)add('td',[['po','sku'].includes(k)?k.toUpperCase():k[0].toUpperCase()+k.slice(1),...values.slice(0,25).map(v=>v[k])])
 $('summaryGrid').replaceChildren(table)
 $('matchCount').textContent=values.length+' source rows · '+keys.length+' fields'+(values.length>25?' · First 25 shown. Check other rows below.':'')
}
function draw(s){
 state=s
 $('empty').hidden=!!s.jobs.length
 setup(s)
 showAlerts(s.alerts)
 const days=Math.max(0,Math.ceil((s.since+604800000-Date.now())/86400000))
 $('mode').textContent='Simulator only  ·  '+(days?'Supervised · '+days+' days left':s.auto?'Local routines active':'Supervised')
 $('root').textContent=s.root;$('auto').checked=s.auto
 $('status').textContent=s.jobs.filter(j=>j.status==='Review').length+' need review · '+s.jobs.filter(j=>j.status==='Done').length+' complete  '+Object.values(s.errors).join(' ')
 for(const kind of ['Drive','Gmail'])$(kind).textContent=s[kind]?'Disconnect '+s[kind]:'Connect '+kind
 $('senders').disabled=$('mail').disabled=!!s.Gmail
 if(s.Gmail){$('mail').value=s.Gmail;$('senders').value=s.senders.join(', ')}
 $('jobs').replaceChildren()
 for(const j of s.jobs){
   const b=document.createElement('button'),note=document.createElement('small')
   b.textContent=j.status+' · '+j.name;note.textContent=j.source+' · '+(j.reason||j.done.length+' verified steps')
   b.append(note);b.classList.toggle('active',j.digest===current?.digest)
   b.onclick=()=>select(j);$('jobs').append(b)
 }
 $('log').textContent=s.log.slice().reverse().map(x=>new Date(x.time).toLocaleTimeString()+' '+x.name+' · '+x.status).join('\n')
}
$('operation').onchange=()=>{
 $('code').value=''
 const op=current.ops[$('operation').selectedIndex]
 $('values').textContent=JSON.stringify({fields:op.header,lines:op.lines},null,2)
}
$('offer').onclick=async()=>{
 const digest=current.digest,index=$('operation').selectedIndex
 $('offer').disabled=true
 try{
   const code=await api('handoff',{digest,index,url:$('portal').value})
   if(current.digest===digest&&$('operation').selectedIndex===index){$('code').value=code;$('code').select()}
 }catch(e){say(e)}finally{$('offer').disabled=false}
}
function select(j){
 if(watching||busy)return
 $('intro').hidden=true
 $('docTitle').textContent=j.name
 registerFor(j)
 $('photos').replaceChildren()
 for(const pic of j.pictures||[]){
   const card=document.createElement('article'),img=new Image(),label=document.createElement('p'),save=document.createElement('button')
   const codes=(j.rows||[]).filter(r=>r.image===pic.name).map(r=>r.sku)
   label.textContent='Excel row '+pic.row+' · '+(pic.column||'Picture')+(codes.length?' · SKU '+codes.join(', '):'')
   img.width=100;img.src=pic.thumb;img.alt=label.textContent
   save.textContent='Save original photo'
   save.hidden=!pic.type
   save.onclick=async()=>{
     try{if(await api('picture',{digest:j.digest,name:pic.name}))save.textContent='Saved · save another copy'}catch(e){say(e)}
   }
   card.append(label,img,save);$('photos').append(card)
 }
 $('learnChange').checked=false;$('remember').checked=true
 current=j;$('selected').textContent=[j.source,j.reason==='Teach this layout'?'Check the suggested matches before approval':j.reason||j.status,...(j.notes||[]),...(j.suggestions||[])].join(' · ')
 $('workspace').scrollTop=0
 $('resume').hidden=!j.recovering
 $('stockCheck').hidden=!j.rejectedStock
 if(j.rejectedStock){
   const h=j.ops.find(o=>o.key===j.rejectedStock).header
   $('stockInfo').textContent=[h.movement,h.sku,h.warehouse,'Requested '+h.quantity].join(' · ')
   $('stockAmount').value=''
 }
 $('transfer').hidden=j.source==='Practice'||j.status!=='Done'||!j.ops?.length
 $('transfer').open=false;$('code').value=''
 if(!$('transfer').hidden){
   $('operation').replaceChildren(...j.ops.map(o=>new Option(o.key)))
   $('operation').onchange()
 }
 if(j.recovering)$('selected').textContent+=' · '+j.verified.length+' previously verified. Check '+(j.intent||'remaining steps')+'. Resuming will save missing entries from the approved order.'
 $('lesson').hidden=j.status!=='Review'||!!j.recovering
 if($('lesson').hidden)return
 $('observed').textContent=''
 const headers=Object.keys(j.table?.[0]||{}).map(normalize)
 const guess=headers.includes('movement')?'Inventory':headers.includes('inspection')&&!headers.includes('sku')?'Service':headers.includes('sku')&&!headers.some(c=>['po','ponumber','pono'].includes(c))?'SKU':headers.includes('sku')&&!headers.includes('inspection')?'PO':'Order'
 routine(j.kind||state.lessons[j.layout]?.kind||guess)
 match()
 if(j.rows?.length){$('edit').value=j.rows.map(r=>JSON.stringify(r)).join('\n');corrected=true;editRows()}
}
function pairs(){return Object.fromEntries([...$('pairs').querySelectorAll('select')].map(e=>[e.name,e.value]))}
function rows(){return current.table.map(r=>Object.fromEntries(Object.entries(pairs()).map(([k,c])=>[k,String(r[c]||'')])))}
function preview(){
 corrected=false
 $('edit').value=(current.table.length?rows():[Object.fromEntries(names($('routine').value).map(k=>[k,'']))]).map(r=>JSON.stringify(r)).join('\n')
 editRows()
 $('preview').textContent=current.table.length+' source rows\n'+Object.entries(current.table[0]||{}).map(([k,v])=>k+' = '+v).join('\n')+(current.raw?'\n'+current.raw:'')
}
function editRows(){
 const values=$('edit').value.split('\n').map(v=>JSON.parse(v))
 summary(values)
 $('row').replaceChildren(...values.map((r,i)=>new Option('Row '+(i+1)+' · '+(r.po||r.invoice||r.sku||'Check entry'),i)))
 $('row').onchange=()=>{
   const row=values[Number($('row').value)]
   $('corrections').replaceChildren()
   for(const [key,value] of Object.entries(row)){
     const l=document.createElement('label'),input=document.createElement('input')
     l.textContent=key;input.value=value
     input.oninput=()=>{
       row[key]=input.value.trim();corrected=true
         summary(values)
       $('edit').value=values.map(r=>JSON.stringify(r)).join('\n')
       $('remember').checked=false
     }
     l.append(input);$('corrections').append(l)
   }
 }
 $('row').onchange()
}
function match(){
 const cols=Object.keys(current.table[0]||{}),saved=state.lessons[current.layout]
 $('pairs').replaceChildren()
 for(const name of names($('routine').value)){
   const l=document.createElement('label'),sel=document.createElement('select');l.textContent=name;sel.name=name
   sel.add(new Option('Choose column',''))
   for(const col of cols)sel.add(new Option(col,col))
   const possible=cols.filter(c=>[name,...aliases[name]||[]].includes(normalize(c))&&!(name==='date'&&$('routine').value==='Bill'&&normalize(c)==='podate'))
   const bill=$('routine').value==='Bill'?billColumns(current.table):null
   sel.value=saved?.pairs[name]??bill?.[name]??(possible.length===1?possible[0]:'')
   sel.onchange=preview;l.append(sel);$('pairs').append(l)
 }
 preview()
}
async function parse(j){
 let raw='',table=[],reason='',pictures=[],notes=[],order=false
 try{
   const file=new File([await api('file',j)],j.name)
   if(/\.(xlsx|csv|tsv)$/i.test(j.name)){
     const data=(await Documents.table(file)).filter(row=>row.some(x=>String(x).trim()))
     if(/\.xlsx$/i.test(file.name))pictures=await attachPictures(file,data)
     const cols=data.shift().map(c=>c.trim())
     if(!data.length||data.length>10000||cols.some(c=>!c||!normalize(c))||new Set(cols.map(normalize)).size!==cols.length||data.some(r=>r.length>cols.length))throw Error('Check column names and row count')
     table=data.map(r=>Object.fromEntries(cols.map((c,i)=>[c,String(r[i]??'').trim()])))
   }else{
     const out=await Documents.read(file,msg=>$('status').textContent=msg)
     raw=out.raw;notes=out.notes||[];table=out.orderRows||[Object.fromEntries(Plans.parse(out.source))]
     order=out.kind==='PO'
     reason='Compare extracted values to original'
   }
 }catch(e){reason=e.message}
 return api('parsed',{digest:j.digest,raw,table,key:key(table),reason,pictures,notes,order,bill:billColumns(table)})
}
for(const cmd of ['resume','correctStock'])$(cmd).onclick=async()=>{
 try{
   const digest=current.digest
   draw(await api(cmd,{digest,key:current.rejectedStock,amount:$('stockAmount').value}))
   if(current.digest===digest){$('stockCheck').hidden=$('resume').hidden=true;$('selected').textContent='Queued for verification'}
 }catch(e){say(e)}
}
function drive(op,required=false){
 const d=frame(),el=id=>d.getElementById(id)
 el('kind').value=op.kind;el('kind').dispatchEvent(new Event('change'))
 const values={...op.header,...(op.lines?{lines:JSON.stringify(op.lines)}:{})}
 const search=()=>{el('lookup').value=op.key;el('find').click();return el('result').textContent}
 const same=()=>Object.entries(values).every(([k,v])=>d.forms[0].elements.namedItem(k)?.value===v)
 const result=search()
 if(result==='Found'){if(!same())throw Error('Existing record differs. Check revision.');return}
 if(result!=='No match')throw Error('Unrecognized ERP response')
 if(required)throw Error('Previously verified record missing. Reconcile '+op.key+' before continuing.')
 for(const [k,v] of Object.entries(values)){
   const e=d.forms[0].elements.namedItem(k)
   if(!e||e.value||e.disabled||e.labels[0]?.textContent!==k)throw Error('Changed or occupied field '+k)
   e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))
 }
 if(!same())throw Error('Draft changed')
 d.forms[0].querySelector('button').click()
 if(op.kind==='Inventory'&&op.header.direction==='OUT'&&el('result').textContent==='Invalid movement or insufficient stock'&&search()==='No match'){
   throw Object.assign(Error('Insufficient stock'),{rejectedStock:true})
 }
 if(el('result').textContent!=='Saved')throw Error(el('result').textContent||'Save failed')
 if(search()!=='Found'||!same())throw Error('Verify the prior save manually')
}
async function tick(){
 if(busy||watching)return
 busy=true
 try{
   let s=await api('state')
   const job=s.jobs.find(x=>x.status==='Ready')||s.jobs.find(x=>x.status==='New')
   if(job?.status==='New')s=await parse(job)
   else if(job){
     const digest=job.digest
     registerFor(job)
     s=await api('start',{digest})
     const {attempt,verified}=s.jobs.find(x=>x.digest===digest)
     for(const op of job.ops){
       let error,rejectedStock
       await api('intent',{digest,attempt,key:op.key})
       try{drive(op,verified?.includes(op.key))}catch(e){error=e.message;rejectedStock=e.rejectedStock}
       s=await api('step',{digest,attempt,key:op.key,error,rejectedStock})
       if(error)break
     }
   }
   draw(s)
   }catch(e){say(e)}finally{
     busy=false
     const updated=state?.jobs.find(j=>j.digest===current?.digest)
     if(updated&&updated.status!==current.status)select(updated)
     if(!current&&state?.jobs.length){
       const first=state.jobs.find(j=>j.status==='Review')||state.jobs.find(j=>j.status==='Done')
       if(first)select(first)
     }
     if(current)registerFor(current)
   }
}
$('routine').onchange=match;$('edit').oninput=()=>corrected=true
let demonstration=null
$('sequence').onclick=()=>{
 if(watching||busy)return
 $('finish').hidden=false
 showERP(true)
 const d=frame(),selector=d.getElementById('kind'),form=d.forms[0]
 const steps=[],observed=new Map()
 let last=selector.value
 const save=form.querySelector('button'),find=d.getElementById('find')
 function capture(){
   const filled=[...form.elements].filter(e=>e.name&&e.value.trim())
   if(filled.length){
     steps.push(last)
     for(const e of filled){
       if(e.name==='lines')continue
       const matches=Object.entries(current.table[0]||{}).filter(([k,v])=>v===e.value.trim())
       const col=matches.length===1?matches[0][0]:''
       observed.set(e.name,observed.has(e.name)&&observed.get(e.name)!==col?'':col)
     }
   }
   last=selector.value
   $('observed').textContent=steps.length?'Captured '+steps.join(' → '):'Enter one or more first-row values in each module. Switch modules to continue.'
 }
 function prevent(e){e.preventDefault();e.stopImmediatePropagation()}
 selector.dispatchEvent(new Event('change'))
 selector.addEventListener('change',capture,true)
 form.addEventListener('submit',prevent,true)
 watching=true
 for(const el of [save,find,$('approve'),$('watch'),$('sequence'),$('routine')])el.disabled=true
 $('cancelLesson').hidden=false
 $('observed').textContent='Enter first-row values in each practice module. Switch modules in order, then finish. Saving is disabled.'
 demonstration=accept=>{
   if(accept)capture()
   selector.removeEventListener('change',capture,true)
   form.removeEventListener('submit',prevent,true)
   for(const el of [save,find,$('approve'),$('watch'),$('sequence'),$('routine')])el.disabled=false
   $('cancelLesson').hidden=true;$('finish').hidden=true;watching=false;demonstration=null
   selector.dispatchEvent(new Event('change'))
   if(!accept){$('observed').textContent='Lesson cancelled.';return}
   if(!steps.length||new Set(steps).size!==steps.length){
     $('observed').textContent='Try again. Enter values once per module. Multiple rows repeat automatically.';return
   }
   const path=steps.join('+')
   routine(path==='SKU+PO+Service'?'Order':path)
   match()
   for(const select of $('pairs').querySelectorAll('select'))if(observed.has(select.name))select.value=observed.get(select.name)
   preview()
   $('observed').textContent=steps.join(' → ')+' · '+[...observed.values()].filter(Boolean).length+' demonstrated matches. Check all remaining columns before approving.'
 }
}
$('cancelLesson').onclick=()=>demonstration?.(false)
$('watch').onclick=()=>{
 $('finish').hidden=false
 showERP(true)
 watching=true;$('watch').disabled=true;$('approve').disabled=true
 $('selected').textContent='Watching the practice form. Enter distinct first-row values. Finish before saving.'
 const d=frame(),kind=d.getElementById('kind')
 kind.value=modules($('routine').value)[0]
 kind.dispatchEvent(new Event('change'))
}
$('finish').onclick=()=>{
 $('finish').hidden=true
 if(demonstration)return demonstration(true)
 if(!watching)return
 watching=false;$('watch').disabled=false;$('approve').disabled=false
 let n=0
 for(const e of frame().forms[0].elements){
   if(!e.name||!e.value)continue
   const matches=Object.entries(current.table[0]||{}).filter(([k,v])=>v===e.value)
   const sel=[...$('pairs').querySelectorAll('select')].find(x=>x.name===e.name)
   if(sel&&matches.length===1){sel.value=matches[0][0];n++}
 }
 $('selected').textContent=n+' demonstrated matches. Verify the remaining columns.';preview()
}
$('approve').onclick=async()=>{
 try{
   const data=corrected?$('edit').value.trim().split('\n').map(x=>JSON.parse(x)):rows()
   const s=await api('approve',{digest:current.digest,rows:data,kind:$('routine').value,pairs:pairs(),key:key(current.table),train:$('learnChange').checked,remember:$('remember').checked&&/\.(csv|tsv|xlsx)$/i.test(current.fileName||current.name)})
   draw(s);const j=s.jobs.find(j=>j.digest===current.digest)
   $('selected').textContent=j.reason||j.status;$('lesson').hidden=j.status!=='Review'
 }catch(e){say(e)}
}
for(const id of ['folder','open','sample','auto','Drive','Gmail','browser','extension'])$(id).onclick=async()=>{
 if(!state)return
 const review=state.jobs.find(j=>j.status==='Review')
 if(id==='sample'&&review){select(review);return}
 $('error').textContent=''
 $(id).disabled=true
 try{
   const cmd=['Drive','Gmail'].includes(id)?state[id]?'disconnect':'connect':id
   draw(await api(cmd,{kind:id,senders:$('senders').value,value:$(id==='browser'?'portal':id==='Drive'?'drive':'mail').value.trim(),enabled:$('auto').checked}))
   if(id==='browser')$('portalHealth').textContent='Opened · verify access'
 }catch(e){$('connections').close();say(e);$('error').scrollIntoView({block:'nearest'})}
 finally{$(id).disabled=false}
}
for(const k of ['Order','SKU','PO','Service','Bill','Inventory'])$('routine').add(new Option(k==='Order'?'SKU → PO → Service request':k,k))
setInterval(tick,1200);tick()
function photoWorkbook(pictureBytes){
 return fflate.zipSync({
   'xl/worksheets/sheet1.xml':fflate.strToU8('<worksheet><sheetData><row r="1"><c><v>SKU</v></c><c><v>Picture</v></c><c><v>Description</v></c><c><v>Unit</v></c></row><row r="2"><c r="A2"><v>PHOTO01</v></c><c r="C2"><v>Wooden tray</v></c><c r="D2"><v>PCS</v></c></row></sheetData></worksheet>'),
   'xl/drawings/drawing1.xml':fflate.strToU8('<root xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><oneCellAnchor><from><row>1</row><col>1</col></from><pic><blip r:embed="r1"/></pic></oneCellAnchor></root>'),
   'xl/drawings/_rels/drawing1.xml.rels':fflate.strToU8('<Relationships><Relationship Id="r1" Target="../media/product.png"/></Relationships>'),
   'xl/media/product.png':pictureBytes})
}
async function fixture(){
 const photo=document.createElement('canvas')
 photo.width=8;photo.height=8
 const pictureBytes=Uint8Array.from(atob(photo.toDataURL().split(',')[1]),c=>c.charCodeAt(0))
 const compressed=photoWorkbook(pictureBytes)
 const entry=['ABC',''];entry.rowNumber=2
 const pics=await attachPictures(new File([compressed],'picture.xlsx'),[['sku','picture'],entry])
 if(pics.length!==1||entry[1]!==pics[0].name||!pics[0].thumb.startsWith('data:image/jpeg'))throw Error('Picture mismatch')
 const wait=async check=>{for(let i=0;i<120;i++){if(check())return;await new Promise(r=>setTimeout(r,100))}throw Error($('error').textContent||JSON.stringify(state?.jobs.map(j=>[j.status,j.reason])))}
 await wait(()=>!busy&&state?.jobs[0]?.status==='Review')
 if($('folderHealth').textContent!=='Watching'||$('mailHealth').textContent!=='Optional'||$('driveHealth').textContent!=='Optional')throw Error('Incorrect initial source health')
 $('sample').click()
 if(!$('intro').hidden||current?.digest!==state.jobs[0].digest)throw Error('Review shortcut failed')
 $('watch').click()
 frame().forms[0].elements.namedItem('sku').value='SKU-001';$('finish').click()
 $('approve').click()
 await wait(()=>state.jobs[0]?.status==='Done')
 const original=state.jobs[0].ops
 await wait(()=>!busy)
 $('jobs').firstChild.click()
 if($('transfer').hidden)throw Error('No desktop handoff')
 $('portal').value='https://practice.example/po'
 $('operation').selectedIndex=original.findIndex(o=>o.kind==='PO')
 $('operation').onchange()
 await $('offer').onclick()
 if(!/^\d+-[a-f0-9]{48}$/.test($('code').value)||!$('values').textContent.includes('SKU-002'))throw Error('Handoff failed '+$('error').textContent)
 for(const o of original)drive(o)
 const test=(kind,key,header)=>drive({kind,key:JSON.stringify([kind,...key]),header})
 test('Bill',['ACME','B01'],{invoice:'B01',vendor:'Acme',date:'2026-12-22',amount:'400',currency:'INR'})
 const movement={movement:'M01',sku:'SKU-001',warehouse:'Plant',direction:'IN',quantity:'5'}
 test('Inventory',['M01'],movement)
 test('Inventory',['M02'],{...movement,movement:'M02',direction:'OUT',quantity:'3'})
 let held=false
 try{test('Inventory',['M03'],{...movement,movement:'M03',direction:'OUT'})}catch(e){held=e.rejectedStock===true&&/insufficient stock/i.test(e.message)}
 const records=frame().getElementById('records').children.length
 if(!held||records!==7)throw Error('Unexpected register or inventory check')
 await api('second')
 await wait(()=>state.jobs[0]?.name==='second.csv'&&state.jobs[0]?.status==='Review')
 if(state.jobs[0].ops?.find(o=>o.kind==='PO')?.header.po!=='TR-815')throw Error('Lesson transfer failed')
 await wait(()=>!busy)
 $('jobs').firstChild.click()
 for(const i of [0,1]){
   $('row').value=String(i);$('row').onchange()
   const field=[...$('corrections').querySelectorAll('input')].find(el=>el.parentElement.textContent==='watcher')
   field.value='Backup watcher';field.oninput()
 }
 $('learnChange').checked=true;$('approve').click()
 await wait(()=>state.jobs[0]?.status==='Done')
 await api('third')
 await wait(()=>state.jobs[0]?.name==='third.csv'&&state.jobs[0]?.status==='Review')
 if(state.jobs[0].suggestions?.length!==2||state.jobs[0].rows.some(r=>r.watcher!=='Backup watcher'||r.po!=='TR-816'))throw Error('Correction transfer failed')
 await wait(()=>!busy)
 busy=true
 const j=state.jobs[0],digest=j.digest
 await api('approve',{digest,kind:'Order',rows:j.rows,pairs:{},key:key(j.table)})
 const {attempt,ops}=(await api('start',{digest})).jobs[0]
 for(const op of ops){
   const p={digest,attempt,key:op.key}
   await api('intent',p)
   drive(op)
   if(op.kind==='PO')break
   await api('step',p)
 }
 return {status:state.jobs[1].status,records,held,learned:Object.keys(state.lessons).length,secondFile:'TR-815 mapped, supervised',thirdFile:'TR-816 two reviewed suggestions',pictureRow:pics[0].row}
}
async function verifyReload(){
 const count=()=>frame().getElementById('records').children.length
 for(let i=0;i<100;i++){
   await new Promise(r=>setTimeout(r,100))
   if(!busy&&state)break
 }
 const j=state.jobs[0],before=count()
 let blocked=false
 try{drive({kind:'SKU',key:'missing',header:{sku:'missing'}},true)}catch(e){blocked=e.message.includes('Previously verified')}
 if(!blocked||count()!==before)throw Error('Previously confirmed record silently replaced')
 if(!j.recovering||!j.intent?.includes('TR-816')||j.verified.length!==2)throw Error('Reload failed '+j.status+' '+j.intent)
 $('jobs').firstChild.click()
 if($('resume').hidden||!$('lesson').hidden)throw Error('Unsafe recovery UI')
 $('resume').click()
 for(let i=0;i<100;i++){
   await new Promise(r=>setTimeout(r,100))
   if(state.jobs[0].status==='Done'&&count()===before+1)return 'PO reused after reload, only service added'
 }
 throw Error(state.jobs[0].reason||'Recovery failed')
}
async function verifyPhoto(){
 const c=document.createElement('canvas');c.width=640;c.height=320
 const ctx=c.getContext('2d');ctx.fillStyle='teal';ctx.fillRect(0,0,640,320)
 const bytes=Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0))
 await api('photoTrial',{bytes:photoWorkbook(bytes)})
 for(let i=0;i<70;i++){
   await new Promise(r=>setTimeout(r,100))
   if(!busy&&state.jobs[0].name==='photos.xlsx'&&state.jobs[0].status==='Review')break
 }
 select(state.jobs[0])
 if(!current.pictures?.length||current.pictures[0].bytes)throw Error('Photo intake failed '+current.reason)
 routine('SKU');match();await $('approve').onclick()
 for(let i=0;i<60;i++){
   await new Promise(r=>setTimeout(r,100))
   if(!busy&&state.jobs[0].status==='Done')break
 }
 select(state.jobs[0])
 const expected='picture-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('')
 if(current.status!=='Done'||current.ops[0].header.image!==expected||!$('photos').textContent.includes('PHOTO01'))throw Error('Photo link failed '+current.reason)
 await $('photos').querySelector('button').onclick()
 if(!$('photos').textContent.includes('Saved'))throw Error('Photo export failed')
 return 'PHOTO01 original PNG matched source bytes and exported after approval'
}
async function verifyIsolation(){
 const inbox=state.jobs.find(j=>j.name==='arrival.csv')
 const original=JSON.stringify(state.lessons[inbox.layout])
 const count=()=>frame().getElementById('records').children.length
 const before=count()
 const wait=async status=>{
   for(let i=0;i<80;i++){
     await new Promise(r=>setTimeout(r,100))
     if(!busy&&state.jobs[0]?.source==='Practice'&&state.jobs[0].status===status)return state.jobs[0]
   }
   throw Error('Rehearsal '+state.jobs[0].status+' '+state.jobs[0].reason)
 }
 await api('sample')
 const sample=await wait('Review')
 select(sample)
 if(sample.layout===inbox.layout||sample.digest===inbox.digest||sample.suggestions?.length||count())throw Error('Practice data mixed with inbox')
 await $('approve').onclick()
 const complete=await wait('Done')
 select(complete)
 if(count()!==4||!$('transfer').hidden||!state.lessons[sample.layout])throw Error('Rehearsal did not stay local')
 select(inbox)
 if(count()!==before||original!==JSON.stringify(state.lessons[inbox.layout]))throw Error('Rehearsal modified inbox')
 return 'Identical file, separate lessons and four sample records, inbox unchanged'
}
async function verifyDocuments(){
 const c=document.createElement('canvas');c.width=1200;c.height=510
 const ctx=c.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
 ctx.fillStyle='black';ctx.font='40px Arial'
 ;['Supplier: Cedar Mills','Invoice No: 78432','Invoice Date: 22/12/2026','Grand Total: 12450.75','Currency: INR'].forEach((v,i)=>ctx.fillText(v,65,85+80*i))
 await api('documentTrial',{png:c.toDataURL().split(',')[1]})
 const job=name=>state.jobs.find(j=>j.name===name)
 for(let n=0;n<120;n++){
   await new Promise(r=>setTimeout(r,100))
   if(!busy&&job('scan.png')?.status==='Review'&&job('order.txt')?.status==='Review'&&job('twelve.pdf')?.status==='Review')break
 }
 const image=job('scan.png'),order=job('order.txt'),bill=image?.rows?.[0]
 const pdf=job('twelve.pdf')
 if(pdf?.table?.length!==12||!pdf.table.every((row,i)=>row.SKU==='CAT-'+(100+i)&&row.Quantity===String(10+i)&&row['PO number']==='TR-989'))throw Error('PDF '+JSON.stringify([pdf?.reason,pdf?.raw,pdf?.table?.[0]]))
 if(!bill||bill.invoice!=='78432'||bill.amount!=='12450.75'||bill.vendor!=='Cedar Mills'||bill.date!=='2026-12-22'||bill.currency!=='INR')throw Error('Image '+JSON.stringify([image?.reason,image?.raw,bill]))
 select(order)
 const items=rows()
 if(items.length!==2||items[0].sku!=='SKU-001'||items[0].quantity!=='20'||items[1].sku!=='SKU-002'||items[1].quantity!=='7'||items[1].customer!=='Cedar'||items[1].milestones!=='Inline|Final|OCA')throw Error('Lines '+JSON.stringify([items,order.reason]))
 await $('approve').onclick()
 for(let i=0;i<40;i++){
   await new Promise(r=>setTimeout(r,100))
   if(job('order.txt').status==='Done'&&job('order.txt').ops[0].lines.length===2)return 'Generated PNG invoice 5/5 fields, PDF 12/12 SKU and quantity pairs in review, two text PO lines saved after approval'
 }
 throw Error(job('order.txt').reason)
}
async function verifyBills(){
 const wait=async check=>{
   for(let n=0;n<60;n++){
     await new Promise(r=>setTimeout(r,100))
     if(!busy&&check())return
   }
   throw Error('Bill check '+JSON.stringify(state.jobs.slice(0,3).map(j=>[j.name,j.status,j.reason,j.rows])))
 }
 const count=()=>frame().getElementById('records').children.length,before=count()
 await api('billText')
 await wait(()=>state.jobs[0].name==='bill.txt'&&state.jobs[0].status==='Review')
 $('jobs').firstChild.click()
 const bill=state.jobs[0].rows?.[0]
 if($('routine').value!=='Bill'||bill?.invoice!=='00052'||bill.date!=='2026-12-22'||bill.amount!=='123450.75'||bill.currency!=='INR'||!$('selected').textContent.includes('day/month/year'))throw Error('Bill mapping '+JSON.stringify([bill,state.jobs[0].table,state.jobs[0].notes]))
 await $('approve').onclick()
 await wait(()=>state.jobs[0].status==='Done')
 await api('billBatch')
 await wait(()=>state.jobs[0].status==='Duplicate'&&state.jobs[1].status==='Review')
 if(count()!==before+1||state.jobs[1].rows[0].vendor!=='Other Mill')throw Error('Bill duplicate check failed')
 $('jobs').children[1].click()
 await $('approve').onclick()
 await wait(()=>state.jobs[1].status==='Done')
 if(count()!==before+2)throw Error('Missing second supplier')
 return 'Text and CSV invoice 00052, two suppliers, one repeat suppressed'
}
async function verifyStock(){
 const wait=async condition=>{
   for(let i=0;i<80;i++){
     await new Promise(r=>setTimeout(r,100))
     if(!busy&&state.jobs[0].name==='issue.csv'&&condition(state.jobs[0]))return
   }
   throw Error('Stock trial '+state.jobs[0].status+' '+state.jobs[0].reason+' '+$('error').textContent)
 }
 const count=()=>frame().getElementById('records').children.length
 const before=count()
 await api('stockTrial')
 await wait(j=>j.status==='Review')
 select(state.jobs[0]);await $('approve').onclick()
 await wait(j=>j.rejectedStock)
 select(state.jobs[0])
 if($('stockCheck').hidden||current.verified.length!==1||count()!==before)throw Error('Unverified rejection')
 $('stockAmount').value='4'
 await $('correctStock').onclick()
 await wait(j=>j.status==='Done')
 const job=state.jobs[0]
 if(job.ops[1].header.quantity!=='4'||count()!==before+1)throw Error('Incorrect inventory correction')
 drive(job.ops[1],true)
 return '90 rejected, 4 approved, prior SKU reused, one movement verified'
}
async function verifySequence(){
 const wait=async(name,status)=>{
   for(let n=0;n<70;n++){
     await new Promise(r=>setTimeout(r,100))
     if(!busy&&state.jobs[0]?.name===name+'.csv'&&state.jobs[0].status===status)return state.jobs[0]
   }
   throw Error('Sequence '+name+' '+state.jobs[0]?.reason+' '+$('error').textContent)
 }
 const d=frame(),kind=d.getElementById('kind'),count=()=>d.getElementById('records').children.length
 const before=count()
 const change=value=>{kind.value=value;kind.dispatchEvent(new Event('change'))}
 await api('sequence1');await wait('sequence1','Review')
 $('jobs').firstChild.click();$('sequence').click()
 change('SKU')
 d.forms[0].elements.namedItem('sku').value='PART-1'
 change('Inventory')
 d.forms[0].elements.namedItem('movement').value='REC-1'
 d.forms[0].querySelector('button').click()
 $('finish').click()
 if(count()!==before||$('routine').value!=='SKU+Inventory'||pairs().movement!=='Ticket'||pairs().sku!=='Part')throw Error('Capture failed '+$('observed').textContent)
 await $('approve').onclick();await wait('sequence1','Done')
 await api('sequence2')
 const next=await wait('sequence2','Review')
 if(next.ops?.map(o=>o.kind).join('+')!=='SKU+Inventory'||next.ops[1].header.movement!=='REC-2'||next.ops[0].header.sku!=='PART-2')throw Error('Sequence transfer failed')
 $('jobs').firstChild.click();await $('approve').onclick();await wait('sequence2','Done')
 if(count()!==before+4)throw Error('Unexpected sequence register')
 return 'Watched SKU then inventory, transferred Part and Ticket to second file, four verified records after review'
}
async function verifyAlerts(){
 const j=state.jobs[0]
 const item=()=>state.alerts.find(a=>a.digest===j.digest&&a.rank===3)
 const click=async text=>{
   const card=$('alerts').children[state.alerts.indexOf(item())]
   await [...card.querySelectorAll('button')].find(b=>b.textContent===text).onclick()
   draw(await api('state'))
 }
 $('reminders').open=true
 await click('Snooze 1 hour')
 if(!item().until)throw Error('Snooze failed')
 await click('Restore')
 await click('Acknowledge')
 if(!item().ack||state.jobs[0].status!=='Review')throw Error('Acknowledgement changed job')
 return 'Snoozed, restored and acknowledged without approving the order'
}
async function verifyWeek(){
 const count=()=>frame().getElementById('records').children.length
 const before=count()
 await api('week')
 for(let i=0;i<100;i++){
   await new Promise(r=>setTimeout(r,100))
   const unknown=state.jobs.find(j=>j.name.endsWith('TR-817'))
   const known=state.jobs.find(j=>j.name.endsWith('TR-818'))
   if(!busy&&known?.status==='Done'&&unknown?.status==='Review'&&unknown.reason.includes('New route')&&count()===before+2){
     $('jobs').children[state.jobs.indexOf(unknown)].click()
     await $('approve').onclick()
     for(let k=0;k<80;k++){
       await new Promise(r=>setTimeout(r,100))
       if(state.jobs.find(j=>j.digest===unknown.digest)?.status==='Done')break
     }
     await api('newRoute')
     for(let k=0;k<80;k++){
       await new Promise(r=>setTimeout(r,100))
       if(state.jobs[0].name==='route.csv'&&state.jobs[0].status==='Review'&&state.jobs[0].reason.includes('7 days left')&&count()===before+4)return 'TR-817 manually approved, TR-818 automatic, TR-819 supervised for seven days'
     }
     break
   }
 }
 throw Error(JSON.stringify(state.jobs.slice(0,3).map(j=>[j.name,j.status,j.reason])))
}

async function verifyImport(){
 $('settings').click()
 if(!$('connections').open)throw Error('Settings dialog unavailable')
 $('closeSettings').click()
 const file=new File(['SKU,Description,Unit\nZ-93,Tray,PCS'], 'manual.csv')
 const n=state.jobs.length
 await importFiles([file,file])
 for(let i=0;i<70;i++){
   await new Promise(r=>setTimeout(r,100))
   if(!busy&&state.jobs[0].source==='Manual'&&state.jobs[0].status==='Review')break
 }
 select(state.jobs[0])
 if(state.jobs.length!==n+1||$('routine').value!=='SKU'||!$('summaryGrid').textContent.includes('Z-93')||!$('error').textContent.includes('already'))throw Error('Import or review failed '+$('error').textContent)
 return 'Connections, manual import, duplicate warning, SKU inference and review table passed'
}
