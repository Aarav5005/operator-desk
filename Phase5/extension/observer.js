'use strict'
// Self-contained so Chrome can execute it in the selected tab's isolated world.
async function inspectPage(request,explicitDocument){
 try {
 const d=explicitDocument||document,win=d.defaultView
 if(!explicitDocument&&(!['https:','http:'].includes(location.protocol)||location.protocol==='http:'&&location.hostname!=='127.0.0.1'))throw Error('Use an HTTPS test ERP.')
 const visible=e=>{const r=e.getBoundingClientRect(),s=win.getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&s.opacity!=='0'&&!e.closest('[hidden],[inert],[aria-hidden=true]')}
 if([...d.querySelectorAll('input[type=password],input[autocomplete=one-time-code]')].some(visible))throw Error('Login or verification page. No observation is allowed.')
 const forms=[...d.querySelectorAll('form,[role=form]')].filter(f=>visible(f)&&!f.parentElement?.closest('form,[role=form]')&&f.querySelector('input,textarea,select'))
 if(!forms.length){
   const regions=[...d.querySelectorAll('main,[role=main]')].filter(visible)
   const editors=[...d.querySelectorAll('input,textarea,select')].filter(e=>visible(e)&&!e.disabled&&!e.readOnly)
   if(regions.length===1&&editors.length&&editors.every(e=>regions[0].contains(e))&&!regions[0].querySelector('form,[role=form]'))forms.push(regions[0])
 }
 if(forms.length!==1)throw Error('Open one visible entry form. Multiple forms or an embedded frame require a separate adapter.')
 const form=forms[0]
 const clean=t=>(t||'').replace(/\s+/g,' ').replace(/\s*\*$/,'').trim()
 const label=e=>{
   let t=e.getAttribute('aria-label')
   if(!t&&e.labels?.length===1){const copy=e.labels[0].cloneNode(true);copy.querySelectorAll('input,select,textarea,button').forEach(n=>n.remove());t=copy.textContent}
   if(!t&&e.hasAttribute('aria-labelledby'))t=e.getAttribute('aria-labelledby').split(/\s+/).map(id=>d.getElementById(id)?.textContent).join(' ')
   const cell=e.closest('td'),table=cell?.closest('table')
   if(table&&cell.closest('tbody')&&table.tHead?.rows.length===1){
     const headings=[...table.tHead.rows[0].cells]
     const row=cell.parentElement
     if(headings.length===row.cells.length&&[...headings,...row.cells].every(c=>c.colSpan===1&&c.rowSpan===1)){
       const name=clean(t||headings[cell.cellIndex].textContent)
       const index=[...table.rows].filter(r=>r.closest('tbody')&&visible(r)&&r.querySelector('input,textarea,select')).indexOf(row)
       if(name&&index>=0)return 'Item '+(index+1)+' / '+name
     }
   }
   const group=e.closest('fieldset')
   return clean(t)?clean([group?.getAttribute('aria-label')||group?.querySelector('legend')?.textContent,clean(t)].filter(Boolean).join(' / ')):''
 }
 const ctx=()=>d.location.origin+d.location.pathname+(explicitDocument?d.location.hash:'')
 function scan(){
   if(!form.isConnected||!visible(form))throw Error('The page changed. Rescan the form.')
   const found=[]
   for(const el of form.querySelectorAll('input,textarea,select')){
     if(el.disabled||el.readOnly||!visible(el)||el.matches(':disabled'))continue
     const type=el.tagName==='INPUT'?el.type:el.tagName.toLowerCase()
     if(!['text','textarea','select','date','email','number','tel'].includes(type)||el.multiple)continue
     const key=label(el)
     if(!key||key.length>90||/password|passwd|one.time|authenticat|verification code|otp\b|passcode|card number|credit card|cvv|bank account|aadhar|aadhaar|signature|secret|payment method|security code|access token|api key/i.test(key+' '+el.name+' '+el.autocomplete))continue
     if(found.some(e=>e.label===key))throw Error('Duplicate label “'+key+'”. Nothing filled.')
     found.push({el,label:key,type,required:el.required||el.getAttribute('aria-required')==='true'})
   }
   if(!found.length||found.length>(explicitDocument?128:32))throw Error('Unexpected number of visible labelled fields.')
   return found
 }
 if(request.op==='scan'){
   let last='',stable=0
   for(let i=0;i<20;i++){
     await new Promise(resolve=>setTimeout(resolve,100))
     const view=JSON.stringify([...form.querySelectorAll('input,textarea,select')].filter(visible).map(e=>[label(e),e.type,e.disabled,e.readOnly]))
     stable=view===last?stable+1:0;last=view
     if(stable>=4)break
   }
   if(stable<4)throw Error('Form is still changing. Wait and scan again.')
 }
 const fields=scan(),shape=fs=>fs.map(({label,type,required})=>({label,type,required})).sort((a,b)=>a.label.localeCompare(b.label))
 const publicView={fields:shape(fields),path:ctx()}
 if(request.op==='scan')return publicView
 // IPC may reorder object properties. Compare canonical shapes on both sides.
 const expected=JSON.stringify(shape(request.fields))
 if(request.path!==ctx()||expected!==JSON.stringify(publicView.fields))throw Error('Form changed. Scan it again before continuing.')
 const read=f=>f.type==='select'?(f.el.value?f.el.selectedOptions[0]?.text.trim():''):f.el.value.trim()
 const slot='__operatorDeskWatchV1'
 if(request.op==='watch'){
   win[slot]?.stop()
   const seen=new Set()
   const watch=e=>{if(!e.isTrusted)return;const item=fields.find(f=>f.el===e.target);if(item)seen.add(item.label)}
   let timeout
   const stop=()=>{form.removeEventListener('change',watch,true);clearTimeout(timeout);delete win[slot]}
   form.addEventListener('change',watch,true)
   const initial=new Map(fields.map(f=>[f.label,read(f)]))
   win[slot]={stop,seen,form,initial};timeout=setTimeout(stop,300000)
   return true
 }
 if(request.op==='cancel'){win[slot]?.stop();return true}
 if(request.op==='finish'){
   const lesson=win[slot]
   if(!lesson||lesson.form!==form)throw Error('This lesson expired or the form changed. Start again.')
   lesson.stop()
   for(const f of fields)if(lesson.initial.get(f.label)!==read(f))lesson.seen.add(f.label)
   if(!lesson.seen.size)throw Error('No completed edits were observed. Type or paste, then leave the field.')
   return fields.filter(f=>lesson.seen.has(f.label)).map(f=>({label:f.label,value:read(f)}))
 }
 if(request.op!=='fill')throw Error('Unsupported operation.')
 const queue=request.values.map(x=>{
   const f=fields.find(e=>e.label===x.label)
   if(!f||read(f)!=='')throw Error('Missing or occupied field: '+x.label+'. Nothing overwritten.')
   const el=f.el
   let raw=x.value
   if(f.type==='select'){
     const options=[...el.options].filter(o=>!o.disabled&&o.text.trim()===raw)
     if(options.length!==1)throw Error('No unique option for '+x.label)
     raw=options[0].value
   }
   const probe=el.cloneNode(true);probe.value=raw
   if(probe.value!==raw||!probe.validity.valid||el.maxLength>=0&&raw.length>el.maxLength)throw Error('Value not valid for '+x.label)
   return {f,raw,value:x.value}
 })
 for(const {f,raw} of queue){
   if(ctx()!==request.path||!f.el.isConnected||!visible(f.el)||read(f)!==''||label(f.el)!==f.label||JSON.stringify(shape(scan()))!==expected)throw Error('A control changed. Inspect any partial draft before continuing.')
   const proto=f.type==='select'?win.HTMLSelectElement.prototype:f.type==='textarea'?win.HTMLTextAreaElement.prototype:win.HTMLInputElement.prototype
   Object.getOwnPropertyDescriptor(proto,'value').set.call(f.el,raw)
   for(const name of ['input','change'])f.el.dispatchEvent(new win.Event(name,{bubbles:true}))
   await new Promise(r=>setTimeout(r,75))
 }
 await new Promise(r=>setTimeout(r,220))
 if(ctx()!==request.path||queue.some(({f,value})=>!f.el.isConnected||label(f.el)!==f.label||!visible(f.el)||read(f)!==value))throw Error('Read-back failed. Review the draft manually.')
 if(explicitDocument&&request.practiceReview&&d.location.origin==='http://127.0.0.1:8767'&&['/practice.html','/trade.html'].includes(d.location.pathname)){
   const buttons=form.querySelectorAll('button[type=submit]')
   if(buttons.length!==1||buttons[0].textContent!=='Review entry'||!visible(buttons[0])||!form.checkValidity())throw Error('Review button unavailable. Check the practice draft.')
   buttons[0].click()
   if(!d.querySelector('#back')||(!d.querySelector('#save')&&!d.querySelector('#summary:not([hidden])')))throw Error('Check the practice screen manually.')
   return {count:queue.length,reviewed:true}
 }
 return {count:queue.length}
 }catch(e){
   if(explicitDocument)throw e
   return {problem:e.message}
 }
}
