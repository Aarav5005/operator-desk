const $=id=>document.getElementById(id)
const modules={SKU:'sku description unit image',PO:'po date customer factory project lines',Service:'po inspection inspector watcher approval deadline',Bill:'invoice vendor date amount currency',Inventory:'movement sku warehouse direction quantity'}
const register=location.search==='?sample'?'harbourSample':'harbour5'
if(register==='harbourSample')document.querySelector('h2').textContent='Sample register · rehearsal only'
const db=JSON.parse(localStorage.getItem(register)||'{}')
const norm=x=>x.trim().replace(/\s+/g,' ').toUpperCase()
const id=(kind,r)=>JSON.stringify([kind,...({SKU:['sku'],PO:['po'],Service:['po','inspection'],Bill:['vendor','invoice'],Inventory:['movement']}[kind]).map(k=>norm(r[k]))])
for(const k of Object.keys(modules))$('kind').add(new Option(k,k))
function render(v={}){
 $('inputs').replaceChildren()
 for(const k of modules[$('kind').value].split(' ')){
   const l=document.createElement('label'),e=document.createElement(k==='lines'?'textarea':'input')
   l.textContent=k;e.name=k;e.value=v[k]||'';e.required=k!=='image';l.append(e);$('inputs').append(l)
 }
 $('records').replaceChildren()
 for(const item of Object.values(db).reverse()){
   const b=document.createElement('button');b.textContent=JSON.parse(item.key).join(' · ')
   b.onclick=()=>{$('kind').value=item.kind;$('lookup').value=item.key;$('find').click()}
   $('records').append(b)
 }
}
$('kind').onchange=()=>{render();$('result').textContent=''}
$('find').onclick=()=>{
 const item=db[$('lookup').value]
 render(item?.values);$('result').textContent=item?'Found':'No match'
}
document.forms[0].onsubmit=e=>{
 e.preventDefault()
 const values=Object.fromEntries(new FormData(e.target)),kind=$('kind').value,key=id(kind,values)
 try{
  if(db[key])throw Error('Existing record')
  if(kind==='Service'&&!db[id('PO',values)])throw Error('PO missing')
  if(kind==='PO'){
    const lines=JSON.parse(values.lines)
    if(!Array.isArray(lines)||!lines.length||lines.some(x=>!db[id('SKU',x)]))throw Error('Check SKUs')
  }
  if(kind==='Inventory'){
    if(!db[id('SKU',values)])throw Error('SKU missing')
    const balance=Object.values(db).filter(o=>o.kind==='Inventory'&&norm(o.values.sku)===norm(values.sku)&&norm(o.values.warehouse)===norm(values.warehouse)).reduce((n,o)=>n+(o.values.direction==='IN'?1:-1)*Number(o.values.quantity),0)
    if(!['IN','OUT'].includes(values.direction)||!(Number(values.quantity)>0)||values.direction==='OUT'&&balance<Number(values.quantity))throw Error('Invalid movement or insufficient stock')
  }
  const item={kind,key,values}
  localStorage.setItem(register,JSON.stringify({...db,[key]:item}));db[key]=item
  render(values);$('result').textContent='Saved'
 }catch(err){$('result').textContent=err.message}
}
render()
