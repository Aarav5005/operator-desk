const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'desk-scan-'))
 try{
  const reader=require('./scan.cjs').makeReader(root)
  assert.equal((await reader.start(async()=>null)).busy,false)
  const file=path.join(root,'Sample purchase.pdf')
  await fs.writeFile(file,'invalid')
  assert.match((await reader.start(async()=>file)).message,/header/)
  const generate=require('node:child_process').spawnSync('python.exe',['-c',`import pymupdf,sys
pdf=pymupdf.open()
p=pdf.new_page()
p.insert_text((45,60),"TAX INVOICE\\nSupplier: Willow Office Supplies\\nInvoice No: WO-196\\nInvoice date: 18/12/2026\\n\\nItem                                     Qty        Rate          Amount\\nDesk lamp                             3          250.00       750.00\\nFile box                                 5            40.00       200.00\\nSubtotal INR 950.00\\nGST  5%     47.50\\nGrand total INR 997.50",fontsize=14)
pdf.save(sys.argv[1])`,file],{windowsHide:true})
  assert.equal(generate.status,0)
  const state=await reader.start(async()=>file)
  assert.ok(state.busy)
  let duplicate=false
  await reader.start(async()=>{duplicate=true})
  assert.ok(!duplicate)
  let last=''
  while(reader.status().busy){
   if(last!==reader.status().message)console.log(last=reader.status().message)
   await new Promise(r=>setTimeout(r,500))
  }
  const end=reader.status()
  console.log(end.message)
  assert.ok(end.id)
  const d=await require('./vision.cjs').readDraft(end.id,root)
  console.log(d)
  assert.equal(d.rows,2)
  assert.equal(d.amount,99750)
  assert.equal(d.total,99750)
 }finally{await fs.rm(root,{recursive:true,force:true})}
})()
