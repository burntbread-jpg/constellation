import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import worker from '../dist/server/index.js';import {visualPairLedger} from '../scripts/visual-pair-ledger.mjs';import {catalogCases,tuple} from '../scripts/edition-evidence-ledger.mjs';
const references=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(references);const blocked=JSON.parse(fs.readFileSync('src/server/catalog-exclusions.json')).map(x=>x.id);
const approved=await visualPairLedger(cases,blocked);
const mode=(w,m,e={})=>worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'vis-'+encodeURIComponent(w.title)+'-'+m},body:JSON.stringify({work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},mode:m==='discovery'?'deep':m,scope:m==='discovery'?'discovery':'featured',modePreview:'v130',...e})}),{}).then(async r=>{assert.equal(r.status,200);return (await r.json()).items});
test('new form evidence is exactly edition-bound, sourced on both sides and has a fixed 40-start scope',()=>{
 assert.equal(approved.focus.length,40);assert.ok(approved.pairs.length>10);const keys=new Set();for(const e of approved.pairs){const k=[e.a,e.b].sort().join('~~');assert.ok(!keys.has(k));keys.add(k);assert.ok(approved.focus.includes(e.a)||approved.focus.includes(e.b));for(const v of [e.visualA,e.visualB])assert.match(v.url,/^https:\/\//);}
});
test('VISUAL supplement through actual route: exact form on both sides, exclusions remain, no leakage into the other five modes',async()=>{
 const seed=cases.find(w=>tuple(w)==='TV|2025|에이리언: 어스'),candidate=cases.find(w=>tuple(w)==='FILM|2017|블레이드 러너 2049');
 // Use a mock offline provider, same API entry point with no auth/DB writes.
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
 const items=await mode(seed,'visual'),a=items.find(x=>x.title===candidate.title);assert.ok(a);assert.equal(a.modeEvidence.method,'edition-form-contrast');assert.ok(a.modeEvidence.citations.some(c=>c.edition===tuple(seed)));assert.ok(a.modeEvidence.citations.some(c=>c.edition===tuple(candidate)));assert.match(a.reason,/LED/);
 const visited=await mode(seed,'visual',{recent:[candidate.title]});assert.ok(!visited.some(x=>x.title===candidate.title));
 const wrong=await mode({...seed,id:'fixture:wrong-edition'},'visual');assert.ok(!wrong.some(x=>x.modeEvidence?.method==='edition-form-contrast'));
 for(const m of ['story','mood','idea','deep','discovery'])assert.ok(!(await mode(seed,m)).some(x=>x.modeEvidence?.method==='edition-form-contrast'));
 }finally{globalThis.fetch=f;}
});
test('existing exact VISUAL-only Birdman metadata can serve the 1956 BBC edition without admitting a new catalog start',async()=>{
 const jane=cases.find(w=>tuple(w)==='TV|1956|제인 에어');
 assert.equal(cases.some(w=>tuple(w)==='FILM|2014|버드맨'),false);
 assert.ok(approved.pairs.some(x=>x.a==='TV|1956|제인 에어'&&x.b==='FILM|2014|버드맨'));
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
 const x=(await mode(jane,'visual')).find(w=>w.title==='버드맨');assert.equal(x.id,'tmdb:movie:194662');assert.equal(x.year,2014);assert.equal(x.modeEvidence.citations[0].edition,'TV|1956|제인 에어');
 const visited=await mode(jane,'visual',{recent:['버드맨']});assert.ok(!visited.some(x=>x.id==='tmdb:movie:194662'));
 assert.ok(!(await mode({...jane,id:'fixture:other-jane-ever'},'visual')).some(x=>x.modeEvidence?.method==='edition-form-contrast'));
 }finally{globalThis.fetch=f;}
});
test('I holdout: false temporal, visual/plot and adaptation relations cannot re-enter through a legacy proof or reverse',async()=>{
 const rows=JSON.parse(fs.readFileSync('quality/reports/v130-i-holdout-factual-quarantine.json'));
 assert.equal(rows.length,5);
 const f=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
 for(const r of rows){
  const [s,t]=[r.source,r.target].map(([title,year,mediaType])=>cases.find(w=>w.title===title&&w.year===year&&w.mediaType===mediaType));assert.ok(s&&t);
  for(const [a,b] of [[s,t],[t,s]])assert.ok(!(await mode(a,'visual')).some(x=>tuple(x)===tuple(b)),tuple(a)+' → '+tuple(b));
 }
 }finally{globalThis.fetch=f;}
});
test('newly supplied VISUAL candidate obeys exact saved and hidden exclusions with account-bound synthetic REST/auth',async()=>{
 const seed=cases.find(w=>tuple(w)==='TV|2025|에이리언: 어스'),old=cases.find(w=>tuple(w)==='FILM|2017|블레이드 러너 2049');
 const id=old.id||old.providerId,env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'local-test-only',TRUST_SITES_IDENTITY_HEADERS:'true'};
 const uid='00000000-0000-4000-8000-000000000091',uid2='00000000-0000-4000-8000-000000000092';let scenario='empty';
 const f=globalThis.fetch;globalThis.fetch=async(raw,init={})=>{
   const u=new URL(raw instanceof Request?raw.url:raw);if(u.hostname!=='fixture.invalid')return Response.json({},{status:503});
   const p=u.pathname.replace(/^\/rest\/v1\//,''),who=u.searchParams.get('user_id')?.replace(/^eq\./,'');
   if(p==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,remaining:29,request_count:1}]);
   if(p==='archive_items'&&who===uid&&scenario==='saved')return Response.json([{user_id:uid,work_id:id,work_json:{...old,id},archive_state:'completed',rating:5}]);
   if(p==='recommendation_feedback'&&who===uid&&scenario==='hide')return Response.json([{user_id:uid,from_work_id:seed.id,to_work_id:id,to_work_title_key:old.title,connection_mode:'visual',shared_tags:[],value:-1}]);
   return Response.json([]);
 };try{
  const get=async user=>{const rr=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','oai-authenticated-user-id':user},body:JSON.stringify({work:seed,mode:'visual',scope:'featured',modePreview:'v130'})}),env);assert.equal(rr.status,200);return (await rr.json()).items;};
  assert.ok((await get(uid)).some(w=>w.id===id));
  scenario='saved';assert.ok(!(await get(uid)).some(w=>w.id===id));assert.ok((await get(uid2)).some(w=>w.id===id));
  scenario='hide';assert.ok(!(await get(uid)).some(w=>w.id===id));assert.ok((await get(uid2)).some(w=>w.id===id));
 }finally{globalThis.fetch=f;}
});
