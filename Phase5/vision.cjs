const fs=require('node:fs/promises'),path=require('node:path')
const {spawn}=require('node:child_process')
const defaultRoot=path.resolve(__dirname,'../Vision/sessions')
async function readDraft(id,root=defaultRoot){
 if(typeof id!=='string'||!(/^[a-f0-9]{16}$/).test(id))throw Error('Invalid session')
 const dir=path.join(root,id),file=path.join(dir,'draft.json')
 if((await fs.lstat(dir)).isSymbolicLink())throw Error('Unexpected directory')
 async function load(name){
  const stat=await fs.lstat(name)
  if(!stat.isFile()||stat.size>512000)throw Error('Invalid report')
  return [JSON.parse(await fs.readFile(name,'utf8')),stat.mtimeMs]
 }
 const [d,time]=await load(file),[r,checked]=await load(file+'.result.json')
 if(checked<time||r.saved!==false||r.held!==true||!Array.isArray(d.lines)||r.rows!==d.lines.length||!Array.isArray(d.warnings))throw Error('Draft requires recheck')
 const amount=d.lines.reduce((s,item)=>s+item.qty*item.rate,0)
 if(!Number.isSafeInteger(amount)||amount!==d.expectedDraft||r.rows&&Math.round(Number(r.draft)*100)!==amount)throw Error('Inconsistent totals')
 return {id,time,supplier:String(d.supplier||'Check supplier'),invoice:String(d.invoice||'No reference'),rows:r.rows,
  total:Number.isSafeInteger(d.total)?d.total:null,amount,warnings:d.warnings.map(String),freight:d.freight||0}
}
async function list(root=defaultRoot){
 let dirs
 try{dirs=await fs.readdir(root)}catch(e){if(e.code==='ENOENT')return {items:[],pending:0};throw e}
 const items=[]
 let pending=0
 for(const id of dirs.filter(s=>/^[a-f0-9]{16}$/.test(s))){
  try{items.push(await readDraft(id,root))}catch{pending++}
 }
 return {items:items.sort((a,b)=>b.time-a.time),pending}
}
async function open(id){
 const d=await readDraft(id)
 if(!d.rows)throw Error('Nothing to fill')
 const app=path.resolve(__dirname,'../BillingTrial')
 await fs.access(path.join(app,'main.cjs'))
 const child=spawn(process.execPath,[app,'--vision='+path.join(defaultRoot,id,'draft.json')],{stdio:'ignore'})
 return new Promise((resolve,reject)=>{
  child.once('error',reject)
  child.once('exit',code=>code===0?resolve(true):reject(Error('Preview failed')))
 })
}
module.exports={readDraft,list,open}
