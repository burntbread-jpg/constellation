/** Full catalog sequential routes, frozen pair and exact returned provider-ID capture.
 * No traffic to production: external providers use 503 mocks, no authentication or persistence.
 */
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const worker=(await import(pathToFileURL(resolve(process.argv[2]||'dist/server/index.js')))).default;
const output=process.argv[3]; if(!output)throw Error('Require explicit output file');
const cases=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));
const preview=!process.argv.includes('--stable'),modes=['deep','story','mood','idea','visual','discovery'];
globalThis.fetch=async()=>Response.json({},{status:503});
const keyData=JSON.parse(fs.readFileSync('dist/client/work-reference.json')).filter(w=>!w.searchOnly);
const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/work-reference.js','utf8')+'\nexport {cardTitleKey}').toString('base64'));
const canonical=cardTitleKey(keyData);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const meta={schema:'constellation-legacy-visual-502-replay/1',preview,seeds:cases.length,decks:0,visual:[],tabs:{},canonicalUniqueTotal:0,discoveryNoNew:0,otherTabs:[],seedStates:[]};
for(const [i,w] of cases.entries()){
 const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},shown=[],previousReasons=[],seen=new Set(),lens={};
 for(const tab of modes){
  const discovery=tab==='discovery';
  const req=new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'fixture-'+i,'x-taste-check':'1'},body:JSON.stringify({modePreview:preview?'v130':undefined,work,shown:shown.slice(-18),previousReasons,mode:discovery?'deep':tab,scope:discovery?'discovery':'featured'})});
  const response=await worker.fetch(req,{});if(!response.ok)throw Error(tuple(w)+' '+tab+' '+response.status);
  const {items}=await response.json();meta.decks++;let newItems=0;
  for(const [rank,x] of items.entries()){
   if(!seen.has(canonical(x.title)))newItems++;
   seen.add(canonical(x.title));shown.push(x.title);previousReasons.push([x.title,x.reason]);
   if(tab==='visual'){
    const cs=x.modeEvidence?.citations||[];
    const e=tuple(x);
    meta.visual.push({row:meta.visual.length+1,seedIndex:i,source:tuple(w),sourceId:work.id,target:e,targetId:x.id,rank:rank+1,reason:x.reason,reasonDigest:digest(x.reason),tier:x.modeEvidence?.tier||null,method:x.modeEvidence?.method||null,citations:cs,legacyAudit:x.modeEvidence?.legacyAudit||null,legacyFactCorrections:x.modeEvidence?.legacyFactCorrections||[],hasBilateralForm:[tuple(w),e].every(k=>cs.some(c=>c.edition===k&&c.facet==='form'&&/^https:\/\//.test(c.source||''))),nonAuditDigest:digest({...x,modeEvidence:x.modeEvidence?Object.fromEntries(Object.entries(x.modeEvidence).filter(([k])=>!['citations','legacyAudit'].includes(k))):null})});
   }
  }
  lens[tab]={count:items.length,digest:digest(items),ids:items.map(x=>[x.id,tuple(x)])};
  if(discovery&&!newItems)meta.discoveryNoNew++;
  if(tab!=='visual')meta.otherTabs.push({seed:tuple(w),id:work.id,tab,hash:digest(items)});
  meta.tabs[tab]=(meta.tabs[tab]||0)+items.length;
 }
 meta.seedStates.push({edition:tuple(w),id:work.id,unique:seen.size,lens});
 meta.canonicalUniqueTotal+=seen.size;
}
meta.averageUnique=meta.canonicalUniqueTotal/cases.length;meta.discoveryNoNewRate=meta.discoveryNoNew/cases.length;
meta.workerSha256=createHash('sha256').update(fs.readFileSync(resolve(process.argv[2]||'dist/server/index.js'))).digest('hex');
fs.writeFileSync(output,JSON.stringify(meta,null,2)+'\n');console.log(JSON.stringify({...meta,visual:meta.visual.length,otherTabs:meta.otherTabs.length,seedStates:meta.seedStates.length},null,2));
