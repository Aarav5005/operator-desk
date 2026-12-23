const {list,readDraft}=require('./vision.cjs')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
;(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'cache-check-'))
 try{
  await assert.rejects(readDraft('../unexpected',root))
  assert.equal((await list(root)).items.length,0)
  const id='1234567812345678',dir=path.join(root,id),file=path.join(dir,'draft.json')
  await fs.mkdir(dir)
  await fs.writeFile(file,JSON.stringify({lines:[{qty:2,rate:100}],expectedDraft:200,warnings:[]}))
  assert.equal((await list(root)).pending,1)
  const set=r=>fs.writeFile(file+'.result.json',JSON.stringify({saved:false,held:true,rows:1,draft:'2.00',...r}))
  for(const bad of [{saved:true},{held:false},{rows:2},{draft:'3.00'}]){
   await set(bad)
   assert.equal((await list(root)).pending,1)
  }
  await set({})
  assert.equal((await list(root)).items[0].amount,200)
  await fs.utimes(file+'.result.json',1,1)
  assert.equal((await list(root)).pending,1)
  console.log('Draft checks passed')
 }finally{await fs.rm(root,{recursive:true,force:true})}
})()
