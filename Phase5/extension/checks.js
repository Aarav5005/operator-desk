'use strict'
;(()=>{
 const norm=x=>String(x||'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
 const po=x=>norm(x).replace(/[\s._/-]+/g,'')
 const qty=x=>x===''?'':x.replace(/^0+(?=\d)/,'').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')
 const key=v=>JSON.stringify(v.map((s,i)=>[3,6,7].includes(i)?qty(s):i===1?po(s):norm(s)))
 function validate(library,rows){
   const index=new Map(),seen=new Set(),vendors=new Map(),partners=new Set()
   function remember(v){
     const k=po(v[1])
     if(!index.has(k))index.set(k,new Set())
     index.get(k).add(key(v))
     if(v[4]){
       const id=norm(v[4])
       if(!vendors.has(id))vendors.set(id,new Set())
       vendors.get(id).add(norm(v[5]))
     }
   }
   for(const batch of library)for(const record of batch.records)remember(record.values)
   const checks=[]
   for(const r of rows){
     const v=r.values,k=po(v[1]),prior=index.get(k),sig=key(v)
     const where='Row '+r.row+' · '+v[1]+' — '
     if(!k||!norm(v[5])||['N/A','UNKNOWN','NONE','-'].includes(norm(v[5]))||!Number.isFinite(+v[3])||Number(v[3])<=0)throw Error(where+'missing reference, supplier or positive quantity.')
     if(prior)throw Error(where+(prior.has(sig)?'duplicate order already recorded.':'existing PO number with changed details. Check the revision and vendor. No new entry.'))
     if(seen.has(sig))throw Error(where+'identical row repeated in this file.')
     seen.add(sig)
     const partner=JSON.stringify([k,norm(v[4]||v[5])])
     if(partners.has(partner))throw Error(where+'same vendor and PO reference repeated. Check for a revision or multiple items.')
     partners.add(partner)
     if(v[4]&&vendors.has(norm(v[4]))&&!vendors.get(norm(v[4])).has(norm(v[5])))checks.push(where+'vendor ID and name differ from earlier records.')
     if(r.notes.length)checks.push(where+r.notes.join(' '))
     if(!v[4])checks.push(where+'vendor ID missing.')
     if(!v[2]||!/^open$|^pending receipt$|^approved$/i.test(v[2]))checks.push(where+'status needs confirmation.')
     if(v[9]&&!/^\d+(\.\d{1,4})?(?: [A-Z]{3})?$/.test(v[9]))checks.push(where+'check amount and currency.')
     if(v[9]&&Number.parseFloat(v[9])<=0)checks.push(where+'non-positive amount.')
   }
   return checks
 }
 window.OrderChecks={validate,po}
})()
