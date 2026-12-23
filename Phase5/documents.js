'use strict'
window.Documents=(()=>{
 const error=m=>{throw Error(m)}
 const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
 const names={
  'Bill number':['bill no','bill number','invoice no','inv no','invoice number','tax invoice no','invoice','bill','invoice id'],
  'Bill date':['invoice date','bill date','inv date'],
  'PO number':['po','purchase order number','purchase order no','po number','po no','order no','p o no','purchase order'],
  'PO date':['po date','purchase order date','order date'],
  'GRN number':['grn','grn no','grn number','goods receipt no','goods received note no','goods receipt note number'],
  'GRN date':['grn date','received date','receipt date'],
  'Supplier':['supplier','supplier name','vendor','vendor name','seller','seller name','from'],
  'Buyer':['buyer','buyer name','customer','customer name','bill to'],
  'Total':['grand total','invoice total','net total','total amount','amount payable','amount due','total','bill amount','net payable'],
  'Quantity':['qty','quantity','received qty','qty received','units','received quantity'],
  'SKU':['sku','product code','item code','material code','part no'],
  'Price':['unit price','rate','unit rate','price'],
  'Description':['item description','description','item name','product name','material','item','particulars'],
  'GSTIN':['gstin','gst no','gst number','gstin uin'],
  'Delivery date':['delivery date','expected delivery','delivery due'],
  'Due date':['due date','payment due','payment due date']
 }
 const norm=s=>clean(s.toLowerCase().replace(/[^a-z0-9]+/g,' '))
 const aliases=new Map(Object.entries(names).flatMap(([k,list])=>list.map(s=>[s,k])))
 const key=k=>aliases.get(norm(k))||clean(k).replace(/[:=]$/,'').trim()
 const numeric=/^(Total|Price|Quantity|Taxable value|Amount|Tax|CGST|SGST|IGST|Discount)$/i
 function format(k,v,notes){
   if(/date$/i.test(k)){
     const m=/^(\d{1,2})[-/.](\d{1,2}|[a-z]{3,9})[-/.](\d{4})$/i.exec(v.replace(/ +/g,'-'))
     if(m){
       const mo=Number(m[2])||('jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].toLowerCase().slice(0,3))+1)
       const iso=m[3]+'-'+String(mo).padStart(2,'0')+'-'+m[1].padStart(2,'0')
       if(Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso){
         notes.add('Dates use day/month/year. Check the converted dates.');return iso
       }
     }
   }
   if(numeric.test(k)){
     const n=v.replace(/^(?:₹|INR|Rs\.?)\s*/i,'')
     if(/^-?(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(n))return n.replaceAll(',','')
   }
   return v
 }
 function csv(text,sep){
   const data=[];let row=[],cell='',quote=false
   for(let i=0;i<text.length;i++){
     const c=text[i]
     if(c==='"'&&quote&&text[i+1]==='"'){cell+='"';i++}
     else if(c==='"')quote=!quote
     else if(!quote&&c===sep){row.push(clean(cell));cell=''}
     else if(!quote&&c==='\n'){row.push(clean(cell));data.push(row);row=[];cell=''}
     else cell+=c
   }
   if(quote)error('Unclosed quote in CSV.')
   row.push(clean(cell));data.push(row)
   return data
 }
 function interpret(data,notes=new Set()){
   const lines=data.map(a=>a.map(clean)).filter(a=>a.some(Boolean))
   if(lines.length>2000)error('Open one document at a time.')
   const raw=lines.map(a=>a.join('  |  ')).join('\n')
   const found=new Map(),conflicts=new Set()
   let header=null,index=0,skipped=0,table=false
   function put(label,value,group=''){
     const k=key(label),v=clean(value)
     if(!k||!v||k.length+group.length>60||v.length>240||/[=]/.test(k)||Plans.bad.test(k)||!/\p{L}/u.test(k)){skipped++;return}
     const name=group+k,val=format(k,v,notes)
     if(found.has(name)&&found.get(name)!==val){conflicts.add(name);found.delete(name);return}
     if(!conflicts.has(name))found.set(name,val)
   }
   const first=lines[0]?.map(key)||[]
   const columnExport=first.length>=3&&first.some(k=>['PO number','Bill number','GRN number'].includes(k))&&first.some(k=>['Supplier','Buyer','Total','Bill date','PO date','GRN date'].includes(k))&&!first.includes('Quantity')
   if(columnExport){
     if(lines.length!==2||lines[1].length!==first.length)error('Open one document row at a time with the column headings.')
     lines[1].forEach((v,i)=>{if(v)put(first[i],v)})
   }
   for(let cols of columnExport?[]:lines){
     if(cols.length===1&&cols[0].includes('|')&&!/^milestones\s*[:=]/i.test(cols[0]))cols=cols[0].split('|').map(clean)
     while(cols.length&&!cols[cols.length-1])cols.pop()
     const labels=cols.map(key)
     if(cols.length>=2&&labels.includes('Quantity')&&labels.some(x=>x==='SKU'||x==='Description')&&!cols.some(x=>/\d/.test(x))){
       header=labels;table=true;continue
     }
     if(header&&cols.length===header.length&&cols[header.indexOf('Quantity')]&&/^\d/.test(cols[header.indexOf('Quantity')])&&labels[0]!=='Total'){
       index++
       cols.forEach((v,i)=>{if(header[i]&&v)put(header[i],v,/^(Supplier|Buyer|Bill number|PO number|GRN number|Bill date|GRN date|PO date|Total|GSTIN)$/.test(header[i])?'':'Item '+index+' / ')})
       continue
     }
     header=null
     if(cols.length>=2&&cols.length%2===0&&cols.every((v,i)=>i%2||(!/[:=].+\S/.test(v)&&/\p{L}/u.test(v)))){
       for(let j=0;j<cols.length;j+=2)put(cols[j],cols[j+1])
       continue
     }
     for(const part of cols){
       const m=/^(.{1,60}?)\s*[:=]\s*(.+)$/.exec(part)||/^((?:tax )?invoice (?:no\.?|number|date)|bill (?:no\.?|date)|(?:po|grn) (?:no\.?|number|date)|purchase order (?:no\.?|number|date)|grand total|supplier|vendor|gstin|quantity|qty|sku|total|due date|date)\s+#?\s*(.+)$/i.exec(part)
       if(m&&m[2])put(m[1],m[2])
       else if(!/^(?:tax invoice|bill|invoice|purchase order|goods recei(?:ved|pt) note|grn)$/i.test(part))skipped++
     }
   }
   if([...conflicts].some(k=>['Bill number','PO number','GRN number'].includes(k)))error('Multiple document references detected. Split the documents and check each reference.')
   const kind=found.has('GRN number')?'GRN':found.has('Bill number')?'Bill':found.has('PO number')?'PO':'Other'
   if(kind!=='Other'&&found.has('Date')&&!found.has(kind+' date')){
     found.set(kind+' date',found.get('Date'));found.delete('Date')
     notes.add('Check that Date is the document date.')
   }
   if(conflicts.size)notes.add('Conflicting values omitted for '+[...conflicts].join(', ')+'.')
   if(skipped)notes.add('Some text was not mapped. Compare with the original.')
   if(table&&!index)notes.add('Item columns were unclear. Enter line items manually.')
   if(index)notes.add(index+' item row'+(index===1?'':'s')+' detected. Check the item count.')
   if(!found.size)notes.add('No clear fields found. Copy the values you need from the text.')
   let orderRows
   if(kind==='PO'&&index){
     const shared=new Map(),items=Array.from({length:index},()=>new Map()),columns=new Set()
     for(const [name,value] of found){
       const part=/^Item (\d+) \/ (.+)$/.exec(name)
       if(!part){shared.set(name,value);continue}
       const item=items[Number(part[1])-1]
       if(!item)error('Unexpected item numbering. Check the original.')
       columns.add(part[2]);item.set(part[2],value)
     }
     if([...columns].some(k=>shared.has(k)))error('Conflicting header and line fields. Check the original.')
     orderRows=items.map(item=>Object.fromEntries([...shared,...[...columns].map(k=>[k,item.get(k)||''])]))
   }
   if(!orderRows&&found.size>32)error('Over 32 values. Split the document manually before training.')
   return {kind,orderRows,source:[...found].map(([k,v])=>k+' = '+v).join('\n'),raw,notes:[...notes],items:index}
 }
 function office(bytes,docx,notes){
   let total=0
   const files=fflate.unzipSync(bytes,{filter:e=>{
     if(!/^(word\/document|xl\/(?:workbook|worksheets\/sheet\d+|sharedStrings|styles))\.xml$/.test(e.name))return false
     if((total+=e.originalSize)>16000000)error('Office document too large.')
     return true
   }})
   const xml=path=>{
     if(!files[path])error('Unsupported Office document layout.')
     const x=new DOMParser().parseFromString(fflate.strFromU8(files[path]),'application/xml')
     if(x.querySelector('parsererror')||x.doctype)error('Invalid Office document.')
     return x
   }
   const all=(x,n)=>Array.from(x.getElementsByTagNameNS('*',n))
   const text=x=>all(x,'t').map(n=>n.textContent).join('')
   if(docx){
     const body=all(xml('word/document.xml'),'body')[0]
     return [...body.children].flatMap(n=>n.localName==='p'?[[text(n)]]:all(n,'tr').map(row=>all(row,'tc').map(text)))
   }
   const sheets=Object.keys(files).filter(x=>x.includes('/worksheets/'))
   if(sheets.length!==1)error('Export a single worksheet to CSV or XLSX first.')
   const strings=files['xl/sharedStrings.xml']?all(xml('xl/sharedStrings.xml'),'si').map(text):[]
   const styles=files['xl/styles.xml']?all(xml('xl/styles.xml'),'cellXfs')[0]?.children:null
   const epoch1904=files['xl/workbook.xml']&&['1','true'].includes(all(xml('xl/workbook.xml'),'workbookPr')[0]?.getAttribute('date1904'))
   return all(xml(sheets[0]),'row').map((r,index)=>{
     const row=[]
     row.rowNumber=Number(r.getAttribute('r'))||index+1
     for(const c of all(r,'c')){
       if(all(c,'f').length)error('Formula cells require a values-only export.')
       const t=c.getAttribute('t'),v=all(c,'v')[0]?.textContent||'',col=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
       const i=col?[...col].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)-1:row.length
       if(i>80)error('Use a smaller worksheet.')
       const style=Number(styles?.[+c.getAttribute('s')]?.getAttribute('numFmtId'))
       while(row.length<i)row.push('')
       if(t==='e')error('Excel error in '+c.getAttribute('r')+'. Check the source file.')
       row[i]=t==='s'?strings[+v]:t==='inlineStr'?text(c):v
       if(style>=14&&style<=22&&v&&(!t||t==='n')){
         const n=Number(v)
         if(!Number.isInteger(n)||n<0||n>2957000||(!epoch1904&&n===60)||(style>=18&&style<=21))error('Check the Excel date or time at '+c.getAttribute('r')+'.')
         row[i]=new Date(Date.UTC(epoch1904?1904:1899,epoch1904?0:11,epoch1904?1:30)+86400000*(n+(!epoch1904&&n<60?1:0))).toISOString().slice(0,10)
       }
     }
     return row
   })
 }
 function pdfRows(items){
   const lines=[]
   for(const item of items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
     const x=item.transform[4],y=item.transform[5]
     let line=lines.at(-1)
     if(!line||Math.abs(line.y-y)>3){line={y,cells:[]};lines.push(line)}
     line.cells.push({x,end:x+item.width,h:item.height,str:item.str})
   }
   return lines.map(line=>{
     let last=null,out=[]
     for(const c of line.cells.sort((a,b)=>a.x-b.x)){
       if(!last||c.x-last.end>Math.max(9,c.h*1.15))out.push(c.str)
       else out[out.length-1]+=(c.x-last.end>1.5?' ':'')+c.str
       last=c
     }
     return out
   })
 }
 async function read(file,status,grid=false){
   if(!file.size||file.size>12000000)error('Choose a file between 1 byte and 12 MB.')
   const bytes=new Uint8Array(await file.arrayBuffer()),ext=file.name.split('.').pop().toLowerCase(),notes=new Set()
   let worker,offline
   const ocr=async image=>{
     if(!window.Tesseract)error('Use the document-entry lab for OCR on scanned pages. This register reads text PDFs.')
     status('Reading the scan on this computer…')
     notes.add('English OCR was used. Verify every number against the original.')
     const base=new URL('lib/',location.href).href
     if(!worker){
       offline=window.offlineOCR?.()
       worker=await Tesseract.createWorker(offline?.lang||'eng',1,{workerPath:offline?.workerPath||base+'worker.min.js',workerBlobURL:false,corePath:offline?.corePath||base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),cacheMethod:'none',errorHandler:()=>{}})
     }
     const data=(await worker.recognize(image)).data
     return data.text.split(/\r?\n/).map(x=>[x])
   }
   try{
     if(['png','jpeg','jpg','webp'].includes(ext)){
       const image=await createImageBitmap(file)
       if(image.width*image.height>22000000){image.close();error('Choose a smaller image.')}
       const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
       canvas.getContext('2d').drawImage(image,0,0);image.close()
       const lines=await ocr(canvas)
       return grid?lines:interpret(lines,notes)
     }
     if(ext==='pdf'){
       const pdf=await import(window.localPdf?.main||'./lib/pdf.min.mjs')
       pdf.GlobalWorkerOptions.workerSrc=window.localPdf?.worker||new URL('lib/pdf.worker.min.mjs',location.href).href
       const task=pdf.getDocument({data:bytes,isEvalSupported:false,useWasm:false,enableXfa:false,disableFontFace:true,useSystemFonts:true,maxImageSize:16000000})
       task.onPassword=()=>{task.destroy()}
       try{
         const doc=await task.promise,out=[]
         if(doc.numPages>10)error('Open a single document with up to 10 pages.')
         for(let i=1;i<=doc.numPages;i++){
           status('Reading page '+i+' of '+doc.numPages+'…')
           const page=await doc.getPage(i),rows=pdfRows((await page.getTextContent()).items)
           if(rows.flat().join('').length>=15)out.push(...rows)
           else{
             const size=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(3,2400/Math.max(size.width,size.height))})
             const canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height
             await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport:view}).promise
             out.push(...await ocr(canvas))
           }
           page.cleanup()
         }
         return grid?out:interpret(out,notes)
       }finally{await task.destroy()}
     }
     if(ext==='xlsx'||ext==='docx')return interpret(office(bytes,ext==='docx',notes),notes)
     if(!['txt','csv','tsv'].includes(ext))error('Choose PDF, JPG, PNG, WebP, CSV, TSV, XLSX, DOCX or text.')
     if(bytes.length>300000)error('Text file is too large. Use a single document.')
     const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
     return interpret(ext==='csv'||ext==='tsv'?csv(s,ext==='tsv'?'\t':','):s.split(/\r?\n/).map(x=>x.split(/\t| {3,}/)),notes)
   }finally{
     if(worker)await worker.terminate()
     if(offline){URL.revokeObjectURL(offline.workerPath);URL.revokeObjectURL(offline.corePath.split('#')[0])}
   }
 }
 async function table(file){
   if(!file.size||file.size>12000000)error('Use a file up to 12 MB.')
   const ext=file.name.split('.').pop().toLowerCase()
   if(ext==='xlsx')return office(new Uint8Array(await file.arrayBuffer()),false,new Set())
   if(!['csv','tsv'].includes(ext))error('Choose an Excel, CSV, TSV or text PDF file.')
   return csv(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),ext==='tsv'?'\t':',')
 }
 return {read,interpret,key,table}
})()
