const {draft,offer}=require('./handoff.cjs'),{build}=require('./engine.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const Plans=require('./extension/plans.js')
async function run(){
 const row={po:'TEST01',date:'2026-12-23',project:'Practice',factory:'Unit 1',customer:'A',sku:'SKU01',quantity:'4',type:'Repeat',milestones:'A|B|C'}
 const job={status:'Done',ops:build('PO',[row,{...row,sku:'SKU02',quantity:'6'}]),private:'Never transfer'}
 const url='https://practice.example/po',tab={id:1,url}
 assert.throws(()=>draft({...job,status:'Review'},0,url))
 assert.throws(()=>draft(job,0,'http://practice.example/po'))
 const data=draft(job,0,url)
 assert(!JSON.stringify(data).includes(job.private))
 const link=await offer(data),[port,key]=link.code.split('-')
 const origin='chrome-extension://'+'a'.repeat(32)
 const read=(o=origin,k=key)=>fetch('http://127.0.0.1:'+port+'/draft',{method:'POST',headers:{Origin:o,Authorization:'Bearer '+k,'X-Form':data.target}})
 assert.equal((await read('https://practice.example')).status,403)
 assert.equal((await read(origin,'incorrect')).status,403)
 const nodes={},el=id=>nodes[id]??={value:'',replaceChildren(){},append(){}}
 const document={getElementById:id=>id==='practice'?null:el(id),createElement:()=>({append(){}}),querySelector:()=>({}),addEventListener(){}}
 const chrome={tabs:{query:async()=>[tab]},storage:{local:{setAccessLevel(){},get:async()=>({})}},scripting:{executeScript:async()=>[{documentId:'1',result:{path:url,fields:[{label:'PO',type:'text'}]}}]}}
 const context=vm.createContext({document,window:{Plans,scrollTo(){}},chrome,crypto,URL,TextEncoder,AbortSignal,inspectPage(){},fetch:(u,p)=>fetch(u,{...p,headers:{...p.headers,Origin:origin}})})
 for(const file of ['panel','entry'])vm.runInContext(fs.readFileSync(__dirname+'/extension/'+file+'.js','utf8'),context)
 const act=key=>vm.runInContext("act('"+key+"')",context)
 el('deskCode').value=link.code
 tab.url=url+'/wrong'
 await assert.rejects(act('receive'),/exact form/)
 tab.url=url
 await act('receive')
 const values=Plans.parse(el('source').value)
 assert.equal(values.get('Line 2 quantity'),'6')
 assert.equal(values.get('Line 1 sku'),'SKU01')
 assert.equal(el('deskCode').value,'')
 tab.url=url+'/wrong'
 await assert.rejects(act('scan'),/exact form/)
 await assert.rejects(read())
 const expired=await offer(data,10)
 await new Promise(resolve=>setTimeout(resolve,70))
 tab.url=url;el('deskCode').value=expired.code
 await assert.rejects(act('receive'),/fetch failed/)
 console.log('PASS desktop HTTP transfer and panel with simulated Chrome tabs, two lines, origin, secret, URL lock, expiry and replay')
}
run().catch(e=>{console.error(e);process.exitCode=1})
