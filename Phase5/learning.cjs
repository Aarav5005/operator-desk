'use strict'
const scope=['customer','factory','project','type','inspection','sku']
const teachable=['milestones','watcher','inspector','approval']
function identity(layout,source,row,field){
 if(!scope.every(k=>typeof row[k]==='string'&&row[k].trim()))return
 return JSON.stringify([layout,source,...scope.map(k=>row[k]),field,row[field]])
}
function train(layout,source,original,edited){
 if(original.length!==edited.length)throw Error('Keep the same number of lines.')
 const rules={}
 original.forEach((r,i)=>{
  const v=edited[i]
  for(const field of Object.keys(r)){
   if(r[field]===v[field])continue
   const k=identity(layout,source,r,field)
   if(!k||!teachable.includes(field)||!v[field]?.trim())throw Error('Only save routing changes for a fully identified order. Uncheck learning to correct this job alone.')
   if(rules[k]&&rules[k].value!==v[field])throw Error('Conflicting changes for this product.')
   rules[k]={value:v[field],field,sku:r.sku,customer:r.customer,from:r[field]}
  }
 })
 if(!Object.keys(rules).length)throw Error('Change an assignment or milestone first.')
 return rules
}
function apply(layout,source,rows,rules={}){
 const suggestions=[]
 const mapped=rows.map((r,index)=>{
  const v={...r}
  for(const field of teachable){
   const rule=rules[identity(layout,source,r,field)]
   if(rule){v[field]=rule.value;suggestions.push('Line '+(index+1)+' · '+field+' · '+(r[field]||'blank')+' → '+rule.value)}
  }
  return v
 })
 return {mapped,suggestions}
}
module.exports={apply,train}
