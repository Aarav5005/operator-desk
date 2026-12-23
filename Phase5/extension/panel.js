'use strict'
const $=id=>document.getElementById(id), lab=!!$('practice'),P=window.Plans
const esc=t=>String(t).replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const example='Order ID = PO-1048\nBuyer = Alto\nVisit date = 2027-04-18\nStage = Final\nArticle = AC-12\nQuantity = 240'
const other='Order ID = PO-2103\nBuyer = Lumen\nVisit date = 2027-09-24\nStage = In-line\nArticle = DN-21\nQuantity = 160'
let binding=null,form=null,plan=null,approved=false,watching=false,ctx=null,storeKey='',request=null,session=null,locked=false
$('examples').hidden=!lab
if(!lab)$('goal').value=''
function tell(msg,bad=false){
 const el=$('feedback')
 el.textContent=msg;el.className=bad?'error':''
 if(form&&!bad&&!watching&&!msg.includes('verified')&&$('setup').hidden){
   const link=document.createElement('button')
   link.textContent=approved?'Check draft ↓':'Teach form ↓'
   link.className='jump';link.onclick=e=>{e.stopPropagation();focusStep(approved?'final':'lesson')}
   el.append(link)
 }
 document.querySelector('aside').scrollTop=0;window.scrollTo(0,0)
}
function setWatch(on){
 watching=on
 for(const k of ['finish','cancel'])$(k).hidden=!on
 for(const k of ['watch','propose'])$(k).hidden=on
 for(const k of ['scan','source','goal','example','another'])$(k).disabled=on
 for(const k of ['file','match','apply','kind','reset'])if($(k))$(k).disabled=on
 for(const input of $('editor').querySelectorAll('input'))input.disabled=on
 $('guide').textContent=on?'Fill the ERP using your document. Finish the lesson before clicking Review or Save.':'Choose Match fields to check suggested pairs, or Start watching and fill the form once yourself.'
}
function reset(){
 plan=null;approved=false;request=null;ctx=null;$('review').hidden=true
 $('plan').textContent='';$('preview').textContent='';$('approve').hidden=true
 $('allowed').checked=false;$('allowed').disabled=true;$('run').disabled=true
}
let deskPage=''
async function page(op,extra={}){
 const r={op,...form,...extra}
 if(lab)return inspectPage(r,$('practice').contentDocument)
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 if(!tab||!tab.url||!/^https:\/\//.test(tab.url)&&!/^http:\/\/127\.0\.0\.1:/.test(tab.url))throw Error('Use the extension icon on an HTTPS ERP tab to grant temporary access.')
 if(deskPage&&deskPage!==tab.url)throw Error('Return to the exact form used to receive this entry.')
 if(op==='scan')binding={id:tab.id,url:tab.url}
 if(!binding||tab.id!==binding.id||tab.url!==binding.url)throw Error('Tab changed. Return to the selected page or rescan.')
 const results=await chrome.scripting.executeScript({target:{tabId:tab.id,...(binding.documentId?{documentIds:[binding.documentId]}:{})},func:inspectPage,args:[r]})
 if(!results[0]?.result)throw Error('The form is unavailable, changed or blocked. Check it before continuing.')
 if(results[0].result.problem)throw Error(results[0].result.problem)
 binding.documentId=results[0].documentId
 return results[0].result
}
async function store(key,value){
 if(!lab){
   if(value)return chrome.storage.local.set({[key]:value})
   return (await chrome.storage.local.get(key))[key]
 }
 if(value)return localStorage.setItem(key,JSON.stringify(value))
 return JSON.parse(localStorage.getItem(key)||'null')
}
async function context(){
 if(!form)throw Error('Scan your form first.')
 const c=P.schema({goal:$('goal').value,keys:Array.from(P.parse($('source').value).keys()),fields:form.fields})
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([form.path,c])))
 storeKey='plan-'+Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('')
 ctx=c;return c
}
function render(){
 $('allowed').checked=false;$('run').disabled=true;$('approve').hidden=approved
 $('plan').innerHTML='<h3>'+(approved?'Approved locally':'Proposed plan')+'</h3><p>'+esc(plan.summary)+'</p>'+plan.bindings.map(b=>'<div class="item"><span>'+esc(b.source)+'</span><b>→ '+esc(b.target)+'</b></div>').join('')+plan.review.map(r=>'<p>Pause if '+esc(r.source)+' '+({gt:'>',lt:'<',beforeToday:'is before today'})[r.op]+' '+(r.op==='beforeToday'?'':r.limit)+'</p>').join('')
 updatePreview()
}
function updatePreview(){
 $('allowed').checked=false;$('run').disabled=true
 if(!approved)return
 try{
  const rows=P.parse($('source').value)
  if(JSON.stringify(Array.from(rows.keys()).sort())!==JSON.stringify(ctx.keys))throw Error('Source names changed. Rescan this form.')
  const values=P.prepare(plan,ctx,rows)
  const unused=ctx.keys.filter(k=>!plan.bindings.some(b=>b.source===k))
  $('preview').innerHTML=(unused.length?'<p class="warning">Not entered · '+esc(unused.join(', '))+'</p>':'')+values.map(v=>'<div class="item"><span>'+esc(v.label)+'</span><b>'+esc(v.value)+'</b></div>').join('')
  $('allowed').disabled=false
 }catch(e){$('preview').textContent=e.message;$('allowed').disabled=true}
}
async function scan(){
 reset();binding=null;form=null
 const s=await page('scan');form=s
 $('target').textContent=(lab?($('kind').value==='Inspection'?'Meridian':'Harbour'):new URL(s.path).hostname)+' · '+s.fields.length+' visible fields'
 if(!$('source').value.trim()||!$('goal').value.trim())return tell('Enter the task and named values, then scan again to check saved plans.')
 await context()
 const saved=await store(storeKey)
 if(saved){plan=P.validate(saved,ctx);approved=true;render();tell('Loaded your saved plan. No model request.')}
 else tell('Check the document, then match the fields in step 2.')
}
async function service(endpoint,body){
 if(!session)throw Error('Use settings to pair your company gateway first.')
 const r=await fetch(session.host+'/v1/'+endpoint,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(95000)})
 const v=await r.json()
 if(v.model){
   $('usage').textContent=v.model+' · '+v.calls+'/'+v.daily+' attempts today · '+v.tokens+' reported tokens'+(v.enabled?'':' · API key absent')
   $('cost').textContent=v.calls+' AI attempts today'
 }
 if(!r.ok)throw Error(v.error||'Gateway unavailable.')
 return v
}
let flow=null
async function fingerprint(data){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
function progress(note=''){
 $('flowName').disabled=!!flow
 $('flowRecord').hidden=$('flowPlay').hidden=!!flow
 $('flowSave').hidden=!flow?.record||flow.steps.length<2
 $('flowStop').hidden=!flow
 const next=flow?.steps[flow.index]
 $('flowStatus').textContent=!flow?note:flow.record?'Learning · '+flow.steps.map(s=>s.goal).join(' → ')+' · '+flow.index+' verified drafts':next?'Step '+(flow.index+1)+' of '+flow.steps.length+' · '+next.goal+' · Open the form and scan with fresh values.':'All drafts verified. Check saves in the ERP before ending.'
}
async function workflow(key){
 if(watching)throw Error('Finish observing this form first.')
 if(key==='flowStop'||key==='flowSave'){
   if(key==='flowSave'){
     if(!flow?.record||flow.index<2)throw Error('Verify at least two drafts first.')
     await store(flow.key,flow.steps)
   }
   flow=null;reset();progress(key==='flowSave'?'Sequence saved locally.':'Session ended.');return
 }
 if(flow)throw Error('End the current session first.')
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 const name=$('flowName').value.trim().toLowerCase()
 if(!name||!tab?.url?.startsWith('https://'))throw Error('Enter a routine name and open the extension on the authorized HTTPS page.')
 const origin=new URL(tab.url).origin
 const id='sequence-'+await fingerprint([origin,name])
 const saved=await store(id),record=key==='flowRecord'
 if(record&&saved)throw Error('That name already exists. Choose a new version name.')
 if(!record&&!saved)throw Error('No sequence found for this ERP and name.')
 flow={key:id,origin,tab:tab.id,record,steps:saved||[],index:0}
 reset();progress()
}
async function checkStep(){
 if(!flow)return
 if(!binding||binding.id!==flow.tab||new URL(binding.url).origin!==flow.origin)throw Error('Use the original ERP tab and site.')
 const step={goal:ctx.goal,signature:await fingerprint([binding.url,storeKey,plan])}
 if(!flow.record&&flow.steps[flow.index]?.signature!==step.signature)throw Error('Unexpected workflow step. Check the page, entry type, columns and approved matches.')
 return step
}
async function act(key){
 switch(key){
 case 'flowRecord':case 'flowPlay':case 'flowStop':case 'flowSave':return workflow(key)
 case 'receive':{
   if(watching||lab)throw Error('Finish the current lesson first.')
   const m=/^(\d{4,5})-([a-f0-9]{48})$/.exec($('deskCode').value.trim())
   if(!m||Number(m[1])>65535||Number(m[1])<1024)throw Error('Paste the code from Operator Desk.')
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
   if(!tab?.url?.startsWith('https://'))throw Error('Click the extension icon on the authorized HTTPS form.')
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tab.url))
   const target=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
   const response=await fetch('http://127.0.0.1:'+m[1]+'/draft',{method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+m[2],'X-Form':target}})
   if(!response.ok)throw Error('Check the code and exact form URL in Operator Desk.')
   const data=await response.json()
   if(data.target!==target||!['SKU','PO','Bill','Service','Inventory'].includes(data.kind))throw Error('Wrong draft or form.')
   P.parse(data.source)
   reset();binding=null;form=null;deskPage=tab.url
   $('deskCode').value='';$('docname').textContent='Desktop draft · '+data.kind
   $('notice').textContent='Verify all fields. The simulator cannot check for existing live entries.'
   $('raw').textContent=data.source;$('evidence').hidden=false
   $('goal').value='Enter '+data.kind;$('source').value=data.source
   drawFields();return scan()
 }
 case 'settings':$('setup').hidden=!$('setup').hidden;return
 case 'pair':{
   const url=new URL($('host').value.trim()),token=$('token').value.trim()
   if(url.origin!=='http://127.0.0.1:8767'&&(lab||url.protocol!=='https:'))throw Error('Use the local service or an HTTPS owner gateway in the extension.')
   if(!/^[a-zA-Z0-9_-]{32,128}$/.test(token)||token.startsWith('sk-'))throw Error('Use a company token only.')
   if(!lab&&url.protocol==='https:'&&!await chrome.permissions.request({origins:[url.origin+'/*']}))throw Error('Gateway access was declined.')
   session={host:url.origin,token};$('token').value=''
   try{const a=await service('status');$('mode').textContent=a.enabled?'Planner available':'Local execution';tell(a.enabled?'Planner paired. No paid calls yet.':'Gateway paired. Add the provider key on the server to use DeepSeek.')}catch(e){session=null;throw e}return
 }
 case 'unpair':session=null;$('usage').textContent='';$('mode').textContent='Local execution';tell('Disconnected. Saved plans still run locally.');return
 case 'example':case 'another':return sample(key==='another')
 case 'match':return matchFields()
 case 'apply':P.parse($('source').value);drawFields();$('advanced').open=false;return scan()
 case 'scan':return scan()
 case 'watch':
   await scan();reset();await context();await page('watch');setWatch(true);tell('Watching for five minutes. Fill the form, then click Finish lesson.');return
 case 'cancel':
   setWatch(false);try{await page('cancel')}finally{reset()}tell('Observation stopped.');return
 case 'finish':{
   setWatch(false);const seen=await page('finish')
   plan=P.learn(ctx,P.parse($('source').value),seen);approved=false;render();tell('Review the local matches before approving.');focusStep('plan');return
 }
 case 'propose':
   reset();request=await context()
   $('payload').textContent=JSON.stringify(request,null,2);$('review').hidden=false
   if(!session)tell('Pair the planner in settings first. No data sent.');return
 case 'dismiss':$('review').hidden=true;request=null;return
 case 'pay':{
   if(!request||!session)throw Error('Pair your gateway and review the request first.')
   const fixed=request,at=storeKey
   request=null;$('review').hidden=true;tell('Waiting for one workflow proposal…')
   const v=await service('plan',fixed)
   if(at!==storeKey||!ctx||JSON.stringify(fixed)!==JSON.stringify(ctx))throw Error('Task changed. Discarded result.')
   plan=P.validate(v.plan,fixed);approved=false;render();tell(v.cached?'Reused a cached proposal. No new model call.':'One design received. Review it before saving.');return
 }
 case 'approve':
   if($('plan').querySelector('select'))plan=readMatches()
   if(!plan||!ctx)throw Error('No plan to approve.')
   P.validate(plan,ctx)
   if(ctx.fields.some(f=>f.required&&!plan.bindings.some(b=>b.target===f.label)))throw Error('Match every required field before confirming.')
   if(!plan.review.length)P.prepare(plan,ctx,P.parse($('source').value))
   await store(storeKey,plan);approved=true;render();tell('Saved locally. Clear any training values before filling.');focusStep('final');return
 case 'run':{
   if(!approved||!$('allowed').checked||$('allowed').disabled)throw Error('Approve and check the values first.')
   const values=P.prepare(plan,ctx,P.parse($('source').value))
   const step=await checkStep()
   $('allowed').checked=false;$('run').disabled=true
   const result=await page('fill',{values,practiceReview:lab&&$('practiceReview').checked})
   if(step){
     if(flow.record)flow.steps.push(step)
     flow.index++;reset();progress()
     $('source').value='';$('editor').replaceChildren();$('raw').textContent='';$('docname').textContent=''
     $('goal').value=flow.steps[flow.index]?.goal||''
   }
   tell(result.count+' values verified. 0 AI calls during replay. '+(result.reviewed?'Practice review opened locally. Nothing saved.':'Check the draft before submitting.'));return
 }
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b||b.id==='reset'||locked)return
 locked=true;b.setAttribute('aria-busy','true')
 const panel=document.querySelector('aside')
 panel.inert=true
 try{await act(b.id)}catch(err){tell(err.message,true)}finally{locked=false;panel.inert=false;b.removeAttribute('aria-busy')}
})
$('source').oninput=()=>{request=null;$('review').hidden=true;$('editor').replaceChildren();updatePreview()}
$('goal').oninput=reset
$('allowed').onchange=()=>{$('run').disabled=!approved||!$('allowed').checked||$('allowed').disabled}
if(!lab)chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
