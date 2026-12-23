const assert=require('node:assert/strict')
const {senders,admitted,collect}=require('./google.cjs')
async function run(){
 const email='orders@example.org',list=senders('Buyer@Example.Org, buyer@example.org')
 assert.deepEqual(list,['buyer@example.org'])
 assert.throws(()=>senders('company.org'))
 const headers=[{name:'From',value:'Buyer <buyer@example.org>'}]
 assert(admitted(headers,list))
 assert(!admitted([...headers,...headers],list))
 assert(!admitted([{name:'From',value:'buyer@example.org <other@example.org>'}],list))
 const mail={email,after:123,seen:{},senders:list}
 const saved=[],save=n=>saved.push(n),reads=[]
 let fixed=false
 const get=async url=>{
   const u=new URL(url),path=u.pathname
   if(path.endsWith('/profile'))return {emailAddress:email}
   if(path.endsWith('/messages'))return u.searchParams.has('pageToken')?{messages:[{id:'b'}]}:{messages:[{id:'a'},{id:'c'}],nextPageToken:'two'}
   if(path.includes('/attachments/')){
     const id=path.split('/').at(-1);reads.push(id)
     return id==='bad'&&!fixed?{}:{data:'QUJD'}
   }
   if(path.endsWith('/b'))return {payload:{headers,mimeType:'text/plain',body:{data:'QUJD',size:3}}}
   return {payload:{headers:path.endsWith('/c')?[]:headers,parts:['bad','good'].map(id=>({filename:id+'.pdf',body:{size:3,attachmentId:id}}))}}
 }
 await assert.rejects(collect('Gmail',mail,get,save),/1 incomplete/)
 assert.equal(mail.after,123)
 assert.deepEqual(saved,['good.pdf','Mail-b.txt'])
 assert(!mail.seen.a)
 const restored=JSON.parse(JSON.stringify(mail))
 fixed=true
 await collect('Gmail',restored,get,save)
 assert(restored.seen.a&&restored.after>123)
 assert.deepEqual(reads,['bad','good','bad'])
 assert.deepEqual(saved,['good.pdf','Mail-b.txt','bad.pdf'])
 const drive={link:'https://drive.google.com/drive/folders/test123',seen:{}}
 const file=id=>({name:id+'.csv',id,size:'3',modifiedTime:'2026'})
 const driveGet=async (url,raw)=>raw?Buffer.from(url.includes('/short?')&&!fixed?'A':'ABC'):{files:[file('short'),file('next')]}
 fixed=false
 await assert.rejects(collect('Drive',drive,driveGet,save),/1 incomplete/)
 assert.deepEqual(drive.seen,{next:'2026'})
 fixed=true
 await collect('Drive',drive,driveGet,save)
 assert.deepEqual(saved.slice(-2),['next.csv','short.csv'])
 console.log('PASS Gmail sender filters, paginated recovery, partial attachment restart and isolated Drive retry')
}
run().catch(e=>{console.error(e);process.exitCode=1})
