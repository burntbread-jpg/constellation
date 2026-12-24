// Reproducible change audit for the exact historical cohort. All 556 retained;
// fixed slot, primary and shown quality measures are separate estimands.
import fs from 'node:fs';import {createHash} from 'node:crypto';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const dir='quality/reports/',read=p=>JSON.parse(fs.readFileSync(p)),write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const base=fs.readFileSync(dir+'v130-deep-post-f-opportunities.csv','utf8').replace(/^\uFEFF/,'').trim().split('\n').slice(1).map(line=>[...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(x=>x[1].replaceAll('""','"')));
const cohort=base.filter(x=>x.at(-1)==='no admitted cross-medium pair').map(x=>x[1]);if(cohort.length!==174||new Set(cohort).size!==174)throw Error('Change of denominator');
const hash=(...xs)=>createHash('sha256').update(JSON.stringify(['2026-v130/deep/174/G',...xs])).digest('hex');
const oldPanels=['v130-mode-sample-draft','v130-mode-holdout','v130-facet-holdout','v130-repair-holdout','v130-typed-e-independent-y','v130-deep-f-panel-m','v130-deep-supplied-panel-s'];
const used=new Set(oldPanels.flatMap(f=>read(dir+f+'.json').map(r=>[r.source[2],r.source[1],r.source[0]].join('|'))));
const sort=(xs,domain)=>xs.slice().sort((a,b)=>hash(domain,a).localeCompare(hash(domain,b)));
const fresh=cohort.filter(x=>!used.has(x));const pools={FILM:18,BOOK:11,ANIME:8,MANGA:5,TV:3};
const sample=Object.entries(pools).flatMap(([t,n])=>sort(fresh.filter(x=>x.startsWith(t+'|')),'source').slice(0,n));
const plan=sort(sample,'rotate').map((key,i)=>({key,slotIndex:i%3})); // exactly 15 per slot; never replace missing slots
if(plan.length!==45||fresh.length!==73)throw Error('Fixed G sample changed');
const arm=process.argv[2];if(arm==='plan'){write(dir+'v130-g174-prespecified.json',{scope:'174 exact original starts; fresh relative to A-F as starting editions, not training-blind',population:cohort,fresh:73,pools,plan,displayedOnly:'40 other source editions; one first public card per edition; exclude duplicate unordered pairs where possible'});process.exit();}
const check=read(dir+'v130-g174-prespecified.json');if(JSON.stringify(check.plan)!==JSON.stringify(plan)||JSON.stringify(check.population)!==JSON.stringify(cohort))throw Error('Frozen plan mismatch');
const refs=read('dist/client/work-reference.json'),all=await catalogCases(refs),worker=(await import(pathToFileURL(resolve(process.argv[3]||'dist/server/index.js')))).default;
const shared=fs.readFileSync('src/work-reference.js','utf8');const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(shared+'\nexport {cardTitleKey}').toString('base64'));const canon=cardTitleKey(read('dist/client/search-catalog.json'));
globalThis.fetch=async()=>Response.json({},{status:503});const outcomes={},to=row=>[row.title,row.year,row.mediaType];
for(const [i,w] of all.entries()){
 const key=tuple(w),work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey};
 const res=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'deep-g174-'+i,'x-taste-check':'1'},body:JSON.stringify({work,mode:'deep',scope:'featured',modePreview:'v130',shown:[],previousReasons:[]})}),{});if(!res.ok)throw Error('HTTP'+res.status);
 const body=await res.json(),seen=new Set([canon(w.title)]),vis=[];for(const x of body.items){const k=canon(x.title);if(!seen.has(k)&&vis.length<3){seen.add(k);vis.push({target:to(x),reason:x.reason,evidence:x.modeEvidence?.details||[],sourceURLs:[...new Set((x.modeEvidence?.citations||[]).map(f=>f.source))]});}}
 const editionInstance=outcomes[key]?key+'#'+work.id:key;if(outcomes[editionInstance]||base[i][1]!==key)throw Error('Unexpected edition index '+i);outcomes[editionInstance]={source:to(w),cards:vis,previous:Number(base[i][6])};
}
const summary={};for(const [label,ks] of Object.entries({original174:cohort,all556:Object.keys(outcomes)})){const sizes=ks.map(k=>outcomes[k].cards.length);summary[label]={starts:sizes.length,distribution:[0,1,2,3].map(n=>sizes.filter(x=>x===n).length),served:sizes.filter(Boolean).length,cards:sizes.reduce((a,b)=>a+b),uniqueTargets:new Set(ks.flatMap(k=>outcomes[k].cards.map(c=>JSON.stringify(c.target)))).size};}

const peerList=k=>outcomes[k].cards.map(c=>[c.target[2],c.target[1],c.target[0]].join('|'));
const old=new Map(Object.entries(outcomes).map(([k,v])=>[k,v.previous]));
summary.open=Object.keys(outcomes).filter(k=>!old.get(k)&&outcomes[k].cards.length);
summary.lost=Object.keys(outcomes).filter(k=>old.get(k)&&!outcomes[k].cards.length);
summary.targetRows=cohort.map((k,i)=>({index:i,edition:k,previous:old.get(k),targets:peerList(k)}));write(dir+'v130-g174-'+arm+'-coverage.json',summary);
if(arm==='final'){
 const quote=x=>'"'+String(x).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
 const table=[['sourceEdition','slot','targetEdition','recommendation','sourceURLs (both editions)']];
 for(const k of cohort)for(const [i,c] of outcomes[k].cards.entries()){
  table.push([k,i+1,[c.target[2],c.target[1],c.target[0]].join('|'),c.reason,c.sourceURLs.join(' | ')]);
 }
 fs.writeFileSync(dir+'v130-g174-201-card-ledger.csv','\ufeff'+table.map(r=>r.map(quote).join(',')).join('\n')+'\n');
}
const row=(k,i,domain)=>{const out=outcomes[k],c=out.cards[i];return {id:hash('sample',domain,k,i).slice(0,12),source:out.source,target:c?.target||null,reason:c?.reason||null,facts:c?.evidence||[],urls:c?.sourceURLs||[],slotIndex:i,shownThisTab:out.cards.length};};
const main=plan.map(p=>row(p.key,p.slotIndex,'fixed'));write(dir+'v130-g174-'+arm+'-panel.json',main.sort((a,b)=>a.id.localeCompare(b.id)));
const included=new Set(sample),pairs=new Set();const other=[];
for(const k of sort(cohort.filter(k=>!included.has(k)),'supp')){
 const cards=outcomes[k].cards;if(!cards.length)continue;const c=cards[0],pair=[k,[c.target[2],c.target[1],c.target[0]].join('|')].sort().join('~~');if(pairs.has(pair))continue;
 pairs.add(pair);other.push(row(k,0,'supp'));if(other.length===40)break;
}write(dir+'v130-g174-'+arm+'-supplied.json',other.sort((a,b)=>a.id.localeCompare(b.id)));
console.log(JSON.stringify({original174:summary.original174,all556:summary.all556,opened:summary.open.length,lost:summary.lost.length,supplemental:other.length}));
