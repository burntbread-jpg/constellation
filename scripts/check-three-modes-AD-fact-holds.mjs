/** Verify prior (not new holdout) proven false text no longer appears in a normal
 * exact-search journey, whether the title itself remains or not. */
import fs from 'node:fs';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';import worker from '../dist/server/index.js';
const q='quality/three-modes-AD/',rows=JSON.parse(fs.readFileSync(q+'prior-development-fact-holds.json')),cases=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));
const errors=['페른의 생일 선물','열일곱 살의 자신','출판사가 요구한 결말','합쳐지려면 선배가 먼저 후배에게 약한 모습을'];let n=0;
globalThis.fetch=async()=>Response.json({}, {status:503});
const call=async (path,body)=>{const res=await worker.fetch(new Request('https://fixture.test'+path,{headers:{'cf-connecting-ip':'AD-fact-'+n++,'content-type':'application/json','x-taste-check':'1'},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),{});if(!res.ok)throw Error(res.status);return res.json()};
const out=[];
for(const r of rows){const ref=cases.find(x=>tuple(x)===r.source),search=await call('/api/search?q='+encodeURIComponent(ref.title)),matches=search.items.filter(x=>tuple(x)===r.source&&x.creator===ref.creator);
 if(matches.length!==1){out.push({...r,result:'search-unresolved'});continue;}
 const shown=[],previousReasons=[];
 for(const mode of ['discovery','story','mood','idea','visual','deep']){
  const v=await call('/api/recommendations',{work:matches[0],mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured',shown:shown.slice(-18),previousReasons});
  for(const x of v.items){shown.push(x.title);previousReasons.push([x.title,x.reasonToken||x.reason])}
  if(mode!==r.mode)continue;
  const target=v.items.find(x=>tuple(x)===r.target),wrong=errors.find(e=>r.originalReason.includes(e));
  if(target?.reason?.includes(wrong))throw Error('known wrong claim returned '+r.id);
  out.push({id:r.id,source:r.source,target:r.target,mode:r.mode,result:target?'claim-held':'target-not-displayed',first:v.items[0]?.title,reason:target?.reason||null});
  break;
 }
}
fs.writeFileSync(q+'prior-fact-hold-runtime.json',JSON.stringify(out,null,2)+'\n');console.log(out.map(x=>[x.id,x.result]));
