import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {loadALRuntimeSnapshot,verifyALAssets} from '../scripts/release-runtime-al.mjs';
const f=JSON.parse(await readFile(new URL('../data/releases/AL/smoke.json',import.meta.url),'utf8'));
let n=0, originalFetch=globalThis.fetch;
globalThis.fetch=async()=>Response.json({},{status:503});
async function call(path,body){
 const r=await worker.fetch(new Request('https://fixture.test'+path,{headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'AL-release-smoke-'+n++},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),{});
 assert.equal(r.status,200);return r.json();
}
async function context(work,mode){
 const b={work,mode,scope:'featured',trialWorks:[work]};
 const d=await call('/api/recommendations',b);
 return {...b,shown:d.items.map(x=>x.title),previousReasons:d.items.map(x=>[x.title,x.reasonToken||x.reason])};
}
test('AL compact reproducible release contains exactly 289 verified edges and all 74 built assets',async()=>{
 assert.equal((await loadALRuntimeSnapshot()).PERSONAL_FACET_AL.edges.length,289);
 await verifyALAssets();
});
for(const ex of f.examples)test('AL release actual guest choice '+ex.mode,async()=>{
 const c=await context(ex.work,ex.mode);
 const opts=(await call('/api/recommendations',{...c,facetPreview:{}})).facetPreview.choices;
 const chosen=opts.find(x=>x.savedId===ex.choice.savedId&&x.observationId===ex.choice.observationId);
 assert.ok(chosen);assert.equal(chosen.observation,ex.choice.observation);
 const first=(await call('/api/recommendations',{...c,facetPreview:{savedId:chosen.savedId,observationId:chosen.observationId}})).facetPreview.matches[0];
 assert.equal(first.work.id,ex.expected.id);assert.equal(first.sourceProof.reason,ex.expected.reason);
 assert.deepEqual(first.sourceProof.citations.map(x=>x.source),ex.expected.citationUrls);
});
test('AL actual inherited repair rejects old factual token, returns corrected comparison',async()=>{
 const w=(await call('/api/search?q='+encodeURIComponent(f.repair.currentChoice.savedTitle))).items.find(x=>x.id===f.repair.currentChoice.savedId);
 assert.ok(w);
 const c=await context(w,'idea'), p=await call('/api/recommendations',{...c,facetPreview:{}});
 assert.ok(p.facetPreview.choices.some(x=>x.observationId===f.repair.currentChoice.observationId));
 assert.equal((await call('/api/recommendations',{...c,facetPreview:{savedId:f.repair.oldChoice.savedId,observationId:f.repair.oldChoice.observationId}})).facetPreview.matches.length,0);
 const first=(await call('/api/recommendations',{...c,facetPreview:{savedId:f.repair.currentChoice.savedId,observationId:f.repair.currentChoice.observationId}})).facetPreview.matches[0];
 assert.equal(first.work.id,f.repair.targetId);assert.equal(first.sourceProof.reason,f.repair.reason);assert.deepEqual(first.sourceProof.citations.map(x=>x.source),f.repair.citationUrls);
});
