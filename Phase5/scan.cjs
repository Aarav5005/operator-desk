const path=require('node:path'),fs=require('node:fs/promises')
const {spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const {readDraft}=require('./vision.cjs')
const home=path.resolve(__dirname,'../Vision')
function makeReader(root=path.join(home,'sessions')){
 let state={busy:false,message:''}
 async function start(choose){
  if(state.busy)return state
  state={busy:true,message:'Select one local PDF.'}
  try{
   const file=await choose()
   if(!file)return state={busy:false,message:''}
   if(!path.isAbsolute(file)||!file.toLowerCase().endsWith('.pdf')||file.startsWith('\\\\'))throw Error()
   const stat=await fs.stat(file)
   if(!stat.isFile()||stat.size>12000000)return state={busy:false,message:'Choose a local PDF up to 12 MB.'}
   const bytes=await fs.readFile(file)
   if(bytes.toString('ascii',0,4)!=='%PDF')return state={busy:false,message:'This file does not have a PDF header.'}
   const id=createHash('sha256').update(bytes).digest('hex').slice(0,16)
   state={busy:true,message:'Checking the local model. This may take a few minutes.'}
   run(file,id).catch(()=>{state={busy:false,message:'Reader stopped. Check Python, model files and the practice app. Use an unlocked PDF of up to six pages.'}})
  }catch{state={busy:false,message:'Could not open this PDF. Choose a readable local file.'}}
  return state
 }
 async function run(file,id){
  const child=spawn('python.exe',['-u',path.join(home,'test_pdf.py'),'--check',file],{
   cwd:home,windowsHide:true,stdio:['ignore','pipe','ignore'],
   env:{...process.env,PYTHONUTF8:'1',OPERATOR_DRAFT_ROOT:root}})
  const lines=require('node:readline').createInterface({input:child.stdout})
  let verified=false
  lines.on('line',line=>{
   const page=line.match(/^Reading page (\d+) of (\d+)$/)
   if(page)state={busy:true,message:'Reading page '+page[1]+' of '+page[2]+' on this computer…'}
   if(/^Extracted \d+ items/.test(line))state={busy:true,message:'Checking extracted values and rehearsing the form…'}
   if(/^Form rows \d+ fields \d+ total .* saved False$/.test(line))verified=true
  })
  await new Promise((resolve,reject)=>{
   child.once('error',reject)
   child.once('close',code=>code===0&&verified?resolve():reject(Error()))
  })
  const draft=await readDraft(id,root)
  state={busy:false,id,message:draft.rows?'Practice draft ready for review. Nothing was posted.':'Held for review. No supported product rows were found.'}
 }
 return {start,status:()=>state}
}
module.exports={makeReader}
