(() => {
 const find = document.getElementById('findDoc')
 const jobs = document.getElementById('jobs')
 function filter(){
   const term=find.value.trim().toLowerCase()
   let shown=0
   for(const job of jobs.children){
     job.hidden=!job.textContent.toLowerCase().includes(term)
     if(!job.hidden)shown++
   }
   document.getElementById('filterBox').hidden=!jobs.childElementCount
   document.getElementById('matches').textContent=term?shown+' of '+jobs.childElementCount+' documents':''
 }
 find.addEventListener('input',filter)
 new MutationObserver(filter).observe(jobs,{childList:true})
 filter()
})()

;(() => {
 const $=id=>document.getElementById(id)
 const status=$('billStatus'),results=$('billResults')
 const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100)
 function add(parent,tag,value){
  const item=document.createElement(tag)
  item.textContent=value
  parent.append(item)
  return item
 }
 function show(d){
  const card=add(results,'article','')
  add(card,'strong',d.supplier)
  add(card,'small',d.invoice+' · '+d.rows+' product rows')
  if(d.rows){
   add(card,'p','Draft '+money(d.amount)+'  ·  PDF '+(d.total===null?'unverified':money(d.total)))
   if(d.total!==null&&d.total!==d.amount){
    const delta=d.total-d.amount
    add(card,'b','Draft is '+money(Math.abs(delta))+(delta>0?' below':' above')+' the PDF total')
   }
   if(d.freight)add(card,'p','Separate freight '+money(d.freight))
  }else add(card,'b','Held for review. No verified product rows.')
  if(d.warnings.length){
   const details=add(card,'details','')
   add(details,'summary','Review notes ('+d.warnings.length+')')
   const list=add(details,'ul','')
   d.warnings.forEach(note=>add(list,'li',note))
  }
  if(!d.rows)return
  const preview=add(card,'button','Open practice bill')
  preview.onclick=async()=>{
   preview.disabled=true
   preview.textContent='Opening in a separate window…'
   try{await window.operator('draftPreview',{id:d.id})}
   catch{add(card,'p','Could not open the practice window. Recheck the PDF and local installation.').role='alert'}
   finally{preview.disabled=false;preview.textContent='Open practice bill'}
  }
 }
 async function refresh(id){
  results.replaceChildren()
  status.textContent='Checking local drafts…'

  try{
   const {items,pending}=await window.operator('draftList')
   status.textContent=pending?pending+' incomplete or outdated reports hidden. Run the reader again to verify them.':items.length?'':'Choose your first PDF above to prepare a practice bill.'
   items.sort((a,b)=>Number(b.id===id)-Number(a.id===id)).forEach(show)
  }catch{status.textContent='Unable to read local drafts. Check the Vision folder.'}
 }
 let timer
 async function update(command){
  clearTimeout(timer)
  const button=$('scanBill')
  button.disabled=true
  try{
   const {busy,message,id}=await window.operator(command)
   $('scanNote').textContent=message||''
   $('scanProgress').hidden=!busy
   button.disabled=!!busy
   if(busy){
    if(!results.childElementCount&&$('bills').open&&status.textContent==='Checking local drafts…')await refresh()
    timer=setTimeout(()=>update('scanStatus'),1200)
   }
   else if($('bills').open)await refresh(id)
  }catch{
   $('scanNote').textContent='The reader is unavailable. Reopen Operator Desk and try again.'
   $('scanProgress').hidden=true
   button.disabled=false
   if($('bills').open)await refresh()
  }
 }
 $('scanBill').onclick=()=>update('scanBill')
 $('draftList').onclick=()=>{
  $('bills').showModal()
  results.replaceChildren()
  status.textContent='Checking local drafts…'
  update('scanStatus')
 }
})()
