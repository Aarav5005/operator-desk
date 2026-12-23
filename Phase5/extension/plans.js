'use strict';
// Browser and gateway use the same validation. The model cannot supply literal values or actions.
(function (global) {
 const fail=m=>{throw Error(m)}
 const check=(v,len=90)=>typeof v==='string'&&v.trim()&&v.length<=len&&!/[\x00-\x1f]/.test(v)
 function parse(text){
   const rows=new Map()
   for(const line of text.split(/\r?\n/)){
     if(!line.trim())continue
     const j=line.indexOf('='),k=line.slice(0,j).trim(),v=line.slice(j+1).trim()
     if(j<1||!check(k,60)||!check(v,240)||rows.has(k))fail('Use unique lines of the form Field = value.')
     rows.set(k,v)
   }
   if(!rows.size||rows.size>32)fail('Use 1–32 named inputs.')
   return rows
 }
 const bad=/password|passwd|one.time|authenticat|verification code|otp\b|passcode|card number|credit card|cvv|bank account|aadhar|aadhaar|signature|secret|payment method|security code|access token|api key/i
 function schema(payload){
   const {keys,fields,goal}=payload
   if(!check(goal,350)||!Array.isArray(keys)||!Array.isArray(fields)||!keys.length||!fields.length||Math.max(keys.length,fields.length)>32)fail('Supply a short goal and 1–32 labelled fields and keys.')
   if(keys.some(k=>!check(k,60)||bad.test(k))||fields.some(f=>!check(f.label)||bad.test(f.label)||!['text','number','date','email','tel','select','textarea'].includes(f.type)))fail('Unsupported or sensitive field. Narrow the input.')
   if(new Set(keys).size!==keys.length||new Set(fields.map(f=>f.label)).size!==fields.length)fail('Two fields have the same name. Use a page with unique labels.')
   return {goal:goal.trim(),keys:[...keys].sort(),fields:fields.map(f=>({label:f.label,type:f.type,required:!!f.required})).sort((a,b)=>a.label.localeCompare(b.label))}
 }
 function validate(plan,ctx){
   if(!plan||Object.keys(plan).some(k=>!['bindings','review','summary'].includes(k))||!Array.isArray(plan.bindings)||!plan.bindings.length||plan.bindings.length>32||!Array.isArray(plan.review)||plan.review.length>8||!check(plan.summary,260))fail('No usable plan. Teach this page manually.')
   const targets=new Set()
   for(const b of plan.bindings){
     if(!b||Object.keys(b).sort().join()!=='source,target'||!ctx.keys.includes(b.source)||!ctx.fields.some(f=>f.label===b.target)||targets.has(b.target))fail('Unknown or duplicate binding. No action taken.')
     targets.add(b.target)
   }
   for(const r of plan.review){
     if(!r||Object.keys(r).sort().join()!=='limit,op,source'||!ctx.keys.includes(r.source)||!['gt','lt','beforeToday'].includes(r.op)||!Number.isFinite(r.limit))fail('Unsupported review condition.')
   }
   return plan
 }
 function learn(ctx,rows,observed){
   const bindings=[]
   const missing=[]
   for(const {label} of ctx.fields){
     const v=observed.find(a=>a.label===label)?.value
     if(!v)continue
     const matches=Array.from(rows).filter(([k,val])=>val===v)
     if(matches.length===1)bindings.push({source:matches[0][0],target:label})
     else missing.push(label)
   }
   if(missing.length)fail('Cannot identify the source for '+missing.join(', ')+'. Use distinct values matching the source.')
   return validate({bindings,review:[],summary:'Matched the values you demonstrated to the source fields.'},ctx)
 }
 function prepare(plan,ctx,rows,now=new Date()){
   validate(plan,ctx)
   for(const f of ctx.fields)if(f.required&&!plan.bindings.some(b=>b.target===f.label))fail('Unmapped required field: '+f.label)
   const used=new Set(plan.bindings.map(b=>b.source))
   const items=ctx.keys.filter(k=>/^Item \d+ \/ /i.test(k))
   for(const key of ctx.keys){
     if(/^Line \d+ (sku|quantity)$/i.test(key)&&!used.has(key))fail('Missing a match for '+key)
   }
   const groups=new Set(items.map(k=>k.split(' / ')[0]))
   for(const group of groups){
     const keys=items.filter(k=>k.startsWith(group+' / '))
     if(!keys.some(k=>used.has(k))||keys.some(k=>/\/ (Quantity|SKU|Price)$/.test(k)&&!used.has(k)))
       fail('Missing a match for '+group+'. Add the required rows in the ERP, then match fields again.')
   }
   for(const b of plan.bindings){
     const src=/^(?:Item|Line) (\d+) /i.exec(b.source)
     const dst=/^(?:Item|Line|Row) (\d+)\b/i.exec(b.target)
     if(src&&dst&&Number(src[1])!==Number(dst[1]))fail('Item rows do not match. Check '+b.target+'.')
   }
   for(const r of plan.review){
     const v=rows.get(r.source)
     const today=new Date(+now+330*60000).toISOString().slice(0,10)
     if(!v||(r.op==='beforeToday'?(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v||v<today):(!Number.isFinite(+v)||(r.op==='gt'?+v>r.limit:+v<r.limit))))fail('Human review required for '+r.source+'. No fields changed.')
   }
   return plan.bindings.map(b=>{
     const value=rows.get(b.source)
     if(!value)fail('Missing source: '+b.source)
     return {label:b.target,value}
   })
 }
 const lib={bad,parse,schema,learn,validate,prepare}
 if(typeof module!=='undefined')module.exports=lib;else global.Plans=lib
})(globalThis)
