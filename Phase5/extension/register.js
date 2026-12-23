'use strict'
// Practice ERP. Only its own submit handler creates a register record.
;(()=>{
 const $=id=>document.getElementById(id)
 const labels=['Order date','PO number','Status','Quantity ordered','Vendor ID','Vendor','Quantity billed','Quantity received','Unit','Order amount']
 const fmt=x=>x.toLocaleString('en-IN')
 const controls=labels.map((t,i)=>{
   const label=document.createElement('label'),el=document.createElement('input')
   label.textContent=t
   if([2,5].includes(i))label.className='wide'
   el.name='field'+i;el.required=[0,1,3,5].includes(i);el.readOnly=true
   el.maxLength=180;el.spellcheck=false
   label.append(el);$('fields').append(label);return el
 })
 const show=(values,locked=true)=>controls.forEach((e,i)=>{e.value=values[i]??'';e.readOnly=locked;e.title=e.value})
 const report=(msg,bad=false)=>{$('message').textContent=msg;$('message').className=bad?'bad':''}
 const counter=(arr,k)=>new Set(arr.map(x=>x.values[k]).filter(Boolean)).size
 let library=Array.isArray(window.startData.batches)?window.startData.batches:[],batch,active,view=[],page=0,only=false,staging=null
 const pageSize=10
 const prefix='operator.po.records.v1.'
 function refresh(){
   const known=new Set(library.map(x=>prefix+x.id))
   for(let i=0;i<localStorage.length;i++){
     const name=localStorage.key(i)
     if(!name.startsWith(prefix)||known.has(name))continue
     const b=JSON.parse(fflate.strFromU8(fflate.gunzipSync(Uint8Array.from(atob(localStorage.getItem(name)),c=>c.charCodeAt(0)))))
     if(!library.some(x=>x.id===b.id))library.push(b)
   }
 }
 try{refresh()}catch{report('Browser storage unavailable. Entry paused until saved records can be checked.',true)}
 function selectRecord(r){
   if(!r)return
   active=r
   show(r.values)
   $('where').textContent=batch.pdf?'PDF draft':'Row '+r.row
   $('title').textContent='PO '+r.values[1]
   $('note').textContent=r.note||'All mapped fields match the source.'
   $('note').className=r.note?'flag':''
   $('receipt').textContent='✓ '+r.values.filter(Boolean).length+' fields read back'
   for(const tr of $('list').children)tr.classList.toggle('active',tr.dataset.i===String(r.row))
 }
 function draw(){
   const start=page*pageSize,rows=view.slice(start,start+pageSize)
   $('list').replaceChildren()
   for(const r of rows){
     const tr=document.createElement('tr');tr.dataset.i=r.row;tr.tabIndex=0
     for(const i of [1,0,5,2,3]){
       const td=document.createElement('td')
       td.textContent=r.values[i]||'—';td.title=td.textContent
       if(i===1&&r.note){const warn=document.createElement('span');warn.textContent='  ◆';warn.title=r.note;warn.style.color='#b07023';td.append(warn)}
       tr.append(td)
     }
     tr.onclick=()=>selectRecord(r);tr.onkeydown=e=>{if(e.key==='Enter')tr.click()};$('list').append(tr)
   }
   if(!rows.length){
     const td=document.createElement('td');td.colSpan=5;td.className='empty';td.textContent=batch?'No results. Try a different search.':'Import a PO register to train the operator.'
     $('list').append(document.createElement('tr'));$('list').firstChild.append(td)
     show([]);$('where').textContent='';$('note').textContent='';$('title').textContent='Entry preview';$('receipt').textContent=''
   }else selectRecord(rows[0])
   $('page').textContent=(rows.length?fmt(start+1)+'–'+fmt(start+rows.length):'0')+' of '+fmt(view.length)
   $('prev').disabled=!page;$('next').disabled=start+pageSize>=view.length
 }
 function search(){
   const term=$('q').value.trim().toLowerCase()
   view=(batch?.records||[]).filter(r=>(!only||r.note)&&(!$('filter').value||r.values[2]===$('filter').value)&&(!term||[1,4,5].some(i=>r.values[i].toLowerCase().includes(term))))
   $('only').textContent=only?'Show all':'Review only';$('only').setAttribute('aria-pressed',only)
   page=0;draw()
 }
 function load(b){
   batch=b
   $('pick').replaceChildren(...library.map((x,i)=>new Option(x.name,i,false,x===b)))
   $('pick').hidden=library.length<2;$('q').value='';only=false
   $('filter').replaceChildren(new Option('All statuses',''))
   const data=b?.records||[]
   for(const val of [...new Set(data.map(r=>r.values[2]).filter(Boolean))].sort())$('filter').add(new Option(val,val))
   $('count').textContent=fmt(data.length);$('unique').textContent=fmt(counter(data,1));$('vendors').textContent=fmt(counter(data,4));$('issues').textContent=fmt(data.filter(r=>r.note).length)
   if(b)$('source').textContent=b.name+'  ·  '+(b.pdf?'PDF practice draft':'Browser register')
   $('learned').replaceChildren()
   labels.forEach((label,i)=>{
     if(!b?.pairs[i])return
     const span=document.createElement('div');span.textContent=b.pairs[i]+' → '+label;$('learned').append(span)
   })
   search()
 }
 $('filter').onchange=search;$('q').oninput=search;$('only').onclick=()=>{only=!only;search()}
 $('prev').onclick=()=>{page--;draw()};$('next').onclick=()=>{page++;draw()}
 $('pick').onchange=()=>{load(library[Number($('pick').value)]);report('')}
 const form=$('erp')
 form.onsubmit=e=>{
   e.preventDefault()
   if(!staging)return
   const values=controls.map(el=>el.value)
   if(!values[0]||!values[1]||!values[3]||!values[5])return
   staging.records.push({values,row:Number(form.dataset.row),note:form.dataset.note||''})
   $('receipt').replaceChildren(...values.map(v=>{const span=document.createElement('span');span.textContent=v;return span}))
 }
 // The driver can only enter a row through form controls. The sandbox commits the batch after its checks.
 window.practiceRegister={
   has(id){return library.some(x=>x.id===id)},
   check(rows){refresh();return OrderChecks.validate(library,rows)},
   already(id){
     const old=library.find(x=>x.id===id)
     if(!old)return false
     load(old);report('This exact file is already in the register. Reopened the saved batch without creating duplicates.');return true
   },
   begin(meta){
     staging={...meta,records:[]};show([],false)
     $('receipt').textContent='';$('title').textContent='Entering orders';$('note').textContent='Practice form · checking each field';$('where').textContent=''
     for(const id of ['open','pick','q','filter','only','prev','next','list'])$(id).inert=true
   },
   finish(ok){
   const b=staging;staging=null
     for(const id of ['open','pick','q','filter','only','prev','next','list'])$(id).inert=false
     if(!ok||b.records.length!==b.expected){load(batch);return}
     if(library.some(x=>x.id===b.id)){load(batch);throw Error('Duplicate batch. Nothing added.')}
     try{
       let s=''
       for(const byte of fflate.gzipSync(fflate.strToU8(JSON.stringify(b))))s+=String.fromCharCode(byte)
       localStorage.setItem(prefix+b.id,btoa(s))
     }catch{load(batch);throw Error('Could not save this batch. Check browser storage.')}
     library.unshift(b);load(b)
     report(fmt(b.records.length)+(b.records.length===1?' entry':' entries')+' verified in the practice ERP. Saved in this browser.')
   },
   exportBatch(){return batch},
   report
 }
 load(library[0])
})()
