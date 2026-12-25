/** Fixed broad research cohorts from actual displayed non-checked slots,
 * disjoint from the preregistered evaluation sources. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const out='quality/deep-search-AE/',sha=s=>createHash('sha256').update(s).digest('hex');
const hold=JSON.parse(fs.readFileSync(out+'holdout-plan.json')),blocked=new Set(hold.plan.map(x=>x.seedIndex));
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),baseline=JSON.parse(fs.readFileSync('/tmp/AD-final-default.json'));
const runtime=fs.readFileSync('dist/server/index.js','utf8').split('\n'),constants=name=>JSON.parse(runtime.find(x=>x.startsWith('const '+name+'=')).slice(('const '+name+'=').length).replace(/;$/,''));
const edges=[...constants('VERIFIED_REASONS_M'),...constants('FIRST_CHECKED_AC')],archive=constants('ARCHIVE_CHECKED_AB');
const compact=JSON.parse(runtime.find(x=>x.startsWith('const INDEPENDENT_V130 = new Map(')).split('new Map(')[1].slice(0,-2));
const fields=new Map(compact),byEd=new Map(cases.map((w,i)=>[tuple(w),i])),seen=new Set();
const safe=x=>x&&x!=='catalog:undefined'&&!x.startsWith('catalog:unknown');
const deckFor=i=>baseline.rows.filter(x=>x.seedIndex===i).map(x=>({mode:x.mode,slot:x.slot,edition:x.target,id:x.targetId,status:x.status}));
const inventory=cases.map((w,index)=>({index,edition:tuple(w),id:baseline.seedStates[index].id,creator:w.creator,poster:!!w.posterUrl,searchOnly:!!w.searchOnly,directOnly:!!w.directOnly,quarantined:w.catalogStatus==='quarantined',formType:w.mediaType,description:w.description||w.editorialIntro||'',facets:fields.get(tuple(w))||null}));
const search=JSON.parse(fs.readFileSync('/tmp/AD-final-search.json'));
const badSearch=new Set(search.search.filter(x=>x.status!=='exact').map(x=>x.index));
const targetInventory=inventory.filter(w=>!blocked.has(w.index)&&!badSearch.has(w.index));
fs.writeFileSync(out+'inventory.json',JSON.stringify(targetInventory,null,2)+'\n');
const capacities=[['A','deep',30],['B','deep',30],['C','deep',30],['D','deep',30]];
const result={};for(const [cohort,mode,n] of capacities){
 const candidates=baseline.rows.filter(x=>x.mode===mode&&x.slot===1&&x.status!=='source-checked'&&!blocked.has(x.seedIndex)&&!badSearch.has(x.seedIndex)&&!seen.has(x.seedIndex)&&safe(x.sourceId));
 const weights={BOOK:8,FILM:7,ANIME:6,MANGA:6,TV:3};const quotas=Object.fromEntries(Object.entries(weights).map(([k,v])=>[k,Math.floor(v*n/30)]));
 const ranked=candidates.filter(x=>{
  const w=inventory[x.seedIndex],already=[...edges,...archive].some(e=>e.source===w.edition&&e.mode===mode&&(e.sourceIds||[]).includes(w.id));
  return !already&&!w.quarantined&&!w.directOnly&&w.poster&&w.creator&&w.facets&&(mode==='deep'?w.facets.story||w.facets.idea:!!w.facets[mode]);
 }).sort((a,b)=>Number(b.status==='needs-review')-Number(a.status==='needs-review')||sha('AE-deep-research-'+mode+'|'+a.seedIndex).localeCompare(sha('AE-deep-research-'+mode+'|'+b.seedIndex)));
 const select=[];
 for(const [medium,count] of Object.entries(quotas))select.push(...ranked.filter(x=>inventory[x.seedIndex].formType===medium).slice(0,count));
 for(const x of ranked)if(select.length<n&&!select.some(s=>s.seedIndex===x.seedIndex))select.push(x);
 if(select.length!==n)throw Error('Insufficient development cohort '+mode+' '+select.length);
 for(const x of select){seen.add(x.seedIndex);const w=inventory[x.seedIndex];(result[cohort]??=[]).push({seedIndex:x.seedIndex,source:w.edition,sourceId:w.id,sourceCreator:w.creator,mode,sourceFacet:mode==='deep'?w.facets.story||w.facets.idea:w.facets[mode],baselineFirst:{target:x.target,targetId:x.targetId,targetCreator:x.targetCreator,status:x.status,reason:x.reason,citations:x.evidence?.citations||[]},baselineDecks:deckFor(x.seedIndex)});}
}
for(const [c,rows] of Object.entries(result))fs.writeFileSync(out+'cohort-'+c+'.json',JSON.stringify(rows,null,2)+'\n');
console.log('Development cohorts',Object.fromEntries(Object.entries(result).map(([k,v])=>[k,v.length])),'unique',seen.size,'holdout excluded',blocked.size);
