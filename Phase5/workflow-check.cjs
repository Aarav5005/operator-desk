const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const Plans=require('./extension/plans.js')
async function test(){
 const rows=Plans.parse('Line 1 sku = ABC\nLine 1 quantity = 12')
 const ctx=Plans.schema({goal:'Enter PO',keys:[...rows.keys()],fields:['Line 2 SKU','Line 1 Quantity'].map(label=>({label,type:'text'}))})
 const plan={bindings:[{source:'Line 1 sku',target:'Line 2 SKU'}],summary:'Match lines',review:[]}
 assert.throws(()=>Plans.prepare(plan,ctx,rows),/Missing a match/)
 plan.bindings.push({source:'Line 1 quantity',target:'Line 1 Quantity'})
 assert.throws(()=>Plans.prepare(plan,ctx,rows),/rows do not match/)
 const db={},nodes={},el=id=>nodes[id]??={value:'',append(){},querySelectorAll(){return []},scrollIntoView(){},replaceChildren(){},querySelector(){return null}}
 const document={getElementById:id=>id==='practice'?null:el(id),createElement:()=>el('child'),querySelector:()=>el('aside'),addEventListener(){}}
 const tab={id:1,url:'https://erp.example/sku'},writes=[]
 let fail=false
 const chrome={tabs:{query:async()=>[tab]},storage:{local:{setAccessLevel(){},get:async()=>db,set:async p=>Object.assign(db,structuredClone(p))}},scripting:{executeScript:async({args:[r]})=>{
   const label=tab.url.endsWith('sku')?'Product':'Purchase'
   let result={path:tab.url,fields:[{label,type:'text',required:true}]}
   if(r.op==='finish')result=[{label,value:label==='Product'?'ITEM01':'ORDER01'}]
   if(r.op==='fill'){
     if(fail)return [{result:{problem:'Read-back failed'}}]
     writes.push(r.values[0].value);result={count:1}
   }
   return [{documentId:'test',result}]
 }}}
 const context=vm.createContext({document,window:{Plans,scrollTo(){}},chrome,crypto,URL,TextEncoder,inspectPage(){}})
 for(const f of ['panel','entry'])vm.runInContext(fs.readFileSync(__dirname+'/extension/'+f+'.js','utf8'),context)
 const act=k=>vm.runInContext("act('"+k+"')",context)
 const fill=()=>{el('allowed').checked=true;return act('run')}
 const load=(page,value)=>{
   tab.url='https://erp.example/'+page
   el('goal').value='Enter '+page;el('source').value='Reference = '+value
 }
 el('flowName').value='Product then PO'
 await act('flowRecord')
 for(const [page,val] of [['sku','ITEM01'],['po','ORDER01']]){
   load(page,val)
   await act('watch');await act('finish');await act('approve');await fill()
 }
 await act('flowSave')
 assert(!JSON.stringify(db).includes('ITEM01'))
 await act('flowPlay')
 load('po','ORDER02');await act('scan');await assert.rejects(fill(),/Unexpected workflow/)
 load('sku','ITEM02');tab.id=2;await act('scan');await assert.rejects(fill(),/original ERP tab/)
 tab.id=1;await act('scan');fail=true;await assert.rejects(fill(),/Read-back failed/)
 assert.match(el('flowStatus').textContent,/Step 1/)
 fail=false;await fill()
 assert.match(el('flowStatus').textContent,/Step 2/)
 load('po','ORDER02');await act('scan');await fill()
 assert.deepEqual(writes,['ITEM01','ORDER01','ITEM02','ORDER02'])
 assert.match(el('flowStatus').textContent,/All drafts verified/)
 load('po','ORDER03');await act('scan');await assert.rejects(fill(),/Unexpected workflow/)
 console.log('PASS two-form demonstration, fresh replay, wrong order, wrong tab, failed read-back and end guard using Chrome mocks')
}
test().catch(e=>{console.error(e);process.exitCode=1})
