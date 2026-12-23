'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const say=t=>$('inboxStatus').textContent=t
 const entries=new Map()
 let root=null,busy=false,epoch=0,saved=null
 const supported=/\.(?:xlsx|csv|tsv|txt|png|jpe?g|webp|pdf)$/i
 async function directoryStore(method,value){
   return new Promise((resolve,reject)=>{
     const db=indexedDB.open('operator.inbox.v1',1)
     db.onupgradeneeded=()=>db.result.createObjectStore('root')
     db.onerror=()=>reject(db.error)
     db.onsuccess=()=>{
       try{
         const tx=db.result.transaction('root',method==='get'?'readonly':'readwrite')
         const store=tx.objectStore('root')
         const op=method==='put'?store.put(value,'handle'):store[method]('handle')
         tx.oncomplete=()=>{resolve(op.result);db.result.close()}
         tx.onabort=()=>reject(tx.error)
       }catch(e){reject(e)}
     }
   })
 }
 function display(){
   const tray=$('queue');tray.replaceChildren()
   const values=[...entries.values()].reverse().sort((a,b)=>Number(b.state==='Review')-Number(a.state==='Review'))
   $('indicator').textContent=root?'Document inbox · '+root.name+' · '+values.filter(e=>e.state==='Review').length+' for review':'Document inbox · Connect a folder or Drive'
   for(const item of values){
     const el=document.createElement('div'),name=document.createElement('span'),tag=document.createElement('b')
     tag.textContent=item.state;tag.className=item.state==='Review'?'flag':'tag'
     name.textContent=item.name+' · '+item.note
     el.append(tag,name)
     if(item.state==='Review'&&item.handle){
       const button=document.createElement('button')
       button.textContent='Review';button.disabled=busy
       button.onclick=async()=>{
         if(busy||$('open').disabled||document.querySelector('dialog[open]'))return
         const n=epoch
         busy=true;$('open').disabled=true
         try{
           const f=await item.handle.getFile()
           if(n!==epoch||stamp(f)!==item.stamp)throw Error('File changed. Scan again.')
           await window.loadPurchaseFile(f)
         }catch(e){say(e.message)}finally{busy=false;$('open').disabled=false;display()}
       }
       el.append(button)
     }
     tray.append(el)
   }
 }
 const stamp=f=>f.size+'-'+f.lastModified
 const digest=async f=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('')
 async function scan(){
   if(!root||busy||$('open').disabled||document.querySelector('dialog[open]'))return
   const n=epoch,folder=root
   busy=true;$('open').disabled=true;$('poll').disabled=true;$('paste').disabled=true;$('choose').disabled=true
   try{
     if(await folder.queryPermission({mode:'read'})!=='granted')throw Error('Access expired. Reconnect the folder.')
     const live=new Set()
     let processed=0
     for await(const [name,handle] of folder.entries()){
       if(n!==epoch)return
       if(handle.kind!=='file'||!supported.test(name)||/^(?:~\$|\.)/.test(name))continue
       live.add(name)
       const f=await handle.getFile()
       if(!f.size)continue
       const prev=entries.get(name)
       if(!prev||prev.stamp!==stamp(f)){
         entries.set(name,{name,handle,stamp:stamp(f),state:'Settling',note:'Waiting for a stable file.',since:Date.now()})
         continue
       }
       if(prev.state!=='Settling'||Date.now()-prev.since<1200||processed>=8)continue
       processed++
       try{
         if(f.size>12000000)throw Error('Over the 12 MB limit. Split the file.')
         prev.hash=await digest(f)
         if(n!==epoch)return
         const result=await window.loadPurchaseFile(f,$('auto').checked?'auto':'watch')
         Object.assign(prev,result)
       }catch(e){Object.assign(prev,{state:'Review',note:e.message||'Could not read document.'})}
     }
     if(n!==epoch)return
     for(const name of entries.keys())if(!live.has(name))entries.delete(name)
     say('Read only · Last scan '+new Date().toLocaleTimeString()+' · '+entries.size+' files · checks every 8 seconds while this window is running.')
   }catch(e){say(e.message||'Folder unavailable. Check sync and reconnect.')}
   finally{busy=false;$('open').disabled=false;$('poll').disabled=!root;$('paste').disabled=false;$('choose').disabled=false;display()}
 }
 async function connect(dir){
   if(await dir.queryPermission({mode:'read'})!=='granted'&&await dir.requestPermission({mode:'read'})!=='granted')throw Error('Permission was not granted.')
   epoch++;root=dir;entries.clear();saved=dir
   $('auto').checked=false;$('resume').hidden=true;$('stop').disabled=false;$('tray').open=true
   try{await directoryStore('put',dir)}catch{}
   await scan()
 }
 $('choose').onclick=async()=>{
   try{
     if(!window.showDirectoryPicker)throw Error('Use Chrome or Edge on a computer for folder access.')
     const dir=await window.showDirectoryPicker({mode:'read',id:'operator-po-inbox'})
     await connect(dir)
   }catch(e){if(e.name!=='AbortError')say(e.message)}
 }
 $('resume').onclick=async()=>{try{if(saved)await connect(saved)}catch(e){say(e.message)}}
 $('poll').onclick=scan
 $('auto').onchange=()=>{
   if(!root){$('auto').checked=false;say('Choose a dedicated purchase order folder first.');return}
   if($('auto').checked){
     for(const [name,item] of entries)if(item.state==='Review')entries.delete(name)
     say('Approved spreadsheet layouts only. Scans and unrecognized documents wait for review.')
   }else say('Automatic entry is off.')
 }
 $('stop').onclick=async()=>{
   epoch++;root=null;saved=null;entries.clear();$('resume').hidden=true;$('auto').checked=false
   $('poll').disabled=true;$('stop').disabled=true;display()
   try{await directoryStore('delete')}catch{}
   say('Disconnected. No files were changed.')
 }
 $('paste').onclick=()=>$('textDialog').showModal()
 $('dismissText').onclick=()=>$('textDialog').close()
 $('readText').onclick=async()=>{
   const raw=$('poText').value.trim();if(!raw)return
   $('textDialog').close();$('poText').value='';$('open').disabled=true
   try{await window.loadPurchaseFile(new File([raw],'Pasted PO.txt',{type:'text/plain'}))}
   catch(e){say(e.message)}finally{$('open').disabled=false}
 }
 window.intake={
   autoAllowed:()=>!!root&&$('auto').checked,
   recorded(hash){for(const e of entries.values())if(e.hash===hash){e.state='Entered';e.note='Verified in the register.'}display()}
 }
 directoryStore('get').then(handle=>{
   if(handle&&!root){saved=handle;$('resume').hidden=false;$('resume').textContent='Resume '+handle.name;$('indicator').textContent='Document inbox · Resume '+handle.name}
 }).catch(()=>{})
 setInterval(scan,8000)
})()
