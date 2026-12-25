import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const refs=JSON.parse(readFileSync(new URL('../dist/client/work-reference.json',import.meta.url)));
const get=(title,year)=>{const r=refs.find(w=>w.title===title&&(!year||w.year===year)&&!w.searchOnly);assert.ok(r,title);return {...r,id:r.id||r.providerId||'catalog:'+(r.canonicalKey||r.mediaType.toLowerCase()+':'+r.title.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase()+':'+r.year)}};
const family=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사'].map(t=>get(t));
const sf=['공각기동대','매트릭스','블레이드 러너','가타카','신세기 에반게리온'].map(t=>get(t));
const seed=get('인터스텔라',2014);
let call=0;
const request=(path,body,env={},headers={})=>worker.fetch(new Request('https://fixture.test/api/'+path,{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'guest-trial-'+call++,...headers},body:JSON.stringify(body)}),env);
async function recommend(list,ext={},env={},headers={}){
 const res=await request('recommendations',{work:seed,mode:'deep',...(list!==undefined?{trialWorks:list}:{}),...ext},env,headers);assert.equal(res.status,200);return res.json();
}
const titles=data=>data.items.map(w=>w.title);
test('guest 0/1/3/5 real preferences change choices without merely excluding base cards, independent of session warmup',async()=>{
 const zero=await recommend(undefined),empty=await recommend([]);
 assert.deepEqual(zero,empty);
 for(const list of [family,sf]){
  assert.ok(list.every(w=>!titles(zero).includes(w.title)));
  for(const n of [1,3,5]){
   const d=await recommend(list.slice(0,n));
   assert.equal(d.trial.count,n);assert.equal(d.trial.signals,n);
   assert.equal(d.diagnostics.archiveSignals,n);
   assert.equal(d.items.length,3);
   assert.ok(d.items.some(w=>w.personalization>0&&w.archiveMatch));
   assert.notDeepEqual(titles(d),titles(zero));
   assert.ok(d.items.every(w=>!list.some(x=>x.title===w.title)&&w.mediaType!==seed.mediaType&&w.similarity>=.32));
   assert.deepEqual(await recommend(list.slice(0,n)),d);
  }
 }
 assert.notDeepEqual(titles(await recommend(family)),titles(await recommend(sf)));
 assert.deepEqual(await recommend(undefined),zero);
});
test('guest identities deduplicate exact aliases, keep other editions separate, and cap requests without accepting bogus rows',async()=>{
 const eva=get('신세기 에반게리온',1995),d=await recommend([eva,{...eva,id:'anilist:30',title:'Neon Genesis Evangelion'},family[0],{...family[1],id:'catalog:undefined'}]);
 assert.equal(d.trial.count,2);
 const film=get("작은 아씨들",2019),book=get("작은 아씨들",1868);assert.equal((await recommend([film,book])).trial.count,2);
 const oversized=await request('recommendations',{work:seed,trialWorks:Array(21).fill(family[0])});
 assert.equal(oversized.status,400);
 const malformed=await request('recommendations',{work:seed,trialWorks:'hello'});assert.equal(malformed.status,400);
 const spoof=await recommend([{...family[0],analysis:{tags:[{tag:'권력과 통제',score:1}]},myComment:'개인 메모',description:'권력과 통제',tags:['권력과 통제']}]);
 assert.equal(spoof.trial.count,1);
 assert.deepEqual(spoof.trial.tags,(await recommend([family[0]])).trial.tags);
 const hidden=await recommend(family,{trialHidden:[(await recommend(family)).items[0].title]});
 assert.ok(!titles(hidden).includes((await recommend(family)).items[0].title));
});
test('guest preference request performs no archive/graph writes; authenticated preference ignores browser-supplied list',async()=>{
 const old=globalThis.fetch,env={SUPABASE_URL:'https://fixture.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'fake',TRUST_SITES_IDENTITY_HEADERS:'true'};
 const calls=[];
 globalThis.fetch=async(input,init={})=>{
   const url=new URL(String(input));const path=url.pathname.split('/rest/v1/')[1];calls.push({path,method:init.method||'GET',body:init.body});
   if(path==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,request_count:1,remaining:29}]);
   if(path==='profiles'||path==='rpc/save_connections')return new Response(null,{status:204});
   return Response.json([]);
 };
 try{
  const g=await recommend(family,{},env);
  assert.equal(g.trial.signals,5);
  assert.ok(calls.every(x=>x.method==='GET'||x.path==='rpc/consume_api_rate_limit'||x.path==='rpc/search_work_catalog'||x.path==='rpc/match_work_catalog'),JSON.stringify(calls.map(x=>[x.path,x.method])));
  calls.length=0;
  const headers={'oai-authenticated-user-id':'trial-test-reader'};
  const a=await recommend(undefined,{},env,headers),b=await recommend(family,{},env,headers);
  assert.deepEqual(titles(a),titles(b));assert.equal(b.diagnostics.archiveSignals,0);assert.ok(!b.trial);
 }finally{globalThis.fetch=old}
});
test('explicit trial import adds only absent items, protects old rating and note, handles race, and rejects guest/invalid confirmation',async()=>{
 const oldFetch=globalThis.fetch,env={SUPABASE_URL:'https://fixture.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'fake',TRUST_SITES_IDENTITY_HEADERS:'true'};
 const existingId=family[0].id,initial={work_id:existingId,work_json:family[0],rating:2,my_comment:'keep this existing private note'};
 const archive=new Map([[existingId,initial]]),works=new Map(),calls=[];
 let race=false;
 globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input)),path=url.pathname.split('/rest/v1/')[1],method=init.method||'GET',body=init.body===undefined?undefined:JSON.parse(init.body),prefer=init.headers?.prefer;
  calls.push({path,method,body,prefer});
  if(path==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,request_count:1,remaining:29}]);
  if(path==='archive_items'&&method==='GET')return Response.json([...archive.values()]);
  if(path==='profiles'&&method==='POST'){assert.match(prefer,/ignore-duplicates/);return new Response(null,{status:204})}
  if(path==='works'&&method==='POST'){assert.match(prefer,/ignore-duplicates/);if(!works.has(body.id))works.set(body.id,body);return new Response(null,{status:204})}
  if(path==='works'&&method==='GET')return Response.json([works.get(url.searchParams.get('id').slice(3))].filter(Boolean));
  if(path==='archive_items'&&method==='POST'){
    assert.match(prefer,/ignore-duplicates/);assert.match(prefer,/return=representation/);
    if(race){archive.set(body.work_id,{...body,rating:1,my_comment:'concurrent save wins'});race=false;return Response.json([])}
    if(archive.has(body.work_id))return Response.json([]);
    archive.set(body.work_id,body);return Response.json([{work_id:body.work_id}]);
  }
  if(path==='taste_tags'&&method==='POST'){assert.match(prefer,/ignore-duplicates/);return new Response(null,{status:204})}
  throw Error('unexpected fake DB call '+path);
 };
 try{
  const payload={trialImport:true,confirmation:'IMPORT_LIKED_5',trialWorks:family.slice(0,2)};
  assert.equal((await request('archive',payload,env)).status,401);
  const headers={'oai-authenticated-user-id':'trial-test-reader'};
  assert.equal((await request('archive',{...payload,confirmation:'NO'},env,headers)).status,400);
  assert.equal(archive.size,1);
  const r=await request('archive',payload,env,headers);assert.equal(r.status,200);const d=await r.json();assert.equal(d.added,1);assert.equal(d.existing,1);
  assert.equal(archive.size,2);assert.deepEqual(archive.get(existingId),initial);assert.ok([...archive.values()].some(x=>x.rating===5&&x.my_comment===''));
  const repeated=await (await request('archive',payload,env,headers)).json();assert.equal(repeated.added,0);assert.equal(repeated.existing,2);
  race=true;const raceResult=await (await request('archive',{...payload,trialWorks:[family[2]]},env,headers)).json();
  assert.equal(raceResult.existing,1);assert.ok([...archive.values()].some(x=>x.my_comment==='concurrent save wins'&&x.rating===1));
  assert.ok(!calls.some(c=>c.path==='rpc/save_archive_analysis'||c.method==='PATCH'||c.method==='DELETE'));
 }finally{globalThis.fetch=oldFetch}
});
