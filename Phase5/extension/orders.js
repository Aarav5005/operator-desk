'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const erp=window.practiceRegister
 const controls=[...$('erp').querySelectorAll('input')]
 const targets=controls.map(c=>c.labels[0].textContent)
 const aliases=[
 ['date','order date','po date','purchase order date','document date'],
 ['document number','document no','po no','order id','purchase order number','po number','po','order number','purchase order no'],
 ['status','order status','po status','document status'],
 ['quantity ordered','quantity','qty','ordered qty','order qty','ordered quantity','qty ordered'],
 ['vendor entity id','supplier number','vendor id','vendor number','vendor code','supplier id','supplier code','vendor no'],
 ['vendor name','vendor','supplier','supplier name','seller'],
 ['quantity billed','billed quantity','qty invoiced','billed qty','invoiced quantity','qty billed'],
 ['quantity received','received quantity','qty received','received qty'],
 ['uom','unit','unit of measure'],['order amount','amount','grand total','total','order total']]
 const norm=s=>s.toLowerCase().replace(/\bp\.\s*o\./g,'po').replace(/[#]/g,' no ').replace(/[\W_]+/g,' ').trim()
 const clean=v=>String(v??'').trim()
 const fail=m=>{throw Error(m)}
 function date(s){
   if(/^\d{4}-\d\d-\d\d$/.test(s)&&isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s)return s
   const m=/^(\d{1,2})[-/. ]([a-z]{3,9}|\d{1,2})[-/. ](\d{2}|\d{4})$/i.exec(s)
   if(!m)return ''
   const mm=Number(m[2])||'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].slice(0,3).toLowerCase())+1
   const yr=m[3].length===4?m[3]:'20'+m[3]
   const value=yr+'-'+String(mm).padStart(2,'0')+'-'+m[1].padStart(2,'0')
   return isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:''
 }
 function number(s){
   if(!s)return ''
   if(!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(s))return null
   return s.replaceAll(',','')
 }
 function pdfDraft(rows){
   const out=Array(10).fill(''),flags=['Compare the draft to the original. Missing fields stay blank.']
   const labeled=new Map(),ambiguous=new Set()
   const references=new Set(),items=[]
   for(let i=0;i<rows.length;i++){
     const r=rows[i].map(clean),next=rows[i+1]||[]
     for(const [j,v] of r.entries()){
       const k=norm(v),a=r[j+1]
       const id=/^(?:purchase order|po (?:no\.?|number))\s*[:#]?\s+([A-Z0-9/_-]*\d[A-Z0-9/_-]*)$/i.exec(v)
       if(id)references.add(id[1])
       if(k==='purchase order'&&!a){
         for(const line of rows.slice(i+1,i+4)){
           const ref=line.find(t=>/^[A-Z]{1,5}[-/]?\d{3,}(?:\s*-\s*\d+)?$/i.test(t.trim()))
           if(ref){references.add(ref.trim());break}
         }
       }
       if(['po number','po no','order number'].includes(k)&&a)references.add(a)
       if(['vendor','supplier','vendor name','supplier name'].includes(k)&&a&&a.length<100&&!/^ship to/i.test(a))out[5]=a
       if(['order date','po date','purchase order date'].includes(k)){
         const d=date(a||'')?a:next[j]||''
         if(date(d)){out[0]=date(d);if(/\/\d\d$/.test(d))flags.push('Confirm the short date '+d+'.')}
       }
       if(['vendor no','supplier number','vendor id','supplier id'].includes(k)&&/^[a-z0-9-]+$/i.test(next[j]||''))out[4]=next[j]
       if(k==='ordered'&&a&&/^[\d,.]+\s+[A-Z]{3}$/.test(a))out[9]=a
       if(k==='quantity'&&r.some(t=>norm(t)==='uom')){
         const unit=r.findIndex(t=>norm(t)==='uom')
         for(const line of rows.slice(i+1,i+32)){
           if(!/^\d+$/.test(line[0])||line.length<unit+1)continue
           const shift=norm(r[0])==='line item'?1:0
           if(number(line[j+shift]))items.push([number(line[j+shift]),line[unit+shift]])
         }
       }
       if(/^(\*+)?blanket$/i.test(v)&&number(a)){
         out[3]=number(a);out[8]=r[j+2]||'';flags.push('Blanket order. Check the delivery schedule separately.')
       }
       if(k==='total outstanding'&&a)flags.push('Outstanding quantity '+a+'.')
       if(k==='total'&&a&&!out[9]&&number(a))out[9]=a
       const kv=/^([^:=]+)[:=]\s*(.+)$/.exec(v)
       if(kv){
         const name=norm(kv[1])
         if(name.length<=48&&/^[a-z ]+$/.test(name)){
           if(labeled.has(name))ambiguous.add(name)
           labeled.set(name,kv[2].trim())
         }
         const idx=aliases.findIndex(arr=>arr.includes(norm(kv[1])))
         if(idx===1)references.add(kv[2])
         else if(idx>=0&&!out[idx])out[idx]=kv[2]
       }
     }
   }
   if(references.size>1)fail('More than one order reference in this PDF. Split the orders first.')
   out[1]=[...references][0]||''
   if(items.length===1&&!out[3]){out[3]=items[0][0];out[8]=items[0][1]||''}
   if(items.length>1)fail('Multiple line items detected. Use the item-entry form to keep these lines separate.')
   for(const k of ambiguous)labeled.delete(k)
   const key='operator.po.pdf.v1.'+JSON.stringify([...labeled.keys()].sort())
   let saved
   if(labeled.size>=3)try{saved=JSON.parse(localStorage.getItem(key))}catch{}
   if(saved){
     let used=0
     saved.forEach((name,i)=>{
       if(!name||!labeled.has(name))return
       const value=labeled.get(name)
       if(!out[i]||out[i]===value){out[i]=value;used++}
       else flags.push('Check conflicting match for '+targets[i]+'.')
     })
     if(used)flags.push('Reused '+used+' learned PDF labels. Confirm each match.')
   }
   if(ambiguous.size)flags.push('Several values for '+[...ambiguous].join(', ')+'.')
   return {out,flags,labeled,key}
 }
 let pending
 async function read(file,mode='manual'){
   const watched=mode!=='manual',textFile=/\.txt$/i.test(file.name)
   const pdf=/\.(?:pdf|png|jpe?g|webp|txt)$/i.test(file.name)
   if(!file.size||file.size>12000000)fail('Choose one file up to 12 MB.')
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('')
   if(watched&&erp.has(hash))return {state:'Duplicate',note:'File already recorded.'}
   if(!watched&&erp.already(hash))return
   let header,rows,flags=[],template
   if(pdf){
     if(textFile&&file.size>300000)fail('Text file too large.')
     const lines=textFile?new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).split(/\r?\n/).filter(x=>x.trim()).map(x=>[x.trim()]):await Documents.read(file,erp.report,true)
     const draft=pdfDraft(lines)
     template=draft
     header=targets.slice();rows=[{row:1,data:draft.out}];flags=draft.flags
   }else{
     const table=await Documents.table(file)
     const start=table.findIndex(row=>row.filter(x=>aliases.some(a=>a.includes(norm(clean(x))))).length>=3)
     if(start<0)fail('No clear PO header. Choose a register with named columns.')
     header=table[start].map(clean)
     if(header.length>80||new Set(header.map(norm).filter(Boolean)).size!==header.filter(Boolean).length)fail('Use unique column headings.')
     rows=table.slice(start+1).map((r,i)=>({row:r.rowNumber||start+i+2,data:r.map(clean)})).filter(r=>r.data.some(Boolean))
     if(!rows.length||rows.length>15000)fail('Choose a register with 1–15,000 records.')
   }
   const lessonKey='operator.po.map.v1.'+JSON.stringify(header.map(norm).sort())
   let lesson
   if(!pdf)try{lesson=JSON.parse(localStorage.getItem(lessonKey))||window.startData.lessons?.[lessonKey]}catch{}
   pending={id:hash,name:file.name,header,rows,pdf,flags,lessonKey,template,lesson,watched}
   $('filename').textContent=file.name
   $('size').textContent=rows.length.toLocaleString('en-IN')+' rows · browser only'
   $('dialogtitle').textContent=pdf?'Review document draft':lesson?'Check saved matches':'Check field matches'
   $('instruct').textContent=pdf?flags.join(' ')+(template.labeled.size>=3?' Copy a missing value exactly from the labelled text below to teach it.':''):'Check the first row. Dates use day/month/year. The register uses one row per entry. Leave unavailable fields blank.'
   $('pdftext').hidden=!pdf||!template.labeled.size
   $('pdfrows').textContent=pdf?[...template.labeled].map(([key,v])=>key+' = '+v).join('\n'):''
   $('match').replaceChildren();$('warning').textContent=''
   targets.forEach((t,i)=>{
     const label=document.createElement('label');label.textContent=t+(controls[i].required?' *':'')
     const field=document.createElement(pdf?'input':'select')
     field.id='column'+i
     const preview=document.createElement('small')
     if(pdf){field.value=rows[0].data[i];field.maxLength=180}
     else{
       field.add(new Option('Leave blank',''))
       header.forEach((h,j)=>{if(h)field.add(new Option(h,String(j)))})
       const choices=header.map((h,j)=>h&&(lesson?lesson[i]===norm(h):aliases[i].includes(norm(h)))?String(j):null).filter(x=>x!==null)
       if(choices.length===1)field.value=choices[0]
       field.onchange=()=>{preview.textContent=field.value===''?'—':rows[0].data[+field.value]||'Blank'}
       field.onchange()
     }
     label.append(field,preview);$('match').append(label)
   })
   $('run').textContent=pdf?'Enter practice draft':'Confirm & enter '+rows.length.toLocaleString('en-IN')
   let checks=[],prepared
   try{
     prepared=prepare()
     checks=erp.check(prepared.entries)
   }catch(e){
     if(watched)return {state:/duplicate order/i.test(e.message)?'Duplicate':'Review',note:e.message}
     $('warning').textContent=e.message
   }
   if(watched){
     if(pdf||!lesson||mode!=='auto')return {state:'Review',note:pdf?'Compare the extracted details with the original.':!lesson?'Approve these column matches once.':'Automatic entry is off.'}
     if(checks.length)return {state:'Review',note:checks[0]}
     if(header.some(h=>!prepared.pairs.includes(h))||rows.some(r=>r.data.length>header.length||!/^\d{4}-\d\d-\d\d$/.test(r.data[header.indexOf(prepared.pairs[0])]||'')))return {state:'Review',note:'Unmatched columns or an uncertain date format.'}
     if(!window.intake?.autoAllowed())return {state:'Review',note:'Automatic entry paused.'}
     await run(true)
     if(!erp.has(hash))throw Error('No saved record. Review the file.')
     return {state:'Entered',note:rows.length+(rows.length===1?' row':' rows')+' checked and saved.'}
   }
   if(checks.length)$('warning').textContent=checks.slice(0,3).join('\n')+(checks.length>3?'\n'+(checks.length-3)+' additional checks. Inspect the source before confirming.':'')
   erp.report('');$('teach').showModal()
 }
 function prepare(){
   const {header,rows,pdf,flags}=pending
   const fields=targets.map((_,i)=>$('column'+i).value.trim())
   if(!pdf&&new Set(fields.filter(Boolean)).size!==fields.filter(Boolean).length)fail('Match each source column only once.')
   const pairs=fields.map((x,i)=>x?(pdf?targets[i]:header[+x]):'')
   const mandatory=controls.map(c=>c.required)
   const ids=new Map()
   const entries=rows.map(r=>{
     const v=fields.map(x=>!x?'':pdf?x:r.data[+x]||'')
     v.forEach((value,i)=>{if((!value&&mandatory[i])||value.length>180||/[\r\n]/.test(value))fail('Check '+targets[i]+' at row '+r.row+'. No entries were committed.')})
     const notes=flags.slice()
     if(!/^\d{4}-\d\d-\d\d$/.test(v[0])&&/\d{1,2}\/\d{1,2}\/\d\d$/.test(v[0]))notes.push('Check short date '+v[0]+'.')
     v[0]=date(v[0]);if(!v[0])fail('Check date on row '+r.row+'.')
     for(const i of [3,6,7]){v[i]=number(v[i]);if(v[i]===null)fail('Check '+targets[i]+' on row '+r.row+'.')}
     if(v[2]==='- None -')notes.push('Source status unspecified.')
     if(+v[6]>+v[3]||+v[7]>+v[3])notes.push('Billed or received exceeds ordered. Confirm against the original and any tolerance policy.')
     const key=OrderChecks.po(v[1])
     ids.set(key,(ids.get(key)||0)+1)
     return {row:r.row,values:v,notes,key}
   })
   for(const r of entries)if(ids.get(r.key)>1)r.notes.push('Repeated PO number. Check the vendor and source row. Both entries are retained.')
   return {entries,pairs}
 }
 const pause=()=>new Promise(r=>setTimeout(r,0))
 let submitting=false
 async function run(automatic=false){
   if(submitting)fail('Please wait for the current batch.')
   submitting=true
   try{
     if(!navigator.locks){if(automatic)fail('Automatic entry requires a browser with Web Locks.');return await lockedRun(false)}
     return await navigator.locks.request('operator.po.commit',()=>lockedRun(automatic))
   }finally{submitting=false}
 }
 async function lockedRun(automatic){
   let prepared
   try{prepared=prepare();const issues=erp.check(prepared.entries);if(automatic&&issues.length)fail(issues[0])}catch(e){if(automatic)throw e;$('warning').textContent=e.message;return}
   const {entries,pairs}=prepared,{id,name,pdf,lessonKey,template}=pending
   if(!automatic)$('teach').close()
   $('inbox').inert=true
   const progress=$('progress'),form=$('erp'),receipt=$('receipt')
   progress.hidden=false;progress.max=entries.length;progress.value=0
   erp.begin({id,name,pdf,pairs,lessonKey,expected:entries.length})
   try{
     for(const [i,row] of entries.entries()){
       if(i%60===0){progress.value=i;erp.report('Entering and checking '+(i+1)+' of '+entries.length+'…');await pause()}
       if(automatic&&!window.intake?.autoAllowed())fail('Automatic entry paused.')
       form.reset();form.dataset.row=String(row.row);form.dataset.note=row.notes.join(' ')
       for(const [j,field] of controls.entries()){
         if(field.labels[0].textContent!==targets[j]||field.value||field.readOnly||!field.isConnected)fail('The form changed. Batch stopped.')
         field.value=row.values[j]
         for(const event of ['input','change'])field.dispatchEvent(new Event(event,{bubbles:true}))
         if(field.value!==row.values[j])fail('Read-back failed at source row '+row.row)
       }
       receipt.replaceChildren()
       form.requestSubmit()
       if(receipt.children.length!==controls.length||row.values.some((v,j)=>receipt.children[j].textContent!==v))fail('Receipt mismatch at source row '+row.row)
     }
     erp.finish(true)
     window.intake?.recorded(id)
     if(!pdf)try{localStorage.setItem(lessonKey,JSON.stringify(pairs.map(norm)))}catch{}
     if(pdf&&template.labeled.size>=3){
       const matched=targets.map((_,i)=>{
         const value=$('column'+i).value.trim()
         const names=[...template.labeled].filter(([k,v])=>value&&v===value)
         return names.length===1?names[0][0]:''
       })
       if(matched.some(Boolean))try{localStorage.setItem(template.key,JSON.stringify(matched))}catch{}
     }
   }catch(e){erp.finish(false);erp.report(e.message,true);if(automatic)throw e}
   finally{progress.hidden=true;$('inbox').inert=false}
 }
 $('open').onclick=()=>$('workbook').click()
 $('workbook').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   $('open').disabled=true
   try{erp.report('Reading locally…');await read(file)}catch(err){erp.report(err.message||'Unable to read this file.',true)}
   finally{e.target.value='';$('open').disabled=false}
 }
 $('cancel').onclick=()=>$('teach').close()
 $('run').onclick=()=>run(false)
 window.loadPurchaseFile=read
})()
