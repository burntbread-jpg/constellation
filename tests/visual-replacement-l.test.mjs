import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import worker from '../dist/server/index.js';import {catalogCases,tuple} from '../scripts/edition-evidence-ledger.mjs';import {visualReplacementLedgerL} from '../scripts/visual-replacement-ledger-l.mjs';
const D='quality/visual-replacement-l/',read=n=>JSON.parse(fs.readFileSync(D+n)),refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),blocked=JSON.parse(fs.readFileSync('src/server/catalog-exclusions.json')).map(x=>x.id),q=read('queue.json').flatMap(x=>x.rows),ledger=await visualReplacementLedgerL(refs,[...blocked,...refs.filter(x=>x.catalogStatus==='quarantined'||x.directOnly).map(x=>x.id).filter(Boolean)],blocked);
const base=JSON.parse(fs.readFileSync('quality/visual-replacement-k/final-replay.json'));
let call=0;
async function play(seed,{id=null,preview=true,extra={}}={}){
 const work={...seed,id:id||seed.id||seed.providerId||'catalog:'+seed.canonicalKey},seen=[],previousReasons=[],ip='fixture-l-'+(++call);
 for(const mode of ['deep','story','mood','idea','visual']){
  const response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':ip},body:JSON.stringify({work,mode,scope:'featured',shown:seen,previousReasons,modePreview:preview?'v130':undefined,...(mode==='visual'?extra:{})})}),{});assert.equal(response.status,200);const data=await response.json();
  if(mode==='visual')return data;
  for(const x of data.items){assert.ok(!x.modeEvidence?.replacementL&&!x.modeEvidence?.legacyAuditL);seen.push(x.title);previousReasons.push([x.title,x.reason]);}
 }
}
test('L 68 actual exposed weak rows include all 18 previously unresolved K rows and no protected K/J records',()=>{
 assert.equal(q.length,68);assert.equal(new Set(q.map(x=>x.row)).size,68);assert.equal(q.filter(x=>x.legacyKRow!==null).length,18);
 for(const a of q){const r=base.visual[a.row-1];assert.equal(a.source,r.source);assert.equal(a.sourceId,r.sourceId);assert.equal(a.oldTarget,r.target);assert.equal(a.oldTargetId,r.targetId);assert.equal(a.oldReason,r.reason);assert.ok(!r.replacementK&&!r.legacyAuditK&&!r.legacyAudit);}
 for(const edge of ledger.admitted){const row=q.find(x=>x.row===edge.row);assert.ok(row);assert.ok(edge.visualA?.url.startsWith('https://')&&edge.visualB?.url.startsWith('https://'));assert.notEqual(row.oldTarget,edge.target);const target=refs.find(w=>tuple(w)===edge.target);assert.ok(target.posterUrl&&target.creator&&!target.directOnly&&target.catalogStatus!=='quarantined');}
});
test('L actual API serves a checked exact candidate in preview and respects source impostor, already exposed and stable conditions',async(t)=>{
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
  const candidates=ledger.admitted.filter(x=>!x.specialSource&&!x.identityRepaired),chosen=candidates.find(x=>x.row===169)||candidates[0];if(!chosen){t.skip('No complete L admission yet');return;}
  const row=q.find(x=>x.row===chosen.row),seed=cases.find(w=>tuple(w)===row.source);
  const data=await play(seed),card=data.items.find(x=>x.modeEvidence?.replacementL?.row===row.row);assert.ok(card);assert.equal(tuple(card),chosen.target);assert.equal(card.modeEvidence.citations.length,2);assert.equal(card.modeEvidence.method,'edition-form-replacement-l');
  const impostor=await play(seed,{id:'fixture:wrong-edition'});assert.ok(!impostor.items.some(x=>x.modeEvidence?.replacementL));
  const stable=await play(seed,{preview:false});assert.ok(!stable.items.some(x=>x.modeEvidence?.replacementL));
  const exposed=await play(seed,{extra:{exposed:[chosen.target.split('|').slice(2).join('|')]}});assert.ok(!exposed.items.some(x=>x.modeEvidence?.replacementL?.row===row.row));
 }finally{globalThis.fetch=f;}
});
test('L accepts an exact selected direct-only/no-poster source only without making it a recommendation destination',async(t)=>{
 const x=ledger.admitted.find(x=>x.specialSource);if(!x){t.skip('No independently admitted special source');return;}
 const row=q.find(y=>y.row===x.row),seed=cases.find(w=>tuple(w)===row.source),f=globalThis.fetch;
 assert.ok(seed.directOnly||!seed.posterUrl);assert.ok(seed.creator);
 globalThis.fetch=async()=>Response.json({},{status:503});try{
  const r=await play(seed),card=r.items.find(y=>y.modeEvidence?.replacementL?.row===row.row);assert.ok(card);assert.equal(tuple(card),x.target);
  const wrong=await play({...seed,creator:'검증되지 않은 동명 창작자'});assert.ok(!wrong.items.some(y=>y.modeEvidence?.replacementL?.row===row.row));
  assert.ok(!ledger.admitted.some(e=>e.target===row.source));
 }finally{globalThis.fetch=f;}
});
test('L independently established source-link discrepancy cannot preserve a misleading earlier strict receipt',()=>{
 const receipts=read('receipt-quarantine.json').entries;
 for(const x of receipts){assert.ok(!ledger.admitted.some(y=>y.id===x.id));assert.ok(ledger.decisions.find(y=>y.row===x.row)?.candidates.some(y=>y.id===x.id&&y.rejected.startsWith('independent source-link correction')));}
 const improved=ledger.admitted.find(x=>x.row===632);
 if(improved){assert.equal(improved.visualA.url,'https://image.aladin.co.kr/product/54/44/letslook/8952889991_f.jpg');assert.ok(improved.specialSource);}
});
test('L separates direct-only source eligibility from hard blocked catalog IDs and never relaxes the destination blacklist',async()=>{
 const edge=ledger.admitted.find(x=>x.row===632);assert.ok(edge,'independently corrected Yotsuba visual source receipt is expected');
 const row=q.find(y=>y.row===632),seed=cases.find(w=>tuple(w)===row.source);assert.ok(seed.directOnly);
 const blockedDest=[...blocked,...refs.filter(x=>x.catalogStatus==='quarantined'||x.directOnly).map(x=>x.id).filter(Boolean)];
 assert.ok(blockedDest.includes(row.sourceId));assert.ok(!blocked.includes(row.sourceId));
 const blockedSourceLedger=await visualReplacementLedgerL(refs,blockedDest,[...blocked,row.sourceId]);
 assert.ok(!blockedSourceLedger.admitted.some(x=>x.row===632));
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
  const data=await play(seed),card=data.items.find(x=>x.modeEvidence?.replacementL?.row===632);
  assert.ok(card);assert.equal(card.id,'anilist:199');assert.equal(tuple(card),'ANIME|2001|센과 치히로의 행방불명');
  assert.ok(!ledger.admitted.some(x=>x.target===row.source));
 }finally{globalThis.fetch=f;}
});
test('L exact original manga and 1865 illustrated work IDs resolve only their proven creator/edition and actual search aliases',async()=>{
 const examples=[
  {row:764,ids:['anilist:55096','catalog:manga:은수저:series'],target:'ANIME|1984|바람계곡의 나우시카'},
  {row:844,ids:['wikidata:Q92640','catalog:book:이상한나라의앨리스:series'],target:'TV|2021|오징어 게임'}
 ];
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
  for(const e of examples){
   const row=q.find(x=>x.row===e.row),seed=cases.find(w=>tuple(w)===row.source),accepted=ledger.admitted.find(x=>x.row===e.row);assert.ok(accepted?.identityRepaired);
   for(const id of e.ids){
    const data=await play(seed,{id}),card=data.items.find(x=>x.modeEvidence?.replacementL?.row===e.row);assert.ok(card,seed.title+' exact '+id);assert.equal(tuple(card),e.target);
   }
   const wrong=await play({...seed,creator:'검증되지 않은 동명이인'},{id:e.ids[0]});assert.ok(!wrong.items.some(x=>x.modeEvidence?.replacementL?.row===e.row));
  }
 }finally{globalThis.fetch=f;}
});
test('L fresh independent factual nonpass quarantines the precise new candidate while retaining the original audit score',async()=>{
 const qf=read('post-review-exclusions.json'),x=qf.entries[0],rated=read(qf.ratings).find(y=>y.id===x.slot);assert.equal(rated.grade,'partial');
 assert.ok(!ledger.admitted.some(y=>y.id===x.id));assert.ok(ledger.decisions.find(y=>y.row===x.row).candidates.some(z=>z.id===x.id&&z.rejected.startsWith('fresh review')));
 const row=q.find(y=>y.row===x.row),seed=cases.find(w=>tuple(w)===row.source),f=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({},{status:503});try{
  const data=await play(seed);assert.ok(!data.items.some(y=>y.modeEvidence?.replacementL?.id===x.id));
 }finally{globalThis.fetch=f;}
});
