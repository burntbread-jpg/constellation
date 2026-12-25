import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-l/',k='quality/visual-replacement-k/',j='quality/visual-legacy-audit/';
const read=p=>JSON.parse(fs.readFileSync(p)),hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex'),write=(n,v)=>fs.writeFileSync(d+n,JSON.stringify(v,null,2)+'\n');
if(fs.existsSync(d+'queue.json'))throw Error('L queue already frozen');
const base=read(k+'final-replay.json'),kledger=read(k+'final-slot-ledger.json'),kqueue=read(k+'queue.json').flatMap(x=>x.rows),jReplay=read(j+'final-replay.json'),jaudit=read(j+'merged-audit.json');
const exact=(a,b)=>a.source===b.source&&a.sourceId===b.sourceId&&a.target===b.target&&a.targetId===b.targetId&&a.reason===b.reason;
const selected=new Map(),locked=x=>x.replacementK||x.legacyAuditK||x.legacyAudit;
const add=(x,why,meta={})=>{const index=base.visual.indexOf(x);if(index<0)throw Error('Not live row');if(locked(x))throw Error('Previously verified K/J row cannot be L replacement '+index);const q=selected.get(index)||{priority:[],...meta};q.priority.push(why);Object.assign(q,meta);selected.set(index,q);};
for(const x of kledger.filter(x=>x.state==='legacy-unresolved')){
 const row=base.visual.find(v=>v.source===x.source&&v.sourceId===x.sourceId&&v.target===x.oldTarget&&v.targetId===x.oldTargetId&&v.reason===x.oldReason);if(!row)throw Error('Missing K unresolved '+x.row);add(row,'K-unresolved',{legacyKRow:x.row});
}
for(const group of ['target','outside']){
 const p=read(k+'post-K-'+group+'-36.json'),ratings=read(k+'post-K-'+group+'-ratings.json');
 for(const r of ratings.filter(x=>!['strict','pass'].includes(x.grade||x.verdict))){const z=p.find(x=>x.id===r.id);if(!z.target)continue;const row=base.visual.find(x=>x.source===z.source&&x.target===z.target&&x.reason===z.reason);if(!row||locked(row))continue;add(row,'K-fresh-'+r.grade,{fresh:{panel:group,id:r.id,grade:r.grade,reason:r.reason,checked:r.checked||[]}});}
}
for(const row of base.visual.filter(x=>[x.source,x.target].some(y=>['BOOK|1953|유년기의 끝','BOOK|1967|백년의 고독'].includes(y))))if(!locked(row))add(row,'prose-cluster');
// Extend the reviewed cohort by ten exposed rank-1 legacy rows without both
// sources from the same 556-seed baseline, chosen before results by stable hash.
// Protect every K, J and otherwise source-specific vetted row; first-rank risk
// counts short decks before ordinary three-card decks.
const extra=base.visual.filter(x=>x.rank===1&&!x.bilateral&&!locked(x)&&!selected.has(base.visual.indexOf(x))).sort((a,b)=>base.seedStates[a.seedIndex].lens.visual.count-base.seedStates[b.seedIndex].lens.visual.count||createHash('sha256').update('L-rank1-v1'+a.source).digest('hex').localeCompare(createHash('sha256').update('L-rank1-v1'+b.source).digest('hex'))).slice(0,10);
for(const x of extra)add(x,'additional-unverified-first-card');
const rows=[...selected.entries()].map(([index,meta])=>{
 const r=base.visual[index],jr=jReplay.visual.find(x=>exact(x,r)),audit=jr&&jaudit.find(x=>x.exposures.some(e=>e.row===jr.row))?.audit;
 const prior=kqueue.find(x=>x.source===r.source&&x.sourceId===r.sourceId&&x.oldTarget===r.target&&x.oldTargetId===r.targetId&&x.oldReason===r.reason);
 const state=base.seedStates[r.seedIndex];
 const ae=prior?.aEvidence||[],be=prior?.bEvidence||[];
 const rows=base.visual.filter(x=>x.seedIndex===r.seedIndex);
 return {row:index+1,source:r.source,sourceId:r.sourceId,oldTarget:r.target,oldTargetId:r.targetId,oldReason:r.reason,rank:r.rank,seedIndex:r.seedIndex,priority:meta.priority,legacyKRow:meta.legacyKRow||null,fresh:meta.fresh||null,priorNonvisual:state.lens,visualDeck:rows.map(v=>[v.target,v.targetId,v.reason,v.replacementK||v.legacyAudit||v.legacyAuditK||null]),aEvidence:ae,bEvidence:be,priorCitations:r.citations,priorK:prior?kledger.find(v=>v.row===prior.row)||null:null,jRow:jr?.row||null};
});
const bySeed=new Map();for(const r of rows){if(!bySeed.has(r.seedIndex))bySeed.set(r.seedIndex,{edition:r.source,providerId:r.sourceId,seedIndex:r.seedIndex,rows:[]});bySeed.get(r.seedIndex).rows.push(r);}
const groups=[...bySeed.values()],cohorts={A:[],B:[],C:[],D:[],E:[]},loads={A:0,B:0,C:0,D:0,E:0};
// Co-locate all source rows to prevent duplicate new target choices. Prioritize
// manga/identity and book artifact clusters for coherent researcher assignment.
for(const g of groups.sort((a,b)=>b.rows.length-a.rows.length||a.seedIndex-b.seedIndex)){
 const c=Object.keys(loads).sort((a,b)=>loads[a]-loads[b]||a.localeCompare(b))[0];cohorts[c].push(g);loads[c]+=g.rows.length;
}
fs.mkdirSync(d,{recursive:true});write('queue.json',groups);write('catalog.json',read(k+'catalog.json'));
for(const [c,v] of Object.entries(cohorts))write('cohort-'+c+'.json',v);
const files=['queue.json','catalog.json',...Object.keys(cohorts).map(c=>'cohort-'+c+'.json')];
write('frozen-manifest.json',{publishedBase:'29d2292e884ef60e0e78a3e01e5c1d50c338e10c',baseWorkerSha256:base.workerSha256,seeds:groups.length,rows:rows.length,originalKUnresolved:rows.filter(x=>x.legacyKRow!==null).length,files:Object.fromEntries(files.map(f=>[f,hash(d+f)]))});
console.log(JSON.stringify({total:rows.length,seeds:groups.length,loads,groups:Object.fromEntries(Object.entries(cohorts).map(([c,v])=>[c,v.map(g=>[g.edition,g.rows.map(r=>[r.row,r.oldTarget,r.priority,r.legacyKRow])])]))},null,2));
