// Prespecified ALL-slot sampling; no substitution for missing cards. The second,
// separately labelled supplied-card sample estimates *only* served-card quality.
import fs from 'node:fs';import {createHash} from 'node:crypto';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {catalogCases} from './edition-evidence-ledger.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));const hash=(...xs)=>createHash('sha256').update(JSON.stringify(['v130/deep/F/2026-12',...xs])).digest('hex');
const dir='quality/reports/';const files=['v130-mode-sample-draft','v130-mode-holdout','v130-facet-holdout','v130-repair-holdout','v130-typed-e-independent-y'];
const used=new Set(files.flatMap(f=>read(dir+f+'.json').map(r=>JSON.stringify(r.source))));
const refs=read('dist/client/work-reference.json'),all=await catalogCases(refs);const allowed=new Map();
for(const [i,w] of all.entries()){
 const src=[w.title,w.year,w.mediaType],k=JSON.stringify(src),stratum=i>=refs.length?'bridge':w.searchOnly?'search':'illustrated';if(used.has(k))continue;
 const cand={src,k,w,stratum,hash:hash('source',k,w.id||w.providerId||w.canonicalKey||'')};if(!allowed.has(k)||allowed.get(k).hash>cand.hash)allowed.set(k,cand);
}
const by=(a,b)=>a.hash<b.hash?-1:a.hash>b.hash?1:0;
const core=[...allowed.values()].filter(x=>x.stratum!=='search').sort(by);if(core.length!==15)throw Error('Remaining nonsearch sources changed: '+core.length);
const limits={FILM:12,BOOK:12,ANIME:9,MANGA:7,TV:5},pool=[...allowed.values()].filter(x=>x.stratum==='search').sort(by);
const plan=[...core,...Object.entries(limits).flatMap(([type,n])=>{const eligible=pool.filter(x=>x.w.mediaType===type);if(eligible.length<n)throw Error('Quota '+type);return eligible.slice(0,n);})];
if(plan.length!==60||new Set(plan.map(x=>x.k)).size!==60)throw Error('F requires 60 new, distinct sources');
const supplemental=process.argv.includes('--shown-supplement');
const path=process.argv.find(a=>a.startsWith('--worker='))?.slice(9)||'dist/server/index.js';
const shared=fs.readFileSync('src/work-reference.js','utf8');const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(shared+'\nexport {cardTitleKey}').toString('base64'));
const key=cardTitleKey(read('dist/client/search-catalog.json'));globalThis.fetch=async()=>Response.json({},{status:503});
const worker=(await import(pathToFileURL(resolve(path)))).default;const results=[];
const extraKeys=new Set(plan.map(x=>x.k));
for(const s of (supplemental?[...allowed.values()].filter(x=>!extraKeys.has(x.k)).sort(by):plan)){
 const {src,w,stratum}=s;const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey};
 const id=hash(supplemental?'served-row':'row',s.k).slice(0,12);
 const resp=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'f-deep-'+id},body:JSON.stringify({work,mode:'deep',scope:'featured',modePreview:'v130',shown:[],recent:[],previousReasons:[]})}),{});
 if(!resp.ok)throw Error('Deep slot unavailable '+id);const {items}=await resp.json();
 const seen=new Set([key(w.title)]),visible=[];for(const x of items){const k=key(x.title);if(visible.length>=3||seen.has(k))continue;visible.push(x);seen.add(k);}
 if(supplemental&&!visible.length)continue;
 const slotIndex=parseInt(hash('slot',s.k).slice(0,12),16)%(supplemental?visible.length:3),item=visible[slotIndex];
 results.push({id,source:src,mode:'deep',target:item?[item.title,item.year,item.mediaType]:null,reason:item?.reason||null,stratum,slotIndex,shownThisTab:visible.length});
 if(supplemental&&results.length===40)break;
}
if(results.length!==(supplemental?40:60))throw Error('Missing sample: '+results.length);
console.log(JSON.stringify(results.sort((a,b)=>a.id.localeCompare(b.id)),null,2));
