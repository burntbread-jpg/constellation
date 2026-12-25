/** Synthetic authenticated archive only: compare identical saved-title exclusion
 * sets planned/unrated vs completed5. No external service/network writes. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const [server,output,planFile='quality/personal-relevance-AA/profile-plan.json',...flags]=process.argv.slice(2),actualSearch=flags.includes('--actual-search');
if(!server||!output)throw Error('server output required');
const raw=fs.readFileSync(server,'utf8'),sha=x=>createHash('sha256').update(x).digest('hex'),instrument='/tmp/aa-analysis-'+process.pid+'.mjs';
fs.writeFileSync(instrument,raw+'\nexport {analyzeTaste,normalizeWork};\n');const {default:worker,analyzeTaste,normalizeWork}=await import(pathToFileURL(instrument));fs.unlinkSync(instrument);
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),plan=JSON.parse(fs.readFileSync(planFile)),safeID=w=>w.id||w.providerId||'catalog:'+w.canonicalKey;
const modeOrder=['discovery','story','mood','idea','visual','deep'],env={SUPABASE_URL:'https://fixture.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'synthetic-fixture-only',TRUST_SITES_IDENTITY_HEADERS:'true'};
if(plan.length!==30||new Set(plan.map(p=>p.id)).size!==30)throw Error('AA fixed profile count mismatch');
let profile=null,state=null,serial=0,savedRows=[],feedback=[],cache=[],writes=[];const sourceMap=new Map();
globalThis.fetch=async(input,init={})=>{const url=new URL(typeof input==='string'?input:input.url);if(url.hostname!=='fixture.supabase.test')return Response.json({error:'isolated upstream unavailable'},{status:503});const path=url.pathname.split('/rest/v1/')[1],method=init.method||'GET';
 if(path==='rpc/consume_api_rate_limit')return Response.json([{allowed:true,request_count:1,remaining:29}]);
 if(path==='archive_items'&&method==='GET')return Response.json(savedRows);
 if(path==='recommendation_feedback'&&method==='GET')return Response.json(feedback);
 if(path==='connections'&&method==='GET')return Response.json(cache);
 if(path==='profiles'&&method==='POST'||path==='rpc/save_connections'&&method==='POST'){writes.push({path,profile:profile.id,state});return new Response(null,{status:204});}
 if(/^(rpc\/|work_catalog)/.test(path||''))return Response.json([]);
 return Response.json([]);
};
const rowFor=(entry,state)=>{const w=cases[entry.index];if(!w||tuple(w)!==entry.edition||safeID(w)!==entry.id||w.creator!==entry.creator)throw Error('AA saved edition drift '+entry.edition);const work={...w,id:entry.id},analysis=analyzeTaste(normalizeWork(work),'',5);return {work_id:work.id,work_json:work,rating:state==='liked'?5:0,archive_state:state==='liked'?'completed':'planned',analysis_json:analysis};};
const searchCache=new Map();
async function getActualSeed(ref){const k=tuple(ref);if(!searchCache.has(k)){const r=await worker.fetch(new Request('https://fixture.test/api/search?q='+encodeURIComponent(ref.title),{headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'aa-search-'+serial++}}),env);if(!r.ok)throw Error('search '+r.status);const d=await r.json(),a=d.items.filter(x=>tuple(x)===k&&x.creator===ref.creator);if(a.length!==1)throw Error('actual exact search ambiguous '+k);searchCache.set(k,a[0]);}return searchCache.get(k);}
let rows=[];for(const p of plan){profile=p;const ref=cases[p.seedIndex];if(!ref||tuple(ref)!==p.seed||safeID(ref)!==p.seedId)throw Error('AA seed drift '+p.seed);const work=actualSearch?await getActualSeed(ref):{...ref,id:p.seedId};sourceMap.set(p.id,work);
 for(const s of ['neutral','liked']){state=s;savedRows=p.saved.map(x=>rowFor(x,s));feedback=[];cache=[];const shown=[],previousReasons=[];
 for(const mode of modeOrder){const discovery=mode==='discovery',body={work,mode:discovery?'deep':mode,scope:discovery?'discovery':'featured',shown:shown.slice(-18),previousReasons};
 const r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'aa-'+serial++,'oai-authenticated-user-id':'synthetic-aa-'+p.id},body:JSON.stringify(body)}),env);if(!r.ok)throw Error(p.id+' '+s+' '+mode+' '+r.status+' '+await r.text());const data=await r.json();
 for(const item of data.items){shown.push(item.title);previousReasons.push([item.title,item.reasonToken||item.reason]);}
 rows.push({profileId:p.id,group:p.group,seed:p.seed,seedId:p.seedId,actualSourceId:work.id,mode,focus:p.mode===mode,state,archiveSignals:data.diagnostics?.archiveSignals||0,excludedSaved:data.diagnostics?.excludedSaved||0,items:(data.items||[]).map(x=>({id:x.id,edition:tuple(x),title:x.title,creator:x.creator,reason:x.reason,receipt:x.reasonEvidence?.receipt||null,status:x.reasonEvidence?.status||null,citations:x.reasonEvidence?.citations||[],archiveMatch:x.archiveMatch||null,similarity:x.similarity,personalization:x.personalization,sharedTags:x.sharedTags,mediaType:x.mediaType,year:x.year}))});
 }}
}
const summary={profileCount:plan.length,actualSearch,serverSha:sha(raw),planSha:sha(fs.readFileSync(planFile)),rows,writes};
fs.writeFileSync(output,JSON.stringify(summary,null,2)+'\n');console.log('profiles',plan.length,'decks',rows.length,'synthetic writes',writes.length,'liked profile signals',rows.filter(r=>r.state==='liked'&&r.archiveSignals>0).length,'neutral with signals',rows.filter(r=>r.state==='neutral'&&r.archiveSignals>0).length);
