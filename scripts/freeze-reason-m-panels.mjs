/** Fixed 10 works, two specified modes, all three slots, exact actual API.
 * Both panels share anonymous slot identifiers and permutation. Do not resample.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';import worker from '../dist/server/index.js';
const d='quality/reason-grounding-m/',sha=v=>createHash('sha256').update(v).digest('hex'),plan=JSON.parse(fs.readFileSync(d+'fixed-plan.json')),baseline=JSON.parse(fs.readFileSync(process.argv[2]));
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs);globalThis.fetch=async()=>Response.json({},{status:503});
const modes=['deep','story','mood','idea','visual','discovery'];const p=[],q=[],receipts=[];const slotId=(x,m,j)=>sha('reason-M-holdout-slot|'+x.seedIndex+'|'+m+'|'+j).slice(0,16);
function card(r,x,mode,slot){return {id:slotId(x,mode,slot),mode,slot,source:x.edition,sourceId:x.id,sourceCreator:x.creator,target:r?.target||null,targetId:r?.targetId||null,targetCreator:r?.targetCreator||null,reason:r?.reason||null,visibleLabel:r?.status==='source-checked'?'양쪽 근거 확인':r?.status==='facet-leads'?'단서 · 연결 검토 중':r?.status==='needs-review'?'탐색 후보':null,sources:r?.evidence?.citations||[]};}
for(const x of plan.plan){const w=cases[x.seedIndex],work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey};if(tuple(w)!==x.edition||work.id!==x.id)throw Error('Frozen work changed');const shown=[],previousReasons=[];
 for(const mode of modes){const res=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'fixture-'+x.seedIndex,'x-taste-check':'1'},body:JSON.stringify({work,mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured',shown:shown.slice(-18),previousReasons})}),{});if(!res.ok)throw Error('API error '+x.edition+' '+mode);const {items}=await res.json();
  if(x.modes.includes(mode))for(let j=1;j<=3;j++){
   const b=baseline.rows.find(r=>r.seedIndex===x.seedIndex&&r.mode===mode&&r.slot===j),a=items[j-1];
   p.push(card(b,x,mode,j));q.push(card(a?{target:tuple(a),targetId:a.id,targetCreator:a.creator,reason:a.reason,status:a.reasonEvidence?.status,evidence:a.reasonEvidence}:null,x,mode,j));
  }
  receipts.push({seedIndex:x.seedIndex,mode,items:items.map(a=>({id:a.id,edition:tuple(a),reason:a.reason,reasonEvidence:a.reasonEvidence}))});
  for(const a of items){shown.push(a.title);previousReasons.push([a.title,a.reasonToken||a.reason]);}
 }
}
if(p.length!==60||q.length!==60||new Set(q.map(x=>x.id)).size!==60)throw Error('Fixed denominator lost');for(const [name,rows] of [['panel-P.json',p],['panel-Q.json',q]]){const f=d+name;if(fs.existsSync(f))throw Error('Panel already frozen: '+f);fs.writeFileSync(f,JSON.stringify(rows.sort((a,b)=>a.id.localeCompare(b.id)),null,2)+'\n');console.log(name,sha(fs.readFileSync(f)));}
fs.writeFileSync(d+'panel-runtime-receipts.json',JSON.stringify({workerSha:sha(fs.readFileSync('dist/server/index.js')),planSha:sha(fs.readFileSync(d+'fixed-plan.json')),receipts},null,2)+'\n');
