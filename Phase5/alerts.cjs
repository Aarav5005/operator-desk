'use strict'
const day=86400000
function current(j,now=Date.now()){
 if(!['Review','Ready','Running','Done'].includes(j.status))return []
 const items=new Map()
 for(const row of j.rows||[]){
   const date=row.deadline
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)continue
   const start=Date.parse(date+'T00:00:00+05:30')
   const rank=now>=start+day?0:now>=start?1:now>=start-day?2:3
   if(rank===3)continue
   const id=JSON.stringify([row.po,row.inspection,date,rank])
   const text=['overdue','due today','due tomorrow'][rank]
   items.set(id,{id,rank,body:['Inspection '+text,date+' IST',row.po,row.inspection].filter(Boolean).join(' · ')})
 }
 if(j.status==='Review'){
   const id=JSON.stringify(['review',j.reason])
   items.set(id,{id,rank:3,body:'A document needs review'})
 }
 return [...items.values()].map(a=>({...a,...j.notifications?.[a.id]}))
}
function due(j,now=Date.now()){
 return current(j,now).filter(a=>!a.ack&&(!a.until||a.until<=now)&&(!a.sent||now-a.sent>=day))
}
function update(j,id,action,now=Date.now()){
 const item=current(j,now).find(a=>a.id===id)
 if(!item||!['sent','ack','snooze','restore'].includes(action))throw Error('Alert changed. Refresh and try again.')
 j.notifications??={}
 j.notifications[id]=action==='restore'?{}:action==='snooze'?{until:now+3600000}:{[action]:now}
 return item.body
}
function list(jobs,now=Date.now()){
 return jobs.flatMap(j=>current(j,now).map(a=>({...a,digest:j.digest,name:j.name}))).sort((a,b)=>Number(!!a.ack)-Number(!!b.ack)||a.rank-b.rank)
}
module.exports={current,due,update,list}
