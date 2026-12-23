const crypto=require('node:crypto'),http=require('node:http')
const random=()=>crypto.randomBytes(36).toString('base64url')
const scopes={Drive:'https://www.googleapis.com/auth/drive.readonly',Gmail:'https://www.googleapis.com/auth/gmail.readonly'}
async function token(fields){
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams(fields),signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error('Google authorization failed. Reconnect.')
 return r.json()
}
function authorize(kind,client,open){
 const state=random(),verifier=random()
 return new Promise((resolve,reject)=>{
   const server=http.createServer(async(req,res)=>{
     const url=new URL(req.url,'http://127.0.0.1')
     if(url.searchParams.get('state')!==state){res.writeHead(403);res.end();return}
     clearTimeout(timer);server.close()
     try{
       const t=await token({...client,code:url.searchParams.get('code'),redirect_uri:redirect,code_verifier:verifier,grant_type:'authorization_code'})
       if(!t.refresh_token)throw Error('No offline grant')
       res.end('Connected. Return to Operator Desk.');resolve({...client,refresh_token:t.refresh_token})
     }catch(e){res.end('Not connected.');reject(e)}
   })
   let redirect
   const timer=setTimeout(()=>{server.close();reject(Error('Authorization timed out'))},180000)
   server.once('error',reject)
   server.listen(0,'127.0.0.1',()=>{
     redirect='http://127.0.0.1:'+server.address().port
     const params=new URLSearchParams({client_id:client.client_id,redirect_uri:redirect,response_type:'code',scope:scopes[kind],state,code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',access_type:'offline',prompt:'select_account consent'})
     open('https://accounts.google.com/o/oauth2/v2/auth?'+params)
   })
 })
}
function folder(url){
 const m=/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)(?:[/?#].*)?$/.exec(url.trim())
 if(!m)throw Error('Paste a Google Drive folder link.')
 return m[1]
}
const allowed=n=>/\.(csv|tsv|xlsx|pdf|png|jpe?g|txt|webp)$/i.test(n)
function senders(value=''){
 const list=[...new Set(value.toLowerCase().split(/[\s,;]+/).filter(Boolean))]
 if(list.some(s=>! /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(s)))throw Error('Enter complete sender addresses separated by commas.')
 return list
}
function admitted(headers=[],list=[]){
 if(!list.length)return true
 const from=headers.filter(h=>h.name?.toLowerCase()==='from')
 if(from.length!==1)return false
 const v=String(from[0].value).trim().toLowerCase()
 const match=/^[^@<>,;\r\n]*<([^<>]+)>$/.exec(v)
 return list.includes(match?match[1]:v)
}
async function collect(kind,config,get,save){
 let failures=0
 async function accept(name,buf,size){
   if(!buf?.length||buf.length>12000000||size!=null&&buf.length!==Number(size))throw Error('Incomplete file')
   await save(name,buf)
 }
 if(kind==='Drive'){
   const base='https://www.googleapis.com/drive/v3/files'
   let pageToken=''
   do{
     const q=new URLSearchParams({q:"'"+folder(config.link)+"' in parents and trashed=false",fields:'nextPageToken,files(id,name,size,modifiedTime)',supportsAllDrives:'true',includeItemsFromAllDrives:'true',pageSize:'100'})
     if(pageToken)q.set('pageToken',pageToken)
     const page=await get(base+'?'+q)
     for(const f of page.files||[]){
       if(!allowed(f.name)||!(+f.size>0&&+f.size<=12000000)||config.seen[f.id]===f.modifiedTime)continue
       try{
         await accept(f.name,await get(base+'/'+encodeURIComponent(f.id)+'?alt=media&supportsAllDrives=true',true),f.size)
         config.seen[f.id]=f.modifiedTime
       }catch{failures++}
     }
     pageToken=page.nextPageToken
   }while(pageToken)
 }else{
   const base='https://gmail.googleapis.com/gmail/v1/users/me'
   if((await get(base+'/profile')).emailAddress.toLowerCase()!==config.email.toLowerCase())throw Error('Wrong mailbox. Connect the dedicated account.')
   const end=Math.floor(Date.now()/1000)
   let pageToken=''
   do{
     const query=new URLSearchParams({q:'in:inbox after:'+config.after+' before:'+end,maxResults:'50'})
     if(pageToken)query.set('pageToken',pageToken)
     const page=await get(base+'/messages?'+query)
     for(const m of page.messages||[]){
       if(config.seen[m.id])continue
       const url=base+'/messages/'+m.id
       try{
       const message=await get(url+'?format=full')
       if(!admitted(message.payload.headers,config.senders)){config.seen[m.id]=true;continue}
       const parts=[];let text
       function visit(p){
         if(allowed(p.filename)&&p.body?.size<=12000000)parts.push(p)
         if(!p.filename&&p.mimeType==='text/plain'&&(p.body?.data||p.body?.attachmentId)&&!(p.body.size>12000000))text=p
         for(const child of p.parts||[])visit(child)
       }
       visit(message.payload)
       if(!parts.length&&text)parts.push(text)
       config.partial??={}
       const done=config.partial[m.id]??=[]
       for(const [i,p] of parts.entries()){
         if(done.includes(i))continue
         try{
           const body=p.body.attachmentId?await get(url+'/attachments/'+encodeURIComponent(p.body.attachmentId)):p.body
           await accept(p.filename||'Mail-'+m.id+'.txt',Buffer.from(body.data||'','base64url'),p.body.size)
           done.push(i)
         }catch{failures++}
       }
       if(done.length===parts.length){config.seen[m.id]=true;delete config.partial[m.id]}
       }catch{failures++}
     }
     pageToken=page.nextPageToken
   }while(pageToken)
   if(!failures)config.after=Math.max(config.after,end-300)
 }
 if(failures)throw Error(kind+' · '+failures+' incomplete imports. Retrying on the next poll.')
}
async function poll(kind,config,credentials,save){
 const t=await token({...credentials,grant_type:'refresh_token'})
 await collect(kind,config,async(url,raw)=>{
   const res=await fetch(url,{headers:{Authorization:'Bearer '+t.access_token},redirect:'error',signal:AbortSignal.timeout(30000)})
   if(!res.ok)throw Error('Google returned '+res.status)
   return raw?Buffer.from(await res.arrayBuffer()):res.json()
 },save)
}
module.exports={authorize,folder,poll,collect,allowed,senders,admitted}
