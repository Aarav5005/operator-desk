const {Desk,build}=require('./engine.cjs'),{collect,folder}=require('./google.cjs')
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'manufacture-')),d=new Desk(dir)
const {reminder}=require('./engine.cjs')
{
 const root=path.join(dir,'restart'),a=new Desk(root)
 const order={status:'Ready',ops:[{key:'sku'},{key:'po'}],done:[]}
 a.s.jobs.push(order);a.start(order)
 const attempt=order.attempt
 assert.throws(()=>a.validate(order,{attempt,key:'po'}))
 order.done.push('sku');order.intent='po';a.persist()
 const b=new Desk(root),loaded=b.s.jobs[0]
 assert.equal(loaded.status,'Review')
 assert.deepEqual(loaded.verified,['sku'])
 b.resume(loaded);b.start(loaded)
 assert.throws(()=>b.validate(loaded,{attempt,key:'sku'}))
 b.validate(loaded,{attempt:loaded.attempt,key:'sku'})
 b.recover()
 assert.deepEqual(loaded.verified,['sku'])
 assert.equal(loaded.intent,'po')
 console.log('PASS disk restart, stale acknowledgement, order and repeated interruption')
}
const scheduled={status:'Done',rows:[{deadline:'2026-12-27'}]},now=Date.parse('2026-12-26T12:00:00+05:30')
assert.equal(reminder(scheduled,now-86400000),'')
assert.match(reminder(scheduled,now),/Inspection/)
const alerts=require('./alerts.cjs')
alerts.update(scheduled,alerts.current(scheduled,now)[0].id,'sent',now)
assert.equal(reminder(scheduled,now+5000),'')
assert.equal(reminder({...scheduled,status:'Duplicate'},now+90000000),'')
console.log('PASS IST deadline, alert cooldown and duplicate suppression')
const row={po:'P01',date:'2026-12-22',customer:'Sample',factory:'Factory',project:'Pilot',sku:'AA',quantity:'10',type:'Repeat',milestones:'A|B|C'}
const job=name=>{d.ingest(name,Buffer.from(name));return d.s.jobs[0]}
assert.throws(()=>build('PO',[{...row,milestones:'A|B'}]))
assert.throws(()=>build('PO',[row,row]))
assert.equal(build('PO',[row,{...row,sku:'AB'}])[0].lines.length,2)
d.s.auto=true;d.s.firstLesson=Date.now()
const a=job('old');a.trusted=true;d.program(a,'PO',[row]);assert.equal(a.status,'Review')
d.s.firstLesson-=8*86400000
const b=job('new');b.trusted=true;b.table=[row,row]
d.program(b,'PO',[row,{...row,po:'P02',quantity:'0'}])
const kids=d.s.jobs.filter(j=>j.parent===b.digest)
assert.deepEqual(kids.map(j=>j.status),['Ready','Review'])
const c=job('rev');d.program(c,'PO',[{...row,quantity:'12'}],true)
assert.match(c.reason,/Revision/)
const u=job('dup');d.program(u,'PO',[row],true);assert.equal(u.status,'Duplicate')
const count=d.s.jobs.length;d.ingest('copy',Buffer.from('old'));assert.equal(d.s.jobs.length,count)
kids[0].status='Running';d.persist()
assert.match(new Desk(dir).s.jobs.find(j=>j.digest===kids[0].digest).reason,/Interrupted/)
console.log('PASS multi-item order, repeat milestones, first week, mixed batch isolation, restart, duplicate and revision')
const learning=require('./learning.cjs')
const sample={...row,inspection:'Inline',watcher:'A'}
const changes=learning.train('layout','Folder',[sample],[{...sample,watcher:'B'}])
for(const field of ['customer','project','factory','sku','inspection','type','watcher']){
 const next={...sample,[field]:'Different'}
 assert.deepEqual(learning.apply('layout','Folder',[next],changes).mapped,[next])
}
assert.equal(learning.apply('layout','Gmail',[sample],changes).suggestions.length,0)
assert.equal(learning.apply('other','Folder',[sample],changes).suggestions.length,0)
assert.throws(()=>learning.train('layout','Folder',[sample],[{...sample,quantity:'999'}]))
assert.equal(learning.apply('layout','Folder',[{...sample,po:'P3',quantity:'3'}],changes).mapped[0].watcher,'B')
console.log('PASS scoped learning, cross-customer isolation and no quantity memorization')
;(async()=>{
 const files=[],save=(n,b)=>files.push(n)
 const drive={link:'https://drive.google.com/drive/folders/abc123?usp=sharing',seen:{}}
 const request=async(u,raw)=>raw?Buffer.from('demo'):{files:[{name:'demo.csv',id:'x',size:'4',modifiedTime:'today'}]}
 for(let i=0;i<2;i++)await collect('Drive',drive,request,save)
 assert.throws(()=>folder('https://other.example/folders/a'))
 const email='orders@example.org',gmail={email,after:1,seen:{}}
 const mock=async u=>u.endsWith('profile')?{emailAddress:email}:u.includes('format=full')?{payload:{filename:'po.pdf',body:{data:'QUJD',size:3}}}:{messages:[{id:'1'}]}
 for(let i=0;i<2;i++)await collect('Gmail',gmail,mock,save)
 await assert.rejects(collect('Gmail',{...gmail,email:'different@example.org'},mock,save))
 assert.deepEqual(files,['demo.csv','po.pdf'])
 console.log('PASS Drive link and Gmail mailbox simulation, repeat polls, wrong account')
})()
{
 const {remember,reasons,week}=require('./supervision.cjs')
 const s={root:'work',lessons:{}},r={approval:'Team A'}
 const j={root:'work',source:'Folder',rows:[r],table:[{Owner:'Team A'}],kind:'Order',status:'Running',pendingLesson:{key:'test',pairs:{approval:'Owner'}}}
 remember(s,j,1000)
 assert.equal(s.firstLesson,undefined)
 j.status='Done';remember(s,j,1000)
 const check=(job,time)=>reasons(s,job,s.lessons.test,[r],time)[0]
 assert.match(check(j,999+week),/Supervised/)
 assert.equal(check(j,1000+week),'')
 assert.match(check({...j,source:'Gmail'},1000+week),/source/)
 assert.match(check({...j,root:'other'},1000+week),/source/)
 assert.match(check({...j,pictures:[{}]},1000+week),/pictures/)
 assert.match(check({...j,table:[{Other:1}]},1000+week),/unmapped/)
 console.log('PASS route clock boundary, verified saves, folder isolation, cloud, image and unknown column holds')
}
{
 const root=path.join(dir,'alerts'),desk=new Desk(root)
 const j={digest:'sample',status:'Review',reason:'Unmapped',rows:[{po:'PO01',deadline:'2026-12-27'}]}
 desk.s.jobs.push(j)
 const midnight=Date.parse('2026-12-27T00:00:00+05:30'),early=midnight-86400001
 const review=alerts.due(j,early)[0]
 alerts.update(j,review.id,'sent',early)
 const tomorrow=alerts.due(j,early+1)
 assert.equal(tomorrow.length,1);assert.match(tomorrow[0].body,/tomorrow/)
 alerts.update(j,tomorrow[0].id,'snooze',early+1)
 desk.persist()
 const after=new Desk(root).s.jobs[0]
 assert.equal(alerts.due(after,early+3600000).length,0)
 assert.equal(alerts.due(after,early+3600001).length,1)
 alerts.update(after,tomorrow[0].id,'ack',midnight-1)
 const today=alerts.due(after,midnight)[0]
 assert.match(today.body,/today/)
 assert.throws(()=>alerts.update(after,tomorrow[0].id,'ack',midnight))
 alerts.update(after,today.id,'ack',midnight)
 after.status='Done'
 assert.equal(alerts.due(after,midnight+100).length,0)
 assert.match(alerts.due(after,midnight+86400000)[0].body,/overdue/)
 assert.equal(alerts.current({...after,status:'Grouped'},midnight).length,0)
 console.log('PASS independent review and deadline reminders, restart snooze, IST rollover and stale actions')
}
{
 const {sequence}=require('./engine.cjs')
 assert.throws(()=>sequence('Service+PO'))
 assert.throws(()=>sequence('Inventory+SKU'))
 assert.throws(()=>sequence('SKU+SKU'))
 assert.throws(()=>sequence('SKU+Unknown'))
 const other={...row,sku:'AB',description:'Nut',unit:'PCS'}
 const items=build('SKU+PO',[{...other,sku:'AA'},other])
 assert.deepEqual(items.map(o=>o.kind),['SKU','SKU','PO'])
 assert.equal(items[2].lines.length,2)
 console.log('PASS demonstrated partial order, dependency checks, unknown and repeated modules')
}
{
 const pilot=new Desk(path.join(dir,'source-scope'))
 const bytes=Buffer.from('same')
 pilot.ingest('sample.csv',bytes,'Practice')
 pilot.ingest('real.csv',bytes)
 pilot.ingest('same.csv',bytes,'Gmail','accounts@example.org')
 assert.equal(pilot.s.jobs.length,2)
 const [real,sample]=pilot.s.jobs
 pilot.program(sample,'PO',[row],true)
 pilot.program(real,'PO',[row])
 assert.equal(real.status,'Review')
 assert.notEqual(real.scope,sample.scope)
 for(const [kind,where] of [['Drive','A'],['Drive','B'],['Gmail','a@example.org'],['Gmail','b@example.org']])pilot.ingest('other.csv',Buffer.from(where),kind,where)
 assert.equal(new Set(pilot.s.jobs.map(j=>j.scope)).size,6)
 console.log('PASS sample first, same bytes through folder and Gmail, four distinct cloud lesson scopes')
}
{
 const p=new Desk(path.join(dir,'photo-test'))
 const photo={done:[],pictures:[{name:'picture-a'}],table:[{Picture:'picture-a'}]}
 p.single(photo,'SKU',[{sku:'TEST',description:'Tray',unit:'PCS',image:'wrong'}],true)
 assert.equal(photo.status,'Review')
 assert.match(photo.reason,/picture assignment/)
 console.log('PASS incorrect SKU picture blocked')
}
{
 const folder=path.join(dir,'stock-restart'),desk=new Desk(folder)
 const data={movement:'OUT-91',sku:'P-1',warehouse:'North',direction:'OUT',quantity:'90'}
 const make=(name,source='Folder')=>{
   desk.ingest(name,Buffer.from(name),source)
   const job=desk.s.jobs[0]
   desk.program(job,'Inventory',[{...data,quantity:name==='first'?'90':'4'}],true)
   return job
 }
 const first=make('first'),key=first.ops[0].key
 desk.start(first);first.intent=key;desk.rejectStock(first,key)
 assert.match(make('second','Gmail').reason,/awaiting reconciliation/)
 assert.equal(make('sample','Practice').status,'Ready')
 assert.throws(()=>desk.correctStock(first,key,'0'))
 desk.correctStock(first,key,'4')
 assert.equal(make('third','Drive').status,'Duplicate')
 desk.start(first);desk.persist()
 const restored=new Desk(folder),held=restored.s.jobs.find(j=>j.name==='first')
 assert(held.recovering)
 assert.equal(held.ops[0].header.quantity,'4')
 assert.throws(()=>restored.correctStock(held,key,'3'))
 restored.resume(held);restored.start(held)
 assert.equal(held.intent,key)
 assert.equal(held.rows[0].quantity,'4')
 console.log('PASS competing movement held across channels, sample isolated and approved correction frozen on interruption')
}
