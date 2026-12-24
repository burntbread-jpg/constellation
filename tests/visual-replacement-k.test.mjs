import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import worker from '../dist/server/index.js';import {catalogCases,tuple} from '../scripts/edition-evidence-ledger.mjs';import {visualReplacementLedgerK} from '../scripts/visual-replacement-ledger-k.mjs';
const d='quality/visual-replacement-k/',r=n=>JSON.parse(fs.readFileSync(d+n)),refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),blocked=JSON.parse(fs.readFileSync('src/server/catalog-exclusions.json')).map(x=>x.id);
const q=r('queue.json').flatMap(x=>x.rows),baseline=JSON.parse(fs.readFileSync('quality/visual-legacy-audit/final-replay.json')),ledger=await visualReplacementLedgerK(refs,blocked);
const prefix=['deep','story','mood','idea'];let fixtureRun=0;
async function play(seed,{id=null,extra={},preview=true,env={},auth=null}={}){
 const work={...seed,id:id||seed.id||seed.providerId||'catalog:'+seed.canonicalKey},shown=[],previousReasons=[],fixtureIp='fixture-k-'+(++fixtureRun);
 for(const mode of [...prefix,'visual']){
  const payload={work,mode,scope:'featured',shown,previousReasons,modePreview:preview?'v130':undefined,...(mode==='visual'?extra:{})};
  const rr=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':fixtureIp,...(auth?{'oai-authenticated-user-id':auth}:{})},body:JSON.stringify(payload)}),env);assert.equal(rr.status,200);const data=await rr.json();
  if(mode!=='visual'){assert.ok(!data.items.some(x=>x.modeEvidence?.replacementK||x.modeEvidence?.legacyAuditK));for(const x of data.items){shown.push(x.title);previousReasons.push([x.title,x.reason]);}}
  else return data;
 }
}
const knownRow=94,known=ledger.admitted.find(x=>x.row===knownRow);
test('K begins with a fixed 160-edition 162-exposure denominator and cannot replace prior double-attested J cards',()=>{
 assert.equal(q.length,162);assert.equal(new Set(q.map(x=>x.row)).size,162);
 for(const a of ledger.admitted){const old=q.find(x=>x.row===a.row);assert.ok(old);assert.ok(!baseline.visual[old.row-1].legacyAudit);assert.notEqual(a.target,old.oldTarget);assert.ok(a.visualA.url.startsWith('https://')&&a.visualB.url.startsWith('https://'));}
});
test('K actual recommendation API exposes a checked replacement only for the exact edition, not an impostor or stable session',async()=>{
 if(!known)return;
 const old=q.find(x=>x.row===knownRow),seed=cases.find(w=>tuple(w)===old.source);
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const d=await play(seed);const item=d.items.find(x=>x.modeEvidence?.replacementK?.row===knownRow);
  assert.ok(item);assert.equal(tuple(item),known.target);assert.equal(item.modeEvidence.method,'edition-form-replacement-k');assert.equal(item.modeEvidence.citations.length,2);assert.equal(item.modeEvidence.citations[0].edition,old.source);assert.equal(item.modeEvidence.citations[1].edition,known.target);
  const search=refs.find(x=>tuple(x)===old.source),alias=search.canonicalKey?'catalog:'+search.canonicalKey:old.sourceId;
  assert.ok((await play(seed,{id:alias})).items.some(x=>x.modeEvidence?.replacementK?.row===knownRow));
  assert.ok(!(await play(seed,{id:'fixture:wrong-edition'})).items.some(x=>x.modeEvidence?.replacementK));
  assert.ok(!(await play(seed,{preview:false})).items.some(x=>x.modeEvidence?.replacementK));
  assert.ok(!(await play(seed,{extra:{recent:[known.target.split('|').slice(2).join('|')]}})).items.some(x=>tuple(x)===known.target));
  assert.ok(!(await play(seed,{extra:{exposed:[known.target.split('|').slice(2).join('|')]}})).items.some(x=>x.modeEvidence?.replacementK?.row===knownRow));
 }finally{globalThis.fetch=f;}
});
test('K replacements respect account-bound saved/rejected candidate and never leak to another account',async()=>{
 if(!known)return;
 const old=q.find(x=>x.row===knownRow),seed=cases.find(w=>tuple(w)===old.source),target=refs.find(w=>tuple(w)===known.target);
 const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'local-test-only',TRUST_SITES_IDENTITY_HEADERS:'true'},uid='00000000-0000-4000-8000-000000000093',uid2='00000000-0000-4000-8000-000000000094';
 let scenario='empty';const f=globalThis.fetch;globalThis.fetch=async(raw)=>{
 const u=new URL(raw instanceof Request?raw.url:raw);if(u.hostname!=='fixture.invalid')return Response.json({},{status:503});const p=u.pathname.replace(/^\/rest\/v1\//,''),who=u.searchParams.get('user_id')?.replace(/^eq\./,'');
 if(p==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,remaining:29,request_count:1}]);
 if(p==='archive_items'&&who===uid&&scenario==='saved')return Response.json([{user_id:uid,work_id:known.targetId,work_json:{...target,id:known.targetId},archive_state:'completed',rating:5}]);
 if(p==='recommendation_feedback'&&who===uid&&scenario==='hide')return Response.json([{user_id:uid,from_work_id:old.sourceId,to_work_id:known.targetId,to_work_title_key:target.title,connection_mode:'visual',shared_tags:[],value:-1}]);
 return Response.json([]);
 };try{
  const get=auth=>play(seed,{env,auth});
  assert.ok((await get(uid)).items.some(x=>tuple(x)===known.target));
  scenario='saved';assert.ok(!(await get(uid)).items.some(x=>tuple(x)===known.target));assert.ok((await get(uid2)).items.some(x=>tuple(x)===known.target));
  scenario='hide';assert.ok(!(await get(uid)).items.some(x=>tuple(x)===known.target));assert.ok((await get(uid2)).items.some(x=>tuple(x)===known.target));
 }finally{globalThis.fetch=f;}
});
test('K holds an independently rejected non-visual comparison without padding the original deck',async()=>{
 const old=q.find(x=>x.row===1),seed=cases.find(w=>tuple(w)===old.source);
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const d=await play(seed);
  assert.ok(d.diagnostics.visualHeldK.some(x=>x.row===1));
  assert.ok(!d.items.some(x=>tuple(x)===old.oldTarget));
  assert.equal(d.items.length,2);
  assert.ok(!(await play(seed,{preview:false})).diagnostics?.visualHeldK);
 }finally{globalThis.fetch=f;}
});
test('K accepts a uniquely generated catalog reference only when the audited exact edition resolves',async()=>{
 const candidate=ledger.admitted.find(x=>x.row===761);assert.ok(candidate?.targetLocalAliasVerified);
 const old=q.find(x=>x.row===761),seed=cases.find(w=>tuple(w)===old.source);
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const d=await play(seed);const card=d.items.find(x=>x.modeEvidence?.replacementK?.row===761);
  assert.equal(tuple(card),'FILM|2014|인터스텔라');
  assert.equal(card.id,'catalog:film:인터스텔라:2014');
 }finally{globalThis.fetch=f;}
});
test('K independently verified manga identity maps a null legacy catalog ID to the exact public edition without migrating stable records',async()=>{
 const old=q.find(x=>x.row===878),seed=cases.find(w=>tuple(w)===old.source),candidate=ledger.admitted.find(x=>x.row===878);
 assert.equal(old.sourceId,'catalog:undefined');assert.ok(candidate.identityRepaired);assert.equal(candidate.targetId,'anilist:30011');
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  const d=await play(seed,{id:'catalog:manga:유유백서:series'});
  const card=d.items.find(x=>x.modeEvidence?.replacementK?.row===878);
  assert.equal(card?.id,'anilist:30011');assert.equal(tuple(card),'MANGA|1999|나루토');
  assert.ok(!(await play({...seed,creator:'검증되지 않은 동명이인'},{id:'catalog:manga:유유백서:series'})).items.some(x=>x.modeEvidence?.replacementK?.row===878));
 }finally{globalThis.fetch=f;}
});
test('fresh review does not let an older strict decision override a later exact fact or edition discrepancy',async()=>{
 const quarantine=r('post-review-exclusions.json').entries;
 for(const x of quarantine){assert.ok(!ledger.admitted.some(y=>y.id===x.id));assert.ok(ledger.decisions.find(y=>y.row===x.row).candidates.some(y=>y.id===x.id&&y.rejected.startsWith('fresh review')));}
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
  for(const x of quarantine){
   const old=q.find(y=>y.row===x.row),seed=cases.find(y=>tuple(y)===old.source),d=await play(seed);
   assert.ok(!d.items.some(y=>y.modeEvidence?.replacementK?.id===x.id));
   if(x.row===287&&ledger.admitted.some(y=>y.row===287)){
    const card=d.items.find(y=>y.modeEvidence?.replacementK?.row===287);assert.ok(card);assert.match(card.reason,/250W/);assert.doesNotMatch(card.reason,/촬영등이 아니라/);
   }
   if(x.row===794)assert.ok(!d.items.some(y=>y.modeEvidence?.replacementK?.row===794));
  }
 }finally{globalThis.fetch=f;}
});
