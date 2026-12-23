'use strict'
const el=id=>document.getElementById(id)
const kind=location.hash.slice(1)
const [title,number,date,amount]=({
 Bill:['Supplier bill','Invoice no','Invoice date','Grand total'],
 PO:['Purchase order','PO no','Order date','Order total'],
 GRN:['Goods receipt','GRN no','Received date','PO reference']
})[kind]||['Supplier bill','Invoice no','Invoice date','Grand total']
el('title').textContent=title
function field(parent,name,type='text'){
 const label=document.createElement('label'),input=document.createElement('input')
 label.textContent=name;input.type=type;input.required=true
 if(type==='number'){input.min='0';input.step='any'}
 label.append(input);parent.append(label)
}
field(el('fields'),number);field(el('fields'),'Vendor name');field(el('fields'),date,'date');field(el('fields'),amount,kind==='GRN'?'text':'number')
function add(){
 const n=el('items').children.length+1
 if(n>8)return
 const row=document.createElement('fieldset')
 row.setAttribute('aria-label','Line '+n)
 const idx=document.createElement('b');idx.textContent=String(n).padStart(2,'0');row.append(idx)
 field(row,'Material code');field(row,kind==='GRN'?'Received qty':'Qty','number')
 if(kind!=='GRN')field(row,'Unit rate','number')
 el('items').append(row)
}
add()
el('add').onclick=add
el('layout').onchange=()=>{el('fields').classList.toggle('reverse',!!el('layout').selectedIndex)}
const form=document.forms[0]
el('clear').onclick=()=>form.reset()
form.onsubmit=e=>{
 e.preventDefault()
 el('values').replaceChildren()
 for(const i of form.querySelectorAll('input')){
   const p=document.createElement('p');p.textContent=(i.closest('fieldset')?.getAttribute('aria-label')||'')+' '+i.labels[0].textContent+'  ·  '+i.value;el('values').append(p)
 }
 form.hidden=true;el('summary').hidden=false
}
el('back').onclick=()=>{form.hidden=false;el('summary').hidden=true}
