const {app,BrowserWindow,ipcMain,shell,dialog,safeStorage,Notification}=require('electron')
const fs=require('fs'),path=require('path'),{Desk,fields}=require('./engine.cjs'),g=require('./google.cjs')
const test=process.argv.includes('--fixture')
const learning=require('./learning.cjs')
const supervision=require('./supervision.cjs')
const alerts=require('./alerts.cjs')
const pilotId=process.argv.find(a=>/^--pilot-id=[a-f0-9]{32}$/.test(a))
const restart=test&&pilotId&&process.argv.includes('--stage=restart')
if(test){
 const dir=pilotId?path.join(app.getPath('temp'),'manufacturing-test-'+pilotId.slice(11)):fs.mkdtempSync(path.join(app.getPath('temp'),'manufacturing-test-'))
 if(pilotId&&!restart)fs.mkdirSync(dir)
 if(restart&&!fs.existsSync(path.join(dir,'baseline.json')))throw Error('Missing test baseline')
 app.setPath('userData',dir)
}
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 const base=app.getPath('userData'),desk=new Desk(path.join(base,'Operator')),s=desk.s
 const ui=new BrowserWindow({width:1430,height:940,show:!test,webPreferences:{preload:path.join(__dirname,'bridge.js'),contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}})
 ui.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 ui.webContents.on('will-navigate',e=>e.preventDefault())
 ui.webContents.on('did-start-navigation',(_e,details,inPlace,main)=>{
   if((details?.isMainFrame??main)&&!(details?.isSameDocument??inPlace))desk.recover()
 })
 const stamps=new Map(),errors={},inflight=new Set()
 function scan(){
   try{
     for(const d of fs.readdirSync(s.root,{withFileTypes:true})){
     if(!d.isFile()||!g.allowed(d.name)||/^[.~]/.test(d.name))continue
       const file=path.join(s.root,d.name),stat=fs.statSync(file),stamp=stat.size+'-'+stat.mtimeMs
     if(!stat.size||stat.size>12000000)continue
       const last=stamps.get(file)
       if(last===stamp){const buf=fs.readFileSync(file);if(buf.length===stat.size){desk.ingest(d.name,buf);stamps.set(file,'done'+stamp)}}
       else if(last!=='done'+stamp)stamps.set(file,stamp)
     }
     delete errors.Folder
   }catch{errors.Folder='Folder unavailable. Check sync or choose another.'}
   const now=Date.now(),pending=[]
   for(const j of s.jobs)for(const a of alerts.due(j,now)){
     alerts.update(j,a.id,'sent',now)
     pending.push({...a,name:j.name})
   }
   if(pending.length){
     desk.persist()
     pending.sort((a,b)=>a.rank-b.rank)
     const first=pending[0]
     const body=first.body+' · '+first.name+(pending.length>1?' · '+(pending.length-1)+' more':'')
     if(!test&&Notification.isSupported())new Notification({title:'Operator Desk',body}).show()
   }
 }
 async function sync(){
   await Promise.all(['Drive','Gmail'].map(async kind=>{
     const cfg=s[kind]
     if(!cfg||inflight.has(kind))return
     inflight.add(kind)
     try{
       const location=kind==='Drive'?g.folder(cfg.link):cfg.email.toLowerCase()
       await g.poll(kind,cfg,JSON.parse(safeStorage.decryptString(Buffer.from(cfg.secret,'base64'))),(n,b)=>{if(s[kind]===cfg)desk.ingest(n,b,kind,location)})
       if(s[kind]===cfg){cfg.lastSuccess=Date.now();delete errors[kind]}
     }catch(e){if(s[kind]===cfg)errors[kind]=e.message}
     finally{inflight.delete(kind);if(s[kind]===cfg)desk.persist()}
   }))
 }
 const clean=()=>({polling:[...inflight],lastSync:{Drive:s.Drive?.lastSuccess,Gmail:s.Gmail?.lastSuccess},alerts:alerts.list(s.jobs),root:s.root,since:s.firstLesson||Date.now(),auto:s.auto,errors,Drive:s.Drive?.link,Gmail:s.Gmail?.email,senders:s.Gmail?.senders||[],lessons:s.lessons,fields,jobs:s.jobs,log:s.log.slice(-15)})
 let transfer
 const billReader=require("./scan.cjs").makeReader()
 ipcMain.handle('operator',async(e,cmd,p={})=>{
   if(e.senderFrame!==ui.webContents.mainFrame)throw Error('Untrusted frame')
   if(cmd==='scanStatus')return billReader.status()
   if(cmd==='scanBill'&&!test)return billReader.start(async()=>{
     const r=await dialog.showOpenDialog(ui,{title:'Read a supplier bill locally',properties:['openFile'],filters:[{name:'PDF document',extensions:['pdf']}]})
     return r.canceled?null:r.filePaths[0]
   })
   if(cmd==='draftList')return test?{items:[],pending:0}:require('./vision.cjs').list()
   if(cmd==='draftPreview'&&!test)return require('./vision.cjs').open(p.id)
   const j=s.jobs.find(x=>x.digest===p.digest)
   if(test&&cmd==='stockTrial'){
     fs.writeFileSync(path.join(s.root,'issue.csv'),'Part,Description,Unit,Ticket,Warehouse,Direction,Quantity\nPART-1,Bolt 1,PCS,ISS-1,North,OUT,90')
     return true
   }
   if(test&&cmd==='photoTrial'){
     fs.writeFileSync(path.join(s.root,'photos.xlsx'),Buffer.from(p.bytes))
     return true
   }
   if(test&&cmd==='documentTrial'){
     const printer=new BrowserWindow({show:false,webPreferences:{sandbox:true,nodeIntegration:false}})
     try{
       const html='<style>body{font:16px/2 Arial}td{width:180px}</style>PO No: TR-989<br>PO Date: 23/12/2026<br>Buyer: Cedar<table><tr><td>SKU</td><td>Description</td><td>Quantity</td></tr>'+Array.from({length:12},(_,i)=>'<tr><td>CAT-'+(100+i)+'</td><td>Spare '+i+'</td><td>'+(10+i)+'</td></tr>').join('')+'</table>'
       await printer.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html))
       fs.writeFileSync(path.join(s.root,'twelve.pdf'),await printer.webContents.printToPDF({pageSize:'A4'}))
     }finally{printer.destroy()}
     fs.writeFileSync(path.join(s.root,'scan.png'),Buffer.from(p.png,'base64'))
     fs.writeFileSync(path.join(s.root,'order.txt'),'PO No: TR-988\nPO Date: 22/12/2026\nBuyer: Cedar\nFactory: Mill 4\nProject: Home\nType: Repeat\nMilestones: Inline|Final|OCA\nSKU|Quantity\nSKU-001|20\nSKU-002|7')
     return true
   }
   if(test&&['billText','billBatch'].includes(cmd)){
     if(cmd==='billText')fs.writeFileSync(path.join(s.root,'bill.txt'),'Supplier: Demo Mill\nInvoice No: 00052\nInvoice Date: 22/12/2026\nGrand Total: INR 1,23,450.75\nCurrency: INR')
     else fs.writeFileSync(path.join(s.root,'invoices.csv'),'Supplier,Invoice Number,Invoice Date,Grand Total,Currency\nDemo Mill,00052,2026-12-22,123450.75,INR\nOther Mill,00052,2026-12-22,900,INR')
     return true
   }
   if(test&&['sequence1','sequence2'].includes(cmd)){
     const n=cmd.at(-1)
     fs.writeFileSync(path.join(s.root,cmd+'.csv'),'Part,Description,Unit,Ticket,Warehouse,Direction,Quantity\nPART-'+n+',Bolt '+n+',PCS,REC-'+n+',North,IN,9')
     return true
   }
   if(test&&cmd==='newRoute'){
     const next=fs.readFileSync(path.join(__dirname,'example.csv'),'utf8').replaceAll('Demo watcher','Backup watcher').replaceAll('Demo supervisor','Other supervisor').replaceAll('TR-814','TR-819')
     fs.writeFileSync(path.join(s.root,'route.csv'),next)
     return true
   }
   if(test&&cmd==='week'){
     const lesson=Object.values(s.lessons)[0]
     s.firstLesson-=supervision.week
     for(const k of Object.keys(lesson.verifiedRoutes))lesson.verifiedRoutes[k]-=supervision.week
     s.auto=true
     const [head,...lines]=fs.readFileSync(path.join(__dirname,'example.csv'),'utf8').trim().split(/\r?\n/)
     const order=lines.join('\n').replaceAll('Demo watcher','Backup watcher')
     fs.writeFileSync(path.join(s.root,'mixed.csv'),[head,order.replaceAll('TR-814','TR-817').replaceAll('Demo supervisor','Other supervisor'),order.replaceAll('TR-814','TR-818')].join('\n'))
     return true
   }
   if(test&&['second','third'].includes(cmd)){
     const next=fs.readFileSync(path.join(__dirname,'example.csv'),'utf8').replaceAll('TR-814',cmd==='second'?'TR-815':'TR-816')
     fs.writeFileSync(path.join(s.root,cmd+'.csv'),next)
     return true
   }
   if(cmd==='state')return clean()
   if(cmd==='import'){
     const bytes=Buffer.from(p.bytes)
     if(!bytes.length||bytes.length>12000000||!g.allowed(p.name)||path.basename(p.name)!==p.name)throw Error('Choose a supported document up to 12 MB.')
     const prior=s.jobs.find(x=>x.digest===require('./engine.cjs').hash(bytes))
     if(!prior)desk.ingest(p.name,bytes,'Manual')
     return {duplicate:!!prior,digest:(prior||s.jobs[0]).digest}
   }
   if(cmd==='alert'&&j&&['ack','snooze','restore'].includes(p.action)){
     const body=alerts.update(j,p.id,p.action)
     s.log.push({time:Date.now(),name:j.name,cmd,status:p.action+' · '+body})
     desk.persist();return clean()
   }
   if(cmd==='handoff'){
     if(j?.source==='Practice')throw Error('Use an authorized inbox job for browser transfer.')
     const {draft,offer}=require('./handoff.cjs')
     const data=draft(j,p.index,p.url)
     transfer?.close()
     transfer=await offer(data)
     s.log.push({time:Date.now(),name:j.name,status:'Browser draft offered · '+data.kind,cmd})
     desk.persist()
     return transfer.code
   }
   if(cmd==='browser'){
     const url=new URL(p.value)
     if(url.protocol!=='https:'||url.username||url.password)throw Error('Choose an HTTPS test page')
     await shell.openExternal(url.href)
   }else if(cmd==='extension')await shell.openPath(path.join(__dirname,'extension'))
   else if(cmd==='folder'){
     const r=await dialog.showOpenDialog(ui,{properties:['openDirectory','createDirectory']})
     if(!r.canceled){s.root=r.filePaths[0];stamps.clear();s.auto=false;scan()}
   }else if(cmd==='open')await shell.openPath(s.root)
   else if(cmd==='connect'){
     const k=p.kind
     if(!['Drive','Gmail'].includes(k))throw Error('Unknown source')
     const senders=k==='Gmail'?g.senders(p.senders):[]
     if(k==='Drive')g.folder(p.value)
     else if(!/^[^@\s]+@[^@\s]+$/.test(p.value))throw Error('Enter a dedicated Gmail address.')
     if(!safeStorage.isEncryptionAvailable())throw Error('Windows credential encryption unavailable')
     const file=path.join(__dirname,'google-desktop.json')
     let selected=file
     if(!fs.existsSync(file)){
       const r=await dialog.showOpenDialog(ui,{title:'Choose Google Desktop OAuth client JSON',filters:[{name:'Desktop client',extensions:['json']}]})
       if(r.canceled)return clean()
       selected=r.filePaths[0]
     }
     const {client_id,client_secret}=JSON.parse(fs.readFileSync(selected)).installed
     const grant=await g.authorize(k,{client_id,client_secret},url=>shell.openExternal(url))
     s[k]={secret:safeStorage.encryptString(JSON.stringify(grant)).toString('base64'),link:p.value,email:p.value,senders,seen:{},after:Math.floor(Date.now()/1000)}
     sync()
   }else if(cmd==='disconnect'&&['Drive','Gmail'].includes(p.kind)){delete s[p.kind];delete errors[p.kind]}
   else if(cmd==='auto')s.auto=!!p.enabled
   else if(cmd==='sample')desk.ingest('Training order.csv',fs.readFileSync(path.join(__dirname,'example.csv')),'Practice')
   else if(cmd==='picture'&&j){
     const pic=j.pictures?.find(x=>x.name===p.name&&x.type)
     if(!pic||!/^picture-[a-f0-9]{64}$/.test(pic.name))throw Error('Original picture unavailable')
     const bytes=fs.readFileSync(path.join(desk.dir,pic.name))
     if('picture-'+require('./engine.cjs').hash(bytes)!==pic.name)throw Error('Original picture changed')
     const ext=pic.type==='image/png'?'png':'jpg'
     const filename='row-'+pic.row+'-'+pic.name.slice(8,20)+'.'+ext
     const result=test?{filePath:path.join(base,filename)}:await dialog.showSaveDialog(ui,{defaultPath:filename,filters:[{name:'Original product photo',extensions:[ext]}]})
     if(result.canceled)return false
     if(path.extname(result.filePath).toLowerCase()!=='.'+ext)throw Error('Keep the original image extension')
     fs.writeFileSync(result.filePath,bytes,{flag:'wx'})
     if(test&&!bytes.equals(fs.readFileSync(result.filePath)))throw Error('Image export mismatch')
     return true
   }
   else if(cmd==='file'&&j)return fs.readFileSync(path.join(desk.dir,j.digest))
   else if(cmd==='parsed'&&j&&j.status==='New'){
     for(const pic of p.pictures||[]){
       const bytes=Buffer.from(pic.bytes)
       if('picture-'+require('./engine.cjs').hash(bytes)!==pic.name)throw Error('Invalid photo reference')
       fs.writeFileSync(path.join(desk.dir,pic.name),bytes)
       delete pic.bytes
     }
     j.table=p.table;j.raw=p.raw;j.pictures=p.pictures;j.status='Review';j.reason=p.reason||'Teach this layout'
     j.notes=p.notes
     j.layout=JSON.stringify([j.scope||j.digest,Object.keys(j.table?.[0]||{}).sort()])
     const lesson=s.lessons[j.layout]
     if(lesson&&j.table?.length&&/\.(csv|tsv|xlsx)$/i.test(j.name)){
       const rows=map(j.table,lesson.pairs)
       j.holds=supervision.reasons(s,j,lesson,rows)
       j.trusted=true
       const proposal=learning.apply(j.layout,j.source,rows,s.rules)
       j.suggestions=proposal.suggestions
       desk.program(j,lesson.kind,proposal.mapped)
     }else if(p.order&&j.table?.length){
       j.kind='PO'
       j.notes.push('Verify every product and quantity. Choose the combined routine if products or service requests must also be created.')
     }else if(p.bill&&j.table?.length){
       j.notes.push('Check supplier, invoice number, date, total and currency against the original.')
       desk.program(j,'Bill',map(j.table,p.bill))
     }
   }else if(cmd==='correctStock'&&j)desk.correctStock(j,p.key,String(p.amount).trim())
   else if(cmd==='resume'&&j)desk.resume(j)
   else if(cmd==='approve'&&j&&j.status==='Review'&&!j.recovering){
     require('./engine.cjs').sequence(p.kind)
     if(!Array.isArray(p.rows)||!p.rows.length)throw Error('Provide at least one entry')
     if(j.done.length&&JSON.stringify(j.rows)!==JSON.stringify(p.rows))throw Error('Partially saved. Reconcile existing records before changing the order.')
     if(j.done.length)j.done=[]
     const before=j.rows||map(j.table,p.pairs)
     if(p.train&&(p.kind!=='Order'||!j.table.length||new Set(p.rows.map(r=>r.po)).size!==1))throw Error('Teach one complete order at a time.')
     j.layout??=JSON.stringify([j.scope||j.digest,Object.keys(j.table?.[0]||{}).sort()])
     j.pendingRules=p.train?learning.train(j.layout,j.source,map(j.table,p.pairs),p.rows):null
     if(JSON.stringify(before)!==JSON.stringify(p.rows))s.log.push({time:Date.now(),cmd:'Correction',name:j.name,status:'Reviewed',before,after:p.rows})
     j.trusted=false;desk.program(j,p.kind,p.rows,true)
     if((j.status==='Ready'||j.status==='Grouped'&&s.jobs.filter(x=>x.parent===j.digest).every(x=>x.status==='Ready'))&&j.table?.length&&/\.(csv|tsv|xlsx)$/i.test(j.fileName||j.name)&&(p.train||p.remember&&JSON.stringify(map(j.table,p.pairs))===JSON.stringify(p.rows))){
       for(const item of j.status==='Grouped'?s.jobs.filter(x=>x.parent===j.digest):[j])item.pendingLesson={key:j.layout,pairs:p.pairs}
     }
   }else if(cmd==='start'&&j)desk.start(j)
   else if(cmd==='intent'&&j){
     desk.validate(j,p)
     if(!j.intent)j.intent=p.key
     else if(j.intent!==p.key&&!j.verified?.includes(p.key))throw Error('Unresolved earlier write')
   }
   else if(cmd==='step'&&j&&j.status==='Running'){
     desk.validate(j,p)
     if(j.intent!==p.key&&!j.verified?.includes(p.key))throw Error('Missing intent')
     if(p.error&&p.rejectedStock)desk.rejectStock(j,p.key)
     else if(p.error)desk.hold(j,p.error)
     else{if(j.intent===p.key)delete j.intent
       j.done.push(p.key);if(j.done.length===j.ops.length){
       j.status='Done';delete j.attempt;delete j.verified
       supervision.remember(s,j)
       if(j.pendingRules){s.rules={...s.rules,...j.pendingRules};j.pendingRules=null}
     }}
   }else throw Error('Job changed. Refresh before retrying.')
   if(j&&cmd!=='file')s.log.push({time:Date.now(),cmd,name:j.name,status:j.status})
   desk.persist();return clean()
 })
 function map(table,pairs){return table.map(row=>Object.fromEntries(Object.entries(pairs).map(([k,col])=>[k,String(row[col]||'')])))}
 ui.loadFile('index.html')
 setInterval(scan,test?250:4000);scan()
 if(!test){sync();setInterval(sync,60000)}
 if(test){
   fs.copyFileSync(path.join(__dirname,'example.csv'),path.join(s.root,'arrival.csv'))
   ui.webContents.on('console-message',(_e,d)=>fs.appendFileSync(path.join(__dirname,'test.log'),d.message+'\n'))
   ui.webContents.once('did-finish-load',async()=>{
     const file=path.join(__dirname,'test-result.json')
     try{
       const baseline=path.join(base,'baseline.json')
       const snapshot=async()=>({
         register:await ui.webContents.executeJavaScript(`Array.from(frame().getElementById('records').children,b=>{
           b.click()
           const values=Array.from(frame().forms[0].elements).filter(el=>el.name).map(el=>[el.name,el.value])
           return JSON.stringify([b.textContent,values])
         }).sort()`),
         jobs:s.jobs.map(j=>[j.digest,j.status,j.done,j.notifications&&Object.keys(j.notifications).filter(k=>j.notifications[k].ack)]),
         lessons:s.lessons,rules:s.rules
       })
       if(restart){
         await new Promise(resolve=>setTimeout(resolve,2600))
         const prior=JSON.parse(fs.readFileSync(baseline)),actual=await snapshot()
         require('node:assert/strict').deepEqual(JSON.parse(JSON.stringify(actual)),prior)
         if(!prior.register.some(v=>v.includes('TR-818'))||!prior.register.some(v=>v.includes('REC-2')))throw Error('Missing expected practice data')
         const report=JSON.parse(fs.readFileSync(file))
         report.restart={records:prior.register.length,jobs:prior.jobs.length,layouts:Object.keys(prior.lessons).length,unchanged:true}
         fs.writeFileSync(file,JSON.stringify(report));app.quit();return
       }
       const r=await ui.webContents.executeJavaScript('fixture()')
       await new Promise(resolve=>{ui.webContents.once('did-finish-load',resolve);ui.reload()})
       r.recovery=await ui.webContents.executeJavaScript('verifyReload()')
       r.mixed=await ui.webContents.executeJavaScript('verifyWeek()')
       r.alerts=await ui.webContents.executeJavaScript('verifyAlerts()')
       r.sequence=await ui.webContents.executeJavaScript('verifySequence()')
       r.stock=await ui.webContents.executeJavaScript('verifyStock()')
       r.bills=await ui.webContents.executeJavaScript('verifyBills()')
       r.documents=await ui.webContents.executeJavaScript('verifyDocuments()')
       r.isolation=await ui.webContents.executeJavaScript('verifyIsolation()')
       r.photo=await ui.webContents.executeJavaScript('verifyPhoto()')
       r.ui=await ui.webContents.executeJavaScript('verifyImport()')
       scan()
       if(pilotId)fs.writeFileSync(baseline,JSON.stringify(await snapshot()))
       fs.writeFileSync(file,JSON.stringify(r));app.quit()
     }catch(e){fs.writeFileSync(file,String(e));app.exit(1)}
   })
   setTimeout(()=>app.exit(2),80000)
 }
})
app.on('window-all-closed',()=>app.quit())
