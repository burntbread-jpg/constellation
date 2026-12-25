import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {visualLegacyAttestations} from '../scripts/visual-legacy-attestation.mjs';
import {visualLegacyFacts,expandVisualLegacyKeys} from '../scripts/visual-legacy-facts.mjs';
import {catalogCases,tuple} from '../scripts/edition-evidence-ledger.mjs';
import worker from '../dist/server/index.js';
const D='quality/visual-legacy-audit/';
const r=f=>JSON.parse(fs.readFileSync(D+f));
const cases=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));
const frozen=r('frozen-manifest.json');
const baseline=r('baseline-replay.json');
const afterJ=r('final-replay.json');
const kRows=fs.existsSync('quality/visual-replacement-k/queue.json')?new Set(JSON.parse(fs.readFileSync('quality/visual-replacement-k/queue.json')).flatMap(x=>x.rows.map(r=>r.row))):new Set();
const lRows=fs.existsSync('quality/visual-replacement-l/queue.json')?JSON.parse(fs.readFileSync('quality/visual-replacement-l/queue.json')).flatMap(x=>x.rows):[];
const lExact=old=>lRows.find(x=>x.source===old.source&&x.sourceId===old.sourceId&&x.oldTarget===old.target&&x.oldTargetId===old.targetId&&x.oldReason===old.reason);
function assertKScopedDeck(items,idx){
 let i=0;for(const old of afterJ.visual.filter(z=>z.seedIndex===idx)){
  if(kRows.has(old.row)&&items.kHolds?.some(x=>x.row===old.row))continue;
  const l=lExact(old);if(l&&items.lHolds?.some(x=>x.row===l.row))continue;
  const next=items[i++];assert.ok(next,'missing original slot '+old.row);
  if(kRows.has(old.row)&&next.modeEvidence?.replacementK?.row===old.row)continue;
  if(l&&next.modeEvidence?.replacementL?.row===l.row)continue;
  assert.deepEqual([next.id,tuple(next)],[old.targetId,old.target]);
 }assert.equal(i,items.length);
}
const keys=visualLegacyAttestations(),facts=visualLegacyFacts();
const modes=['deep','story','mood','idea','visual'];
async function run(w,index,preview=true,sourceOverride=null){
 const work={...w,id:sourceOverride||w.id||w.providerId||'catalog:'+w.canonicalKey},shown=[],previousReasons=[];
 for(const mode of modes){
  const rr=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'fixture-'+index},body:JSON.stringify({work,mode,scope:'featured',shown,previousReasons,modePreview:preview?'v130':undefined})}),{});
  assert.equal(rr.status,200);
  const data=await rr.json(),items=data.items;items.kHolds=data.diagnostics?.visualHeldK||[];items.lHolds=data.diagnostics?.visualHeldL||[];
  if(mode!=='visual')for(const x of items){assert.ok(!x.modeEvidence?.legacyAudit);shown.push(x.title);previousReasons.push([x.title,x.reason]);}
  else return items;
 }
}
test('Frozen 502-pair queue matches 536 real baseline rows and stable denominator',()=>{
 const byRow=new Map(baseline.visual.map(x=>[x.row,x])),all=Object.values(frozen.cohorts).flatMap(c=>r(c.file));
 assert.equal(all.length,502);assert.equal(new Set(all.map(x=>x.id)).size,502);assert.equal(all.flatMap(x=>x.exposures).length,536);
 for(const x of all)for(const e of x.exposures){const z=byRow.get(e.row);assert.equal(e.source,z.source);assert.equal(e.target,z.target);assert.equal(e.reason,z.reason);assert.equal(z.hasBilateralForm,false);}
 assert.equal(baseline.visual.length,929);assert.equal(baseline.decks,3336);assert.equal(baseline.seeds,556);
});
test('Independent audit citations go to exact original reason and ID only, never change ranking or other mode proof',async()=>{
 if(!keys.length)return; // ledger may be audit-only: deployment admission is not assumed.
 const originalFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const sample=keys;
  for(const [k,approved] of sample){
   const [source,id,target,targetId,reason]=JSON.parse(k),idx=cases.findIndex(w=>tuple(w)===source&&(w.id||w.providerId||'catalog:'+w.canonicalKey)===id);
   assert.ok(idx>=0,source);
   const items=await run(cases[idx],idx);
   const card=items.find(x=>x.id===targetId&&tuple(x)===target);assert.ok(card,target);
   assert.equal(card.reason,reason);assert.equal(card.modeEvidence.legacyAudit,approved.auditId);
   for(const e of [source,target])assert.ok(card.modeEvidence.citations.some(c=>c.edition===e&&c.facet==='form'));
   assertKScopedDeck(items,idx);
  }
  const [source,id,target,targetId]=JSON.parse(sample[0][0]),i=cases.findIndex(w=>tuple(w)===source&&(w.id||w.providerId||'catalog:'+w.canonicalKey)===id);
  const impostor=await run(cases[i],i,true,'fixture:wrong-edition');assert.ok(!impostor.some(x=>x.modeEvidence?.legacyAudit));
  const stable=await run(cases[i],i,false);assert.ok(!stable.some(x=>x.modeEvidence?.legacyAudit));
 }finally{globalThis.fetch=originalFetch;}
});

test('Exact factual copy corrections affect only checked VISUAL receipt, not strict grading or rank',async()=>{
 const previous=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const evaluated=new Map();
  for(const [key,rules] of facts){
    const [source,id,target,targetId,original]=JSON.parse(key);
    const seed=cases.findIndex(w=>tuple(w)===source&&(w.id||w.providerId||'catalog:'+w.canonicalKey)===id);
    assert.ok(seed>=0);
    if(!evaluated.has(seed))evaluated.set(seed,await run(cases[seed],seed));
    const items=evaluated.get(seed),found=items.find(x=>x.id===targetId&&tuple(x)===target);
    const oldRow=afterJ.visual.find(x=>x.seedIndex===seed&&x.targetId===targetId&&x.target===target),originalRow=oldRow?.row;
    const l=oldRow&&lExact(oldRow);
    if(!found&&l){assert.ok(items.some(x=>x.modeEvidence?.replacementL?.row===l.row)||items.lHolds?.some(x=>x.row===l.row));assertKScopedDeck(items,seed);continue;}
    if(!found&&kRows.has(originalRow)){assert.ok(items.some(x=>x.modeEvidence?.replacementK?.row===originalRow)||items.kHolds?.some(x=>x.row===originalRow));assertKScopedDeck(items,seed);continue;}
    assert.ok(found,target);
    const expected=rules.reduce((t,r)=>t.replaceAll(r.old,r.replacement),original);
    assert.equal(found.reason,expected);assert.notEqual(found.reason,original);
    assert.equal(found.modeEvidence.legacyAudit,undefined);
    assert.deepEqual(found.modeEvidence.legacyFactCorrections.map(x=>x.id),rules.map(x=>x.id));
    assertKScopedDeck(items,seed);
    for(const r of rules)assert.ok(!JSON.stringify(found.modeEvidence.details||[]).includes(r.old));
  }
 }finally{globalThis.fetch=previous;}
});

test('Actual search UI canonical alias is attested only for the exact catalog provider identity',async()=>{
 const previous=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
  const widened=new Map(expandVisualLegacyKeys(keys,refs));
  const ref=refs.find(w=>tuple(w)==='FILM|2004|이터널 선샤인'&&w.providerId==='tmdb:movie:38');
  assert.ok(ref.canonicalKey);const id='catalog:'+ref.canonicalKey;
  const idx=cases.findIndex(w=>tuple(w)===tuple(ref)),original=baseline.visual.find(x=>x.row===95);
  const exact=JSON.stringify([original.source,id,original.target,original.targetId,original.reason]);
  assert.ok(widened.has(exact));
  const items=await run(cases[idx],idx,true,id);const result=items.find(x=>tuple(x)===original.target);
  assert.equal(result.modeEvidence.legacyAudit,widened.get(exact).auditId);
  const fake=await run(cases[idx],idx,true,'tmdb:movie:123456789');
  assert.ok(!fake.some(x=>x.modeEvidence?.legacyAudit));
 }finally{globalThis.fetch=previous;}
});
