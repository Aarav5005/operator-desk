const {app,BrowserWindow,session}=require('electron'),fs=require('fs'),path=require('path'),os=require('os')
const trial=fs.mkdtempSync(path.join(os.tmpdir(),'desk-bill-'))
app.setPath('userData',trial)
const check=process.argv.includes('--check')
const invoice=process.argv.find(x=>x.startsWith('--pdf='))?.slice(6)
const vision=process.argv.find(x=>x.startsWith('--vision='))?.slice(9)
let win
app.whenReady().then(async()=>{
 const src=path.join(os.homedir(),'asports-billing'),ext=path.join(__dirname,'../Phase5/extension')
 for(const file of ['renderer/bill.html','scripts/bill.js','styles/global.css','styles/invoice.css']){
  const dest=path.join(trial,file);fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.copyFileSync(path.join(src,file),dest)
 }
 for(const f of ['observer.js','plans.js','documents.js'])fs.copyFileSync(path.join(ext,f),path.join(trial,f))
 const entry=fs.readFileSync(path.join(ext,'entry.js'),'utf8')
 fs.writeFileSync(path.join(trial,'signature.js'),entry.slice(entry.indexOf('function signature('),entry.indexOf('async function matchFields')))
 for(const f of ['trial.html','trial.js'])fs.copyFileSync(path.join(__dirname,f),path.join(trial,f))
 if(invoice||vision){
   if(invoice){
   if(!invoice.toLowerCase().endsWith('.pdf')||fs.statSync(invoice).size>12000000)throw Error('Expected PDF up to 12 MB')
   fs.mkdirSync(path.join(trial,'lib'))
   for(const f of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync(path.join(ext,'lib',f),path.join(trial,'lib',f))
   }
   fs.copyFileSync(path.join(__dirname,'pdf-trial.js'),path.join(trial,'trial.js'))
 }
 session.defaultSession.webRequest.onBeforeRequest((req,cb)=>cb({cancel:!req.url.startsWith('file:')&&!req.url.startsWith('data:')}))
 win=new BrowserWindow({title:'Operator Desk | Asports Zone practice',show:false,width:1450,height:960,autoHideMenuBar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 await win.loadFile(path.join(trial,'trial.html'))
 if(!check){win.maximize();win.show();win.focus()}
 try{
 if(vision){
   const input=JSON.parse(fs.readFileSync(vision,'utf8'))
   const r=await win.webContents.executeJavaScript('fillDraft('+JSON.stringify(input)+',true)')
   fs.writeFileSync(vision+'.result.json',JSON.stringify(r,null,2))
   if(check)app.quit()
   return
 }
 const result=await win.webContents.executeJavaScript(invoice?'runPDF("'+fs.readFileSync(invoice).toString('base64')+'")':check?'testTrial()':'ready')
 fs.writeFileSync(path.join(__dirname,invoice?'pdf-result.json':check?'check.json':'opened.json'),JSON.stringify(result,null,2))
 if(check)app.quit()
 }catch(e){fs.writeFileSync(path.join(__dirname,'failure.txt'),String(e));app.exit(1)}
})
app.on('window-all-closed',()=>app.quit())
