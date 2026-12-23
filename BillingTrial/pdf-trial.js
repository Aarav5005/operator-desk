const $=id=>document.getElementById(id)
const cents=s=>Math.round(Number(s.replaceAll(',',''))*100)
const money=v=>(v/100).toFixed(2)
function parseBill(grid){
 const find=re=>grid.findIndex(r=>re.test(r[0]))
 const title=find(/^tax invoice$/i),tel=find(/^Tel\./i),grand=find(/^Grand Total$/i)
 const info=re=>grid[find(re)][1].replace(/^:\s*/,'')
 const number=info(/^invoice no/i),date=info(/^Dated$/i).split('-').reverse().join('-')
 if(title<0||tel<title||grand<0||new Set(grid.filter(r=>/^invoice no/i.test(r[0])).map(r=>r[1])).size!==1)throw Error('Unsupported invoice layout')
 const supplier=grid[title+1][0],address=grid.slice(title+2,tel).flat().join(', ')
 const phone=grid[tel].join(' ').match(/\d{10}/)[0],email=grid[tel].join(' ').match(/[^\s:]+@\S+/)[0]
 const lines=grid.filter(r=>r.length===6&&/^\d+\.\s/.test(r[0])).map((r,i)=>{
  const qty=parseFloat(r[2]),net=cents(r[4]),amount=cents(r[5])
  if(parseInt(r[0])!==i+1||!Number.isInteger(qty)||qty*net!==amount)throw Error('Line mismatch')
  return {name:r[0].replace(/^\d+\.\s*/,''),qty,net,amount}
 })
 const groups=grid.slice(grand).filter(r=>/^\d+%$/.test(r[0])).map(r=>({rate:parseInt(r[0]),base:cents(r[1]),tax:cents(r.at(-1))}))
 const total=cents(grid[grand].at(-1)),units=parseFloat(grid[grand][1])
 const round=grid.find(r=>/Rounded Off/i.test(r[0]))
 const adjustment=round?cents(round.at(-1))*(round[0].includes('(-)')?-1:1):0
 if(!lines.length||lines.length>24||groups.length!==2||groups.reduce((a,g)=>a+g.base+g.tax,adjustment)!==total||lines.reduce((a,r)=>a+r.qty,0)!==units||lines.reduce((a,r)=>a+r.amount,0)!==groups[0].base+groups[1].base)throw Error('Totals or tax summary inconsistent')
 const ways=new Map([[0,[[]]]])
 for(const [i,r] of lines.entries()){
  for(const [v,paths] of [...ways]){
   const key=v+r.amount
   if(key<=groups[1].base)ways.set(key,[...(ways.get(key)||[]),...paths.map(p=>p.concat(i))].slice(0,2))
  }
  if(ways.size>100000)throw Error('Tax assignment requires review')
 }
 const options=ways.get(groups[1].base)
 if(options?.length!==1)throw Error('Tax groups ambiguous')
 lines.forEach((r,i)=>{r.gst=groups[Number(options[0].includes(i))].rate;r.rate=Math.round(r.net*(100+r.gst)/100)})
 return {supplier,address,number,phone,email,date,lines,units,total,adjustment,groups}
}
async function runPDF(s){
 document.title='Operator Desk | Real PDF · Unsaved draft'
 $('title').textContent='Reading PDF…';$('next').hidden=$('reset').hidden=true
 document.querySelector('small').textContent='ASPORTS ZONE · Local PDF · Saving disabled'
 document.querySelector('aside > small:last-child').textContent='No payment or due date inferred. GST groups inferred from printed taxable totals.'
 const file=new File([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],'source.pdf')
 const bill=parseBill(await Documents.read(file,()=>{},true))
 return fillDraft(bill)
}
async function fillDraft(bill,vision=false){
 if(vision){
   document.title='Operator Desk | Vision · Unsaved draft'
   $('title').textContent='Checking extracted fields'
   $('next').hidden=$('reset').hidden=true
   document.querySelector('small').textContent='ASPORTS ZONE · Local vision · Saving disabled'
   document.querySelector('aside > small:last-child').textContent='No payments entered. Review dates, prices and taxes before use.'
   bill.number=bill.invoice
   if(!bill.lines.length||bill.lines.length>24){
     $('message').textContent='Held for review · '+bill.warnings.join(' · ')
     return {rows:0,verified:0,saved:false,held:true}
   }
 }
 const frame=$('bill')
 await new Promise(done=>{frame.onload=done;frame.src='renderer/bill.html'})
 const d=frame.contentDocument
 if(d.defaultView.api)throw Error('Unexpected live bridge')
 const style=d.createElement('style');style.textContent='*{animation:none!important;transition:none!important}';d.head.append(style)
 const add=[...d.querySelectorAll('button')].find(e=>/add item/i.test(e.textContent))
 for(let i=1;i<bill.lines.length;i++)add.click()
 for(const b of d.querySelectorAll('button,input[type=file]'))b.disabled=true
 const rows=[...d.querySelectorAll('tbody tr')].filter(r=>r.querySelector('input'))
 if(rows.length!==bill.lines.length)throw Error('Row count mismatch')
 const view=await inspectPage({op:'scan'},d)
 const values=[],put=(label,value)=>values.push({label,value:String(value)})
 for(const [label,k] of Object.entries({'Supplier Name':'supplier','Invoice Number':'number','Supplier Address':'address','Contact Number':'phone','Email':'email','Bill Date':'date','Due Date':'due_date'}))if(bill[k])put(label,bill[k])
 d.querySelector('input[type=date]').value=''
 for(const [i,r] of bill.lines.entries()){
  const prefix='Item '+(i+1)+' / '
  const gst=rows[i].querySelectorAll('input')[3]
  if(gst.value!=='5'&&gst.value!=='')throw Error('Unexpected GST default')
  gst.value=''
  put(prefix+'Product',r.name);put(prefix+'Qty',r.qty);put(prefix+'Rate (₹)',money(r.rate));if(r.gst!=='')put(prefix+'GST %',r.gst)
 }
 $('title').textContent=bill.number||'Check reference'
 $('message').textContent='Filling '+rows.length+' lines…'
 const result=await inspectPage({...view,op:'fill',values},d)
 const actual=cents(d.querySelector('#total-amount').value)
 if(actual!==bill.lines.reduce((s,r)=>s+r.qty*r.rate,0))throw Error('Calculated total mismatch')
 if(vision){
   $('message').textContent=rows.length+' rows · '+result.count+' fields read back · ₹'+money(actual)
   const notes=['Review required',bill.total!=null?'PDF ₹'+money(bill.total)+' · Difference ₹'+money(bill.total-actual):'Total unverified',bill.freight?'Freight ₹'+money(bill.freight):'',...bill.warnings].filter(Boolean)
   const list=document.createElement('ul')
   for(const text of notes){const li=document.createElement('li');li.textContent=text;list.append(li)}
   $('help').replaceChildren(list)
   $('rows').textContent=bill.lines.map(r=>r.name+' × '+r.qty).join('\n')
   document.querySelector('details').open=true
   rows[0].scrollIntoView({block:'center'})
   return {rows:rows.length,verified:result.count,fields:values.map(v=>v.label),draft:money(actual),total:bill.total==null?null:money(bill.total),held:true,saved:false}
 }
 const diff=bill.total-actual
 $('message').textContent=result.count+' fields verified · '+rows.length+' rows · '+bill.units+' units'
 $('help').textContent='PDF ₹'+money(bill.total)+' · Draft ₹'+money(actual)+' · Difference ₹'+money(diff)+'. '+(diff?'Held for review. PDF round-off ₹'+money(bill.adjustment)+' and rate rounding ₹'+money(diff-bill.adjustment)+'.':'Draft matches.')
 $('rows').textContent=bill.lines.map(r=>r.name+' × '+r.qty).join('\n')
 document.querySelector('details').open=true
 rows[0].scrollIntoView({block:'center'})
 return {number:bill.number,rows:rows.length,units:bill.units,verified:result.count,groups:bill.groups,pdf:money(bill.total),roundOff:money(bill.adjustment),draft:money(actual),difference:money(diff),saved:false}
}
