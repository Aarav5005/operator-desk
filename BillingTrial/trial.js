const $=id=>document.getElementById(id), frame=$('bill'), doc=()=>frame.contentDocument
const source=n=>new Map([['Supplier Name','Test Sports '+n],['Invoice Number','TRY-00'+n],['Contact Number','900000000'+n],['Email','demo'+n+'@example.invalid'],['Item 1 / Product',n===1?'Training bat':'Practice ball'],['Item 1 / Qty',String(2+n)],['Item 1 / Rate',String(200+n)],['Dispatch point',n===1?'Pune':'Delhi'],['Instructions',n===1?'Trial pack':'Blue box']])
let view,ctx,plan,missing,seen=[],n=1
const ask=(op,more={})=>inspectPage({...view,op,...more},doc())
const say=t=>$('message').textContent=t
async function open(){
 await new Promise(resolve=>{frame.onload=resolve;frame.src='renderer/bill.html?trial='+n})
 const d=doc();const style=d.createElement('style');style.textContent='*{animation:none!important;transition:none!important}';d.head.append(style)
 if(d.defaultView.api)throw Error('Expected disconnected practice form')
 for(const e of d.querySelectorAll('button,input[type=file],a')){e.disabled=true;e.style.pointerEvents='none'}
 d.addEventListener('submit',e=>e.preventDefault(),true)
 view=await ask('scan')
 ctx=Plans.schema({goal:'Purchase bill',keys:[...source(n).keys()],fields:view.fields})
 $('rows').textContent=[...source(n)].map(([k,v])=>k+'  ·  '+v).join('\n')
}
async function fill(p){
 return ask('fill',{values:Plans.prepare(p,ctx,source(n))})
}
async function begin(){
 await open()
 const bindings=[]
 missing=[]
 for(const k of ctx.keys){
  const matches=ctx.fields.filter(f=>signature(f.label)===signature(k))
  if(matches.length===1)bindings.push({source:k,target:matches[0].label})
  else missing.push(k)
 }
 plan={bindings,summary:'Matched column names',review:[]}
 await fill(plan)
 await ask('watch')
 $('title').textContent='Bill 1 · Teach once'
 say(bindings.length+' of '+ctx.keys.length+' fields filled. Enter only these two values on the right.')
 for(const k of missing){
  const node=document.createElement('section')
  node.textContent=k==='Dispatch point'?'Supplier Address':'Remark'
  const value=document.createElement('strong');value.textContent=source(1).get(k);node.append(value)
  $('help').append(node)
 }
 $('next').disabled=false
 return {matched:bindings.length,missing}
}
async function next(){
 $('next').disabled=true
 if(n===1){
  const edits=await ask('finish').catch(()=>[])
  try{
   const learned=Plans.learn(ctx,source(1),edits)
   if(learned.bindings.length!==missing.length||!missing.every(k=>learned.bindings.some(b=>b.source===k)))throw Error('Enter both highlighted values exactly as shown.')
   plan=Plans.validate({...plan,bindings:[...plan.bindings,...learned.bindings]},ctx)
   seen=learned.bindings
  }catch(e){
   await ask('watch')
   say('Check both values. Clear and retype them, then try again.')
   $('next').disabled=false;return
  }
 }
 n++;$('help').replaceChildren()
 $('title').textContent='Bill '+n+' · Automatic draft'
 say('Filling a fresh bill…')
 await open()
 const result=await fill(plan)
 say(result.count+' of '+ctx.keys.length+' values verified. No typing needed on this bill.')
 $('help').textContent='Learned from your first bill: '+seen.map(b=>b.source+' → '+b.target).join(', ')
 $('next').textContent='Fill another test bill'
 $('next').disabled=false
 return result.count
}
$('next').onclick=()=>next().catch(e=>say(e.message))
$('reset').onclick=()=>location.reload()
const ready=begin().catch(e=>{say(e.message);throw e})
async function testTrial(){
 const start=await ready
 const d=doc();const style=d.createElement('style');style.textContent='*{animation:none!important;transition:none!important}';d.head.append(style)
 d.querySelector('#supplier-address').value='Pune'
 d.querySelector('#bill-remarks').value='Trial pack'
 const count=await next()
 if(count!==9||doc().querySelector('#supplier-address').value!=='Delhi'||doc().querySelector('#bill-remarks').value!=='Blue box'||Number(doc().querySelector('#total-amount').value)!==808)throw Error(JSON.stringify(start)+' '+$('message').textContent)
 return {start,count,total:808}
}
