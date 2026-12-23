'use strict'
function focusStep(id){$(id).scrollIntoView({block:'center'})}
function drawFields(){
 $('editor').replaceChildren()
 if(!$('source').value.trim())return
 const rows=P.parse($('source').value)
 let i=0
 for(const [k,v] of rows){
   const l=document.createElement('label'),input=document.createElement('input')
   l.textContent=k;input.id=l.htmlFor='value-'+i++
   input.value=v;input.autocomplete='off';input.maxLength=240
   input.oninput=()=>{
     rows.set(k,input.value.trim())
     $('source').value=[...rows].map(([a,b])=>a+' = '+b).join('\n')
     request=null;$('review').hidden=true;updatePreview()
   }
   $('editor').append(l,input)
 }
}
function sample(next,changing=false){
 const kind=$('kind').value
 const inspection=kind==='Inspection',grn=kind==='GRN'
 const code=kind==='Bill'?'INV':kind
 const total=next?'2000':'3600'
 reset()
 $('docname').textContent=(next?'Second ':'Sample ')+kind.toLowerCase()+' · practice only'
 $('raw').textContent='';$('notice').textContent='';$('evidence').hidden=true
 $('advanced').open=false
 if(!next||!$('goal').value)$('goal').value=inspection?'Prepare an inspection draft':'Enter '+kind
 $('source').value=inspection?(next?other:example):[
   kind+' number = '+code+(next?'-2087':'-1048'),
   'Supplier = '+(next?'Lumen Mills':'Alto Textiles'),
   kind+' date = '+(next?'2027-09-24':'2027-04-18'),
   grn?'PO number = PO-'+(next?'844':'193'):'Total = '+total,
   'Item 1 / SKU = '+(next?'DN-21':'AC-12'),
   'Item 1 / Quantity = '+(next?'16':'24'),
   ...grn?[]:['Item 1 / Price = '+(next?'125':'150')]
 ].join('\n')
 drawFields()
 if(!changing&&$('practice').contentDocument?.querySelector('form'))return scan()
}
function loadForm(){
 reset();binding=null;form=null
 const kind=$('kind').value
 $('practice').src=kind==='Inspection'?'/practice.html':'/trade.html?form='+kind+'#'+kind
}
function signature(x){
 const parts=x.split(' / '),last=parts.pop()
 const group=parts.join(' / ').replace(/^(?:item|line|row)\s*(\d+)$/i,'Item $1')
 const name=({'PO reference':'PO number','Order total':'Total'})[last]||Documents.key(last)
 return [group,name].filter(Boolean).join(' / ').toLowerCase()
}
async function matchFields(){
 await scan();reset();await context()
 $('plan').innerHTML='<p>Choose the document value for each ERP field. * means required.</p>'
 const rows=P.parse($('source').value)
 for(const [i,f] of ctx.fields.entries()){
   const row=document.createElement('div'),label=document.createElement('label'),sel=document.createElement('select')
   row.className='mapping';label.textContent=f.label+(f.required?' *':'')
   label.htmlFor=sel.id='map-'+i
   sel.add(new Option('Choose a value',''))
   const sig=signature(f.label)
   const matches=ctx.keys.filter(k=>signature(k)===sig)
   if(!matches.length&&sig.startsWith('item 1 / ')&&!ctx.fields.some(g=>signature(g.label).startsWith('item 2 / '))){
     matches.push(...ctx.keys.filter(k=>signature(k)===sig.slice(9)))
   }
   for(const k of ctx.keys)sel.add(new Option(k+' · '+rows.get(k),k))
   if(matches.length===1)sel.value=matches[0]
   row.append(label,sel);$('plan').append(row)
 }
 $('approve').hidden=false;focusStep('plan')
}
function readMatches(){
 const bindings=[]
 for(const [i,f] of ctx.fields.entries()){
   const k=$('map-'+i).value
   if(k)bindings.push({target:f.label,source:k})
 }
 return {bindings,review:[],summary:'You confirmed these field matches on this device.'}
}
async function importFile(file){
 if(!file||locked||watching)return
 deskPage=''
 locked=true
 reset();form=null;binding=null
 $('source').value='';drawFields()
 $('raw').textContent='';$('notice').textContent='';$('evidence').hidden=true
 $('docname').textContent=file.name
 $('advanced').open=false
 $('lesson').inert=true;$('final').inert=true
 $('kind')?.setAttribute('disabled','')
 tell('Reading your file locally…')
 try{
   const output=await Documents.read(file,tell)
   $('source').value=output.source
   $('raw').textContent=output.raw
   $('evidence').hidden=false
   $('notice').textContent=output.notes.join(' ')
   $('goal').value=output.kind==='Other'?'Enter document':'Enter '+output.kind
   drawFields()
   if(!output.source){$('advanced').open=true;$('evidence').open=true;throw Error('Check the extracted text and enter the fields manually.')}
   $('docname').textContent=output.kind+' · '+file.name
   if(lab&&output.kind!=='Other'&&$('kind').value!==output.kind){
     $('kind').value=output.kind;loadForm()
   }else await scan()
 }catch(e){tell(e.message||'Unable to read this file. Try a text or CSV export.',true)}
 finally{
   locked=false
   $('file').value='';$('lesson').inert=false;$('final').inert=false
   $('kind')?.removeAttribute('disabled')
 }
}
$('file').onchange=e=>importFile(e.target.files[0])
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{
 e.preventDefault()
 if(e.dataTransfer.files.length===1)importFile(e.dataTransfer.files[0])
 else tell('Choose one document at a time.',true)
})
if(lab){
 const frame=$('practice')
 frame.addEventListener('load',()=>{setWatch(false);scan().catch(e=>tell(e.message,true))})
 $('kind').onchange=()=>{sample(false,true);loadForm()}
 $('reset').onclick=()=>{if(!locked)loadForm()}
 sample(false)?.catch(e=>tell(e.message,true))
}else $('advanced').open=true
