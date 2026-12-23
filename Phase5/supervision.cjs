'use strict'
const week=7*86400000
function route(row){
 return JSON.stringify(['customer','project','factory','type','milestones','inspection','inspector','watcher','approval','unit'].map(k=>row[k]||''))
}
function remember(s,j,now=Date.now()){
 const lesson=j.pendingLesson
 if(!lesson||j.status!=='Done')return
 const {key,pairs}=lesson,old=s.lessons[key]
 const same=old&&old.kind===j.kind&&JSON.stringify(old.pairs)===JSON.stringify(pairs)
 const routes={...(same?old.verifiedRoutes:{})}
 if(j.source==='Folder'&&j.root===s.root){
   for(const row of j.rows)routes[JSON.stringify([j.root,route(row)])]??=now
 }
 if(j.source==='Folder')s.firstLesson??=now
 s.lessons[key]={kind:j.kind,pairs,verifiedRoutes:routes,since:same?old.since:now}
 delete j.pendingLesson
}
function reasons(s,j,lesson,rows,now=Date.now()){
 return rows.map((row,i)=>{
   if(j.source!=='Folder'||j.root!==s.root)return 'Review this source'
   if(j.pictures?.length)return 'Check embedded pictures'
   if(!Object.keys(j.table[i]).every(col=>Object.values(lesson.pairs).includes(col)))return 'Check unmapped columns'
   const since=lesson.verifiedRoutes?.[JSON.stringify([j.root,route(row)])]
   if(!since)return 'New route for this folder · confirm assignments'
   if(now-since<week)return 'Supervised route · '+Math.ceil((week+since-now)/86400000)+' days left'
   return ''
 })
}
module.exports={remember,reasons,week}
