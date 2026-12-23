'use strict'
const http=require('node:http'),crypto=require('node:crypto')
const hash=url=>crypto.createHash('sha256').update(url).digest('hex')
function draft(job,index,url){
 const page=new URL(url)
 if(page.protocol!=='https:'||page.username||page.password)throw Error('Enter the exact authorized HTTPS form address in step 1.')
 const op=job?.ops?.[index]
 if(job?.status!=='Done'||!op||!Number.isInteger(index))throw Error('Choose a completed practice step')
 const pairs=[]
 const add=(obj,prefix='')=>{
   for(const [key,val] of Object.entries(obj)){
     if(val==null||val==='')continue
     const value=Array.isArray(val)?val.join(' | '):String(val)
     if(!value.trim()||value.length>240||/[\x00-\x1f]/.test(value))throw Error('Unsupported value in '+key)
     pairs.push(prefix+key+' = '+value)
   }
 }
 add(op.header)
 op.lines?.forEach((row,i)=>add(row,'Line '+(i+1)+' '))
 if(!pairs.length||pairs.length>32)throw Error('Browser limit is 32 fields. Review this order manually.')
 return {target:hash(page.href),kind:op.kind,source:pairs.join('\n')}
}
async function offer(payload,ttl=120000){
 const secret=crypto.randomBytes(24).toString('hex')
 let timer,port,used=false
 const close=()=>{used=true;clearTimeout(timer);server.close();server.closeIdleConnections()}
 const server=http.createServer({requestTimeout:5000,headersTimeout:4000},(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('Connection','close')
   if(used||req.method!=='POST'||req.url!=='/draft'||req.headers.host!=='127.0.0.1:'+port||
      !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin||'')||
      req.headers.authorization!=='Bearer '+secret||req.headers['x-form']!==payload.target){
     res.writeHead(403);return res.end()
   }
   used=true
   res.writeHead(200,{'Content-Type':'application/json'})
   res.end(JSON.stringify(payload));close()
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
 port=server.address().port
 timer=setTimeout(close,ttl);timer.unref()
 return {code:port+'-'+secret,close}
}
module.exports={draft,offer,hash}
