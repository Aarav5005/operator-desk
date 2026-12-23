'use strict'
async function attachPictures(file,rows){
 const all=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
 let size=0
 const items=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
   if(!/^xl\/(?:drawings\/(?:_rels\/)?drawing\d+\.xml(?:\.rels)?|media\/[^/]+|richData\/.+)$/i.test(entry.name))return false
   if((size+=entry.originalSize)>14000000)throw Error('Image data too large. Check manually.')
   return true
 }})
 const files=Object.keys(items),drawings=files.filter(p=>/\/drawing\d+\.xml$/.test(p))
 if(!files.length)return []
 if(drawings.length!==1||files.some(p=>/richData/i.test(p)))throw Error('Check embedded picture layout manually.')
 const xml=p=>{
   if(!items[p])throw Error('Picture links missing.')
   return new DOMParser().parseFromString(fflate.strFromU8(items[p]),'application/xml')
 }
 const links=all(xml(drawings[0].replace('/drawing','/drawing').replace(/\/(drawing\d+\.xml)$/,'/_rels/$1.rels')),'Relationship')
 const data=xml(drawings[0]),matched=[]
 for(const anchor of [...all(data,'oneCellAnchor'),...all(data,'twoCellAnchor')]){
   const pic=all(anchor,'pic')[0];if(!pic)continue
   const from=all(anchor,'from')[0]
   const first=Number(all(from,'row')[0].textContent)+1
   const to=all(anchor,'to')[0]
   if(to&&Number(all(to,'row')[0].textContent)>first)throw Error('Picture spans multiple rows. Confirm item assignments.')
   const row=rows.find(r=>r.rowNumber===first)
   const col=Number(all(from,'col')[0].textContent)
   const embed=all(pic,'blip')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')
   const target=links.find(e=>e.getAttribute('Id')===embed)?.getAttribute('Target')||''
   const path=target.replace(/^\.\.\//,'xl/').replace(/^\//,'')
   if(!row||row===rows[0]||col>=rows[0].length||row[col]||!/^xl\/media\/[^/]+\.(?:png|jpe?g)$/i.test(path)||!items[path])throw Error('Unclear image anchor. Review original workbook.')
   const bytes=items[path],type=/png$/i.test(path)?'image/png':'image/jpeg'
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('')
   const name='picture-'+digest
   const img=await createImageBitmap(new Blob([bytes],{type}))
   const c=document.createElement('canvas'),scale=Math.min(1,240/Math.max(img.width,img.height))
   c.width=Math.max(1,img.width*scale);c.height=Math.max(1,img.height*scale)
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close()
   const thumb=c.toDataURL('image/jpeg',0.75)
   row[col]=name;matched.push({name,thumb,row:first,bytes,type,column:rows[0][col]})
 }
 if(!matched.length)throw Error('No readable image anchors.')
 return matched
}
