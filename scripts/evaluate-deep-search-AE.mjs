/** Exact public search entrypoint, then the normal six-tab journey.
 * Failed/ambiguous exact searches count missing slots in fixed denominator. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const [server,output]=process.argv.slice(2),sha=x=>createHash('sha256').update(x).digest('hex'),worker=(await import(pathToFileURL(resolve(server)))).default;
const receipt=JSON.parse(fs.readFileSync('dist/client/search-editions-AE.json')),overlay=new Map(receipt.map(x=>[x.index,x])),refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),modes=['discovery','story','mood','idea','visual','deep'];if(cases.length!==556)throw Error('catalog drift');
const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/work-reference.js','utf8')+'\nexport {cardTitleKey}').toString('base64')),key=cardTitleKey(refs.filter(w=>!w.searchOnly));
globalThis.fetch=async()=>Response.json({error:'isolated offline providers'},{status:503});
let nonce=0;const api=async(path,body)=>{const r=await worker.fetch(new Request('https://fixture.test'+path,{headers:{'content-type':'application/json','cf-connecting-ip':'AE-search-'+nonce++,'x-taste-check':'1'},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),{});if(!r.ok)throw Error(r.status+' '+path);return await r.json()};
const result={schema:'AE-exact-search-replay/1',serverSha:sha(fs.readFileSync(server)),fixedSources:556,fixedDecks:3336,fixedSlots:10008,rows:[],search:[],repeatSameReason:0,discoveryNoNew:0,uniqueTotal:0};
for(const [i,w] of cases.entries()){
 const ed=tuple(w),query=w.title,search=await api('/api/search?q='+encodeURIComponent(query)),matches=(search.items||[]).filter(x=>tuple(x)===ed&&x.creator===w.creator),desired=overlay.get(i);
 let work=matches.length===1&&matches[0]?.id&&matches[0].id!=='catalog:undefined'?matches[0]:null,qualified=null;
 const raw=matches.map(x=>({id:x.id,editionLabel:x.editionLabel||null,verified:x.searchIdentityVerifiedAE===true,poster:!!x.posterUrl}));
 if(desired){
  const q=await api('/api/search?q='+encodeURIComponent(desired.query)),exact=(q.items||[]).filter(x=>tuple(x)===ed&&x.creator===w.creator&&x.id===desired.record.id&&x.searchIdentityVerifiedAE===true&&x.editionLabel===desired.record.editionLabel);
  qualified={query:desired.query,matches:exact.map(x=>x.id),all:q.items.map(x=>({id:x.id,edition:tuple(x),editionLabel:x.editionLabel||null})),cover:exact.length===1?exact[0].posterUrl:null,verified:exact.length===1};
  if(exact.length===1)work=exact[0];else work=null;
 }
 if(!work||!work.id||work.id==='catalog:undefined'){
  result.search.push({index:i,edition:ed,creator:w.creator,status:'unresolved',matches:matches.map(x=>x.id),titleOnly:raw,qualified});result.discoveryNoNew++;continue;
 }
 result.search.push({index:i,edition:ed,creator:w.creator,status:'exact',id:work.id,titleOnly:raw,qualified});
 const shown=[],seen=new Set(),prev=new Map(),previousReasons=[];
 for(const mode of modes){
  const data=await api('/api/recommendations',{work,shown:shown.slice(-18),previousReasons,mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured'});
  let fresh=0;for(const [j,x] of (data.items||[]).entries()){
   const k=key(x.title);if(seen.has(k)){if(prev.get(k)===x.reason)result.repeatSameReason++}else fresh++;
   seen.add(k);prev.set(k,x.reason);shown.push(x.title);previousReasons.push([x.title,x.reasonToken||x.reason]);
   result.rows.push({seedIndex:i,source:ed,sourceId:work.id,sourceCreator:w.creator,mode,slot:j+1,target:tuple(x),targetId:x.id,targetCreator:x.creator,reason:x.reason,status:x.reasonEvidence?.status||null,receipt:x.reasonEvidence?.receipt||null,citations:x.reasonEvidence?.citations||[]});
  }if(mode==='discovery'&&!fresh)result.discoveryNoNew++;
 }result.uniqueTotal+=seen.size;
 if(i%50===0)console.log('search replay',i,'exact',result.search.filter(x=>x.status==='exact').length);
}
result.titleOnlyExact=result.search.filter(x=>x.titleOnly.length===1&&x.titleOnly[0].id&&x.titleOnly[0].id!=='catalog:undefined').length;result.exactStarts=result.search.filter(x=>x.status==='exact').length;result.unresolvedStarts=556-result.exactStarts;result.cards=result.rows.length;result.blanks=10008-result.cards;result.averageUniqueAll=result.uniqueTotal/556;result.averageUniqueExact=result.uniqueTotal/result.exactStarts;
fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(Object.fromEntries(Object.entries(result).filter(([k])=>!['rows','search'].includes(k)))));
