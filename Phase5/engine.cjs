const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const normalize=x=>String(x??'').trim().toUpperCase().replace(/\s+/g,' ')
const fields={
 SKU:['sku','description','unit','image'],
 PO:['po','date','customer','factory','project','sku','quantity','type','milestones'],
 Service:['po','inspection','inspector','watcher','approval','deadline'],
 Bill:['invoice','vendor','date','amount','currency'],
 Inventory:['movement','sku','warehouse','direction','quantity']}
const optional=['image']
const id=(kind,v)=>JSON.stringify([kind,...({SKU:['sku'],PO:['po'],Service:['po','inspection'],Bill:['vendor','invoice'],Inventory:['movement']}[kind]).map(k=>normalize(v[k]))])
function validate(kind,v){
 for(const k of fields[kind]){
   if(!optional.includes(k)&&!normalize(v[k]))throw Error('Missing '+k)
   if(String(v[k]||'').length>500)throw Error('Too long: '+k)
 }
 for(const k of ['date','deadline'])if(fields[kind].includes(k)&&(!/^\d{4}-\d\d-\d\d$/.test(v[k])||!isFinite(Date.parse(v[k]))||new Date(v[k]).toISOString().slice(0,10)!==v[k]))throw Error('Check '+k+' (YYYY-MM-DD)')
 for(const k of ['quantity','amount'])if(fields[kind].includes(k)&&(!/^\d+(\.\d+)?$/.test(v[k])||!(+v[k]>0)||!isFinite(+v[k])))throw Error('Invalid '+k)
 if(kind==='Inventory'&&!['IN','OUT'].includes(v.direction))throw Error('Direction must be IN or OUT')
 if(kind==='PO'){
   const m=v.milestones.split('|').map(normalize)
   if(!['New','Repeat'].includes(v.type)||m.length!==(v.type==='New'?6:3)||new Set(m).size!==m.length||m.includes(''))throw Error('Check named milestones for '+v.type)
 }
}
function sequence(kind){
 const steps=kind==='Order'?['SKU','PO','Service']:kind.split('+')
 if(steps.some(k=>!Object.hasOwn(fields,k))||new Set(steps).size!==steps.length)throw Error('Use each supported module once in a lesson')
 for(const [first,last] of [['SKU','PO'],['PO','Service'],['SKU','Inventory']]){
   if(steps.includes(last)&&steps.indexOf(first)>steps.indexOf(last))throw Error('Demonstrate '+first+' before '+last)
 }
 return steps
}
function build(kind,rows){
 const steps=sequence(kind)
 const result=new Map(),add=(k,v)=>{
   const value=Object.fromEntries(fields[k].map(f=>[f,String(v[f]??'').trim()]))
   validate(k,value)
   const key=id(k,value),old=result.get(key)
   if(k==='PO'){
     const {sku,quantity,type,milestones,...header}=value
     const target=old||{key,kind:k,header,lines:[]}
     if(JSON.stringify(header)!==JSON.stringify(target.header))throw Error('Conflicting PO headers')
     if(target.lines.some(x=>normalize(x.sku)===normalize(sku)))throw Error('Repeated SKU on PO. Check split lines.')
     target.lines.push({sku,quantity,type,milestones});result.set(key,target)
   }else{
     const item={key,kind:k,header:value}
     if(old&&(k!=='SKU'||JSON.stringify(old)!==JSON.stringify(item)))throw Error('Repeated or conflicting '+k)
     result.set(key,item)
   }
 }
 for(const step of steps){
   if(step!=='Service'||steps.length===1){
     for(const row of rows)add(step,row)
     continue
   }
   const groups=new Map()
   for(const row of rows){
     const k=id('Service',row),sig=JSON.stringify(fields.Service.map(f=>row[f]))
     if(groups.has(k)&&groups.get(k)!==sig)throw Error('Conflicting service assignments')
     if(!groups.has(k))add('Service',row)
     groups.set(k,sig)
   }
 }
 return [...result.values()]
}
class Desk{
 constructor(dir,now=Date.now()){
   this.dir=dir;fs.mkdirSync(dir,{recursive:true});this.file=path.join(dir,'desk.json')
   this.s=fs.existsSync(this.file)?JSON.parse(fs.readFileSync(this.file)):{since:now,root:path.join(dir,'Inbox'),jobs:[],lessons:{},log:[],auto:false}
   if(this.s.root===path.join(dir,'Inbox'))fs.mkdirSync(this.s.root,{recursive:true})
   this.s.since=this.s.since||now
   this.recover()
   this.persist()
 }
 recover(){
   for(const j of this.s.jobs)if(j.status==='Running'){
     this.hold(j,'Interrupted. Check the register before resuming.')
     this.s.log.push({time:Date.now(),cmd:'Interrupted',name:j.name,status:j.status})
     this.persist()
   }
 }
 hold(j,reason){
   delete j.rejectedStock
   j.status='Review';j.reason=reason;delete j.attempt
   j.verified=[...new Set([...(j.verified||[]),...j.done])]
   j.recovering=!!(j.verified.length||j.intent)
 }
 rejectStock(j,key){
   const op=j.ops[j.done.length]
   if(op?.kind!=='Inventory'||op.header.direction!=='OUT'||op.key!==key||j.intent!==key||j.verified?.includes(key))throw Error('Stock correction unavailable')
   this.hold(j,'Insufficient stock. Check the source and stock register before retrying.')
   j.rejectedStock=key
 }
 correctStock(j,key,amount){
   if(j.status!=='Review'||!j.recovering||!key||j.rejectedStock!==key||j.intent!==key||j.verified.includes(key))throw Error('Recheck the inventory entry')
   const old=j.ops.find(o=>o.key===key)
   if(old?.kind!=='Inventory'||old.header.direction!=='OUT')throw Error('Expected an outgoing movement')
   const rows=j.rows.map(row=>id('Inventory',row)===key?{...row,quantity:amount}:row)
   const ops=build(j.kind,rows)
   const expected=j.ops.map(o=>o.key===key?{...o,header:{...o.header,quantity:amount}}:o)
   if(JSON.stringify(ops)!==JSON.stringify(expected))throw Error('This change would affect another step. Reconcile the order first.')
   const other=this.s.jobs.some(x=>x!==j&&(x.source==='Practice')===(j.source==='Practice')&&x.ops?.some(o=>o.key===key)&&(['Ready','Running','Done'].includes(x.status)||x.recovering))
   if(other)throw Error('Another job uses this movement. Check the register.')
   this.s.log.push({name:j.name,time:Date.now(),cmd:'Stock correction',status:'Reviewed '+old.header.movement+' · '+old.header.quantity+' → '+amount})
   j.rows=rows;j.ops=ops;delete j.pendingLesson;delete j.pendingRules
   this.resume(j)
 }
 resume(j){
   if(j.status!=='Review'||!j.recovering)throw Error('No interrupted job')
   delete j.rejectedStock
   j.done=[];j.status='Ready';j.reason='';j.recovering=false
 }
 start(j){
   if(j.status!=='Ready')throw Error('Not ready')
   j.status='Running';j.attempt=crypto.randomUUID()
 }
 validate(j,p){
   if(j.status!=='Running'||!j.attempt||j.attempt!==p.attempt||j.ops[j.done.length]?.key!==p.key)throw Error('Stale or out-of-order step')
 }
 persist(){
   const temp=this.file+'.tmp'
   fs.writeFileSync(temp,JSON.stringify(this.s));fs.renameSync(temp,this.file)
 }
 ingest(name,bytes,source='Folder',location=''){
   const digest=source==='Practice'?hash('sample:'+hash(bytes)):hash(bytes)
   if(this.s.jobs.some(j=>j.digest===digest))return
   fs.writeFileSync(path.join(this.dir,digest),bytes)
   const scope=hash(JSON.stringify([source,source==='Folder'?this.s.root:location]))
   this.s.jobs.unshift({digest,name,source,scope,root:source==='Folder'?this.s.root:undefined,status:'New',received:Date.now(),reason:'',done:[]});this.persist()
 }
 program(job,kind,rows,approved=false){
   const steps=sequence(kind)
   const field=steps.includes('PO')||steps.includes('Service')?'po':steps.includes('Bill')?'invoice':steps.includes('Inventory')?'movement':'sku'
   const groups=new Map()
   rows.forEach((r,i)=>{
     const k=field==='invoice'&&normalize(r.vendor)&&normalize(r.invoice)?id('Bill',r):normalize(r[field])||'missing-'+i
     if(!groups.has(k))groups.set(k,[])
     groups.get(k).push(i)
   })
   if(groups.size>1){
     const children=[]
     for(const [ref,indices] of groups){
       const child={digest:hash(job.digest+'|'+ref),name:job.name+' · '+ref,received:job.received,source:job.source,done:[],parent:job.digest,table:indices.map(i=>job.table[i]),trusted:job.trusted,status:'Review'}
       child.pictures=job.pictures?.filter(p=>child.table.some(r=>Object.values(r).includes(p.name)))
       child.root=job.root
       child.scope=job.scope
       child.layout=job.layout
       child.notes=job.notes
       child.fileName=job.fileName||job.name
       child.holds=indices.map(i=>job.holds?.[i]).filter(Boolean)
       child.suggestions=job.suggestions?.filter(v=>indices.includes(Number(v.match(/^Line (\d+)/)?.[1])-1))
       children.push([child,indices.map(i=>rows[i])])
     }
     job.status='Grouped';job.reason=groups.size+' separate tasks'
     this.s.jobs.unshift(...children.map(x=>x[0]))
     for(const [child,items] of children)this.single(child,kind,items,approved)
   }else this.single(job,kind,rows,approved)
   this.persist()
 }
 single(job,kind,rows,approved){
   job.kind=kind;job.rows=rows
   try{
     const ops=build(kind,rows)
     if(ops.some(o=>o.kind==='SKU')&&job.pictures?.length){
       for(const [i,row] of rows.entries()){
         const refs=Object.values(job.table[i]||{}).filter(v=>job.pictures.some(p=>p.name===v))
         if(refs.length>1||refs.length&&refs[0]!==row.image||!refs.length&&job.pictures.some(p=>p.name===row.image))throw Error('Check the picture assignment for '+row.sku)
       }
     }
     if(!ops.length)throw Error('No complete rows')
     const reserved=new Set(this.s.jobs.filter(x=>x!==job&&x.recovering&&(x.source==='Practice')===(job.source==='Practice')).flatMap(x=>(x.ops||[]).filter(o=>o.kind==='Inventory').map(o=>o.key)))
     for(const op of ops)if(reserved.has(op.key))throw Error('Movement awaiting reconciliation · '+op.key)
     const previous=this.s.jobs.filter(x=>x!==job&&(x.source==='Practice')===(job.source==='Practice')&&['Running','Done','Ready'].includes(x.status)).flatMap(x=>x.ops||[])
     for(const op of ops){
       const old=previous.find(y=>y.key===op.key)
       if(old&&JSON.stringify(old)!==JSON.stringify(op))throw Error('Revision conflict · '+op.key)
     }
     job.ops=ops;job.rows=rows;job.kind=kind
     if(ops.every(o=>previous.some(y=>o.key===y.key))){job.status='Duplicate';job.reason='Already queued or recorded'}
     else{
       const hold=job.suggestions?.length?'Confirm suggested corrections':job.holds?.find(Boolean)
       const safe=!hold&&this.s.auto&&this.s.firstLesson&&Date.now()-this.s.firstLesson>=604800000&&job.trusted&&job.source==='Folder'&&['SKU','PO','Order','SKU+PO','PO+Service'].includes(kind)
       job.status=approved||safe?'Ready':'Review';job.reason=job.status==='Review'?hold||'Check values and approve this job':''
     }
   }catch(e){job.status='Review';job.reason=e.message}
 }
}
function reminder(j,now=Date.now()){
 return require('./alerts.cjs').due(j,now)[0]?.body||''
}
module.exports={Desk,fields,hash,build,reminder,sequence}
