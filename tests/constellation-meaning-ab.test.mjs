import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const refs=JSON.parse(readFileSync(new URL('../dist/client/work-reference.json',import.meta.url)));
const get=(title,year)=>{const r=refs.find(w=>w.title===title&&w.year===year);assert.ok(r,title);return {...r,id:r.id||r.providerId||'catalog:'+(r.canonicalKey||r.mediaType.toLowerCase()+':'+r.title.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase()+':series')}};
const eva=get('신세기 에반게리온',1995),madoka=get('마법소녀 마도카 마기카',2011),lost=get('로스트 인 트랜슬레이션',2003),never=get('나를 보내지 마',2005);
const jane=get('제인 에어',1847),portrait=get('타오르는 여인의 초상',2019);
const saved=[eva,madoka,lost,never];
const guestPath='/api/constellation/associations';
const authId='12345678-1234-4234-9234-123456789abc',otherId='12345678-1234-4234-9234-123456789abd';
let n=0;
const request=(path,body,env={},headers={},method=body===undefined?'GET':'POST')=>worker.fetch(new Request('https://fixture.test'+path,{method,headers:{'content-type':'application/json','cf-connecting-ip':'meaning-ab-'+n++,...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);
const call=async list=>{const response=await request(guestPath,{trialWorks:list});assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');return response.json()};
const verify=(d,works)=>{for(const a of d.associations){assert.ok(works.some(w=>w.id===a.sourceId&&w.title===a.sourceTitle));assert.ok(works.some(w=>w.id===a.targetId&&w.title===a.targetTitle));assert.notEqual(a.sourceId,a.targetId);assert.ok(['story','mood','idea'].includes(a.mode));assert.equal(a.status,'source-checked');assert.ok(a.reason.length>60);for(const ed of [a.sourceEdition,a.targetEdition])assert.ok(a.citations.some(c=>c.edition===ed&&c.source.startsWith('https://')&&c.label&&c.anchor));}assert.equal(new Set(d.associations.map(a=>JSON.stringify([a.mode,...[a.sourceId,a.targetId].sort()]))).size,d.associations.length)};
test('saved exact editions yield checked specific STORY/MOOD/IDEA, stable order, and no recommendation-only targets',async()=>{
 const d=await call(saved);assert.deepEqual(d.associationSummary,{works:4,paired:4,verifiedConnections:3,displayedConnections:3});
 assert.deepEqual(d.associations.map(a=>a.mode),['story','mood','idea']);verify(d,saved);
 assert.deepEqual(await call([...saved].reverse()),d);
 assert.ok(d.associations.every(a=>a.reason.includes('《')||a.reason.includes('신지')));
 const jp=await call([jane,portrait]);assert.equal(jp.associations.length,1);assert.equal(jp.associations[0].mode,'idea');verify(jp,[jane,portrait]);
 assert.match(jp.associations[0].reason,/로체스터/);assert.match(jp.associations[0].reason,/엘로이즈/);
});
test('empty / one / unrelated saved works, unknown provider, duplicate, wrong year/creator and wrong adaptation cannot yield a checked connection',async()=>{
 assert.deepEqual(await call([]),{associations:[],associationSummary:{works:0,paired:0,verifiedConnections:0,displayedConnections:0}});
 assert.equal((await call([eva])).associations.length,0);assert.equal((await call([jane,lost])).associations.length,0);
 assert.equal((await call([eva,{...madoka,year:2012}])).associations.length,0);
 assert.equal((await call([eva,{...madoka,creator:'다른 감독'}])).associations.length,0);
 assert.equal((await call([eva,{...madoka,id:'catalog:undefined'}])).associations.length,0);
 const wrong=await call([eva,{...madoka,id:'anilist:99999999',title:'다른 작품'}]);assert.equal(wrong.associations.length,0);
 const duplicates=await call([eva,eva,madoka,madoka]);assert.equal(duplicates.associationSummary.works,2);assert.equal(duplicates.associations.length,1);
 const removed=await call(saved.filter(w=>w.id!==eva.id));assert.ok(removed.associations.every(a=>a.sourceId!==eva.id&&a.targetId!==eva.id));
 assert.equal((await request(guestPath,{trialWorks:Array(21).fill(eva)})).status,400);
 assert.equal((await request(guestPath,{trialWorks:'not array'})).status,400);
 assert.equal((await request(guestPath)).status,405);
 assert.equal((await request(guestPath,{trialWorks:saved},{},{origin:'https://other.test'})).status,403);
 const spoof=await call(saved.map(w=>({...w,myComment:'private fixture record',analysis:{private:'private fixture record'},tags:['fake claim']})));
 assert.doesNotMatch(JSON.stringify(spoof),/private fixture|fake claim/);assert.deepEqual(spoof,await call(saved));
});
test('authenticated saved graph only uses account-owned rows; association facts ignore private notes and generic graph scores, preserve graph, do not write saved data',async()=>{
 const env={SUPABASE_URL:'https://fixture.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'fake',TRUST_SITES_IDENTITY_HEADERS:'true'};
 const row=w=>({work_id:w.id,work_json:{...w,release_year:w.year,media_type:w.mediaType},rating:4,my_comment:'OWNER PRIVATE NOTE',analysis_json:{tags:[{tag:'기억',score:.9}]},created_at:'2026-12-25'});
 const collections={[authId]:saved.map(row),[otherId]:[jane,portrait].map(row)};
 const original=JSON.stringify(collections),old=globalThis.fetch,calls=[];
 globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input)),path=url.pathname.split('/rest/v1/')[1],method=init.method||'GET',body=init.body===undefined?undefined:JSON.parse(init.body);calls.push({path,method,body,url:String(url)});
  if(path==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,request_count:1,remaining:29}]);
  if(path==='archive_items')return Response.json(collections[url.searchParams.get('user_id').slice(3)]||[]);
  if(path==='rpc/taste_similarity_edges')return Response.json(body.p_user_id===authId?[{source_work_id:eva.id,target_work_id:lost.id,similarity:.9},{source_work_id:eva.id,target_work_id:jane.id,similarity:.99}]:[]);
  if(path==='connections')return Response.json(url.searchParams.get('user_id')==='eq.'+authId?[{from_work_id:eva.id,to_work_id:lost.id,connection_type:'mood:v3',reason:'OLD GENERIC EDGE',score:.91,shared_tags:['기억']}]:[]);
  throw Error('Unexpected DB operation '+path);
 };
 try{
  const headers={'oai-authenticated-user-id':authId};
  const r=await request('/api/constellation',undefined,env,headers);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  const d=await r.json();assert.equal(d.engine,'constellation-graph-v2');assert.equal(d.nodes.length,4);assert.equal(d.edges.length,1);assert.equal(d.edges[0].reason,'OLD GENERIC EDGE');
  assert.equal(d.nodes[0].myComment,'OWNER PRIVATE NOTE');assert.equal(d.associations.length,3);verify(d,saved);
  assert.doesNotMatch(JSON.stringify(d.associations),/OWNER PRIVATE NOTE|OLD GENERIC EDGE/);
  const other=await (await request('/api/constellation',undefined,env,{'oai-authenticated-user-id':otherId})).json();
  assert.equal(other.nodes.length,2);assert.equal(other.associations.length,1);verify(other,[jane,portrait]);assert.ok(!other.associations.some(a=>a.sourceId===eva.id||a.targetId===eva.id));
  assert.equal((await request(guestPath,{trialWorks:[jane,portrait]},env,headers)).status,409);
  assert.equal((await request('/api/constellation',undefined,env)).status,401);
  assert.ok(calls.every(c=>c.method==='GET'||['rpc/consume_api_rate_limit','rpc/taste_similarity_edges'].includes(c.path)));
  assert.equal(JSON.stringify(collections),original);
 }finally{globalThis.fetch=old}
});
test('independently reviewed archive-only relations actually appear on the original fixed synthetic collections, with all earlier comparisons retained',async()=>{
 const root=new URL('../quality/constellation-meaning-AB/',import.meta.url);
 const baseline=JSON.parse(readFileSync(new URL('fixed30-baseline-replay.json',root)));
 const plan=JSON.parse(readFileSync(new URL('../quality/personal-relevance-AA/profile-plan.json',import.meta.url)));
 const approved=new Set();
 for(let i=1;i<=4;i++){
  const props=JSON.parse(readFileSync(new URL('proposals-'+i+'.json',root))),votes=JSON.parse(readFileSync(new URL('ratings-'+i+'.json',root)));
  for(const p of props)if(votes.find(v=>v.id===p.id)?.grade==='strict')approved.add(p.id);
 }
 const repair=JSON.parse(readFileSync(new URL('repair-ratings-1.json',root)));for(const r of repair)if(r.grade==='strict')approved.add(r.id);
 assert.equal(approved.size,16);
 let covered=0,links=0,paired=0;const seen=new Set();
 for(const p of plan){
  const works=p.saved.map(item=>{const [type,year,title]=item.edition.split('|');const w=refs[item.index];assert.deepEqual([w.mediaType,String(w.year),w.title,w.creator],[type,year,title,item.creator]);return {...w,id:item.id}});
  const d=await call(works);verify(d,works);assert.equal(d.associationSummary.works,4);
  covered+=Number(d.associations.length>0);links+=d.associations.length;paired+=d.associationSummary.paired;
  for(const a of d.associations){for(const id of approved)if(a.id.startsWith('checked:'+id+':'))seen.add(id);assert.ok(!a.citations.some(c=>c.source.includes('archive.kodansha.us/volume/vinland-saga-6')))}
  const old=baseline.profiles.find(x=>x.id===p.id);
  for(const a of old.associations)assert.ok(d.associations.some(x=>x.id===a.id&&x.reason===a.reason),'lost checked relation '+a.id);
 }
 assert.equal(seen.size,16);assert.equal(covered,25);assert.equal(links,27);assert.equal(paired,51);
});
