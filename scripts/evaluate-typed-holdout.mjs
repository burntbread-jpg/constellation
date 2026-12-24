// Frozen E sampling plan; public seed: v130/typed/E/2026-12.
// Six modes × (5 illustrated + 5 search-only), 60 distinct exact source keys.
// Selection uses only catalog metadata, prior frozen source keys, and SHA-256.
// No live network, old ratings, candidate reasons, or available deck length are
// consulted when choosing the source or slot. Run only after the ranker freezes.
// Optional --worker=/tmp/previous.mjs replays IDENTICAL E source/mode/slot IDs.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const SEED='v130/typed/E/2026-12';
const modes=['deep','story','mood','idea','visual','discovery'];
const strata=['illustrated','search'];
const frozen=['v130-mode-sample-draft.json','v130-mode-holdout.json','v130-facet-holdout.json','v130-repair-holdout.json'];
const load=p=>JSON.parse(readFileSync(p,'utf8'));
const sourceKey=x=>JSON.stringify([x.title,x.year,x.mediaType]);
const hash=(...parts)=>createHash('sha256').update(JSON.stringify([SEED,...parts])).digest('hex');
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const refs=load('dist/client/work-reference.json');
const omitted=new Set();
for(const name of frozen){
  const rows=load('quality/reports/'+name);
  if(!Array.isArray(rows)||rows.length!==60)throw Error('Missing or wrong-sized frozen source list: '+name);
  for(const row of rows){
    if(!Array.isArray(row.source)||row.source.length!==3)throw Error('Malformed frozen source tuple: '+name);
    omitted.add(JSON.stringify(row.source));
  }
}
const pools=new Map(strata.map(s=>[s,new Map()]));
for(const work of refs){
  if(!work.title||!work.year||!work.mediaType)continue;
  const k=sourceKey(work);if(omitted.has(k))continue;
  const stratum=work.searchOnly?'search':'illustrated';
  const p=pools.get(stratum);
  // Source identity is the visible exact tuple. If two provider IDs share
  // it, select one reproducibly on metadata alone, never twice.
  const tie=hash('edition',k,work.id||work.providerId||work.canonicalKey||'');
  if(!p.has(k)||cmp(tie,p.get(k).tie)<0)p.set(k,{key:k,work,tie});
}
for(const stratum of strata)if(pools.get(stratum).size<30)
  throw Error('E quota infeasible for '+stratum+': '+pools.get(stratum).size+' distinct unheld sources, 30 required (no replacements).');

// Choose slots round-robin across modes rather than let the first mode
// exhaust a scarce medium. Prefer a new medium within each mode, then
// prefer a least-used medium globally within the stratum, with seeded
// media and edition tiebreaks. When a medium is exhausted, use available
// media only. No medium, sparse source, or unverified source is filtered.
const plan=[],used=new Set();
for(const stratum of strata){
  const usage=new Map(),perTab=new Map(modes.map(t=>[t,new Set()]));
  for(let round=0;round<5;round++){
    const modeOrder=[...modes].sort((a,b)=>cmp(hash('round',stratum,round,a),hash('round',stratum,round,b)));
    for(const mode of modeOrder){
      const pool=pools.get(stratum);
      const available=[...pool.values()].filter(e=>!used.has(e.key));
      if(!available.length)throw Error('E quota infeasible after prior/exact-key exclusions: '+stratum+'/'+mode+'/'+round);
      const media=[...new Set(available.map(e=>e.work.mediaType))].sort((a,b)=>
        Number(perTab.get(mode).has(a))-Number(perTab.get(mode).has(b))||
        (usage.get(a)||0)-(usage.get(b)||0)||
        cmp(hash('medium',stratum,mode,round,a),hash('medium',stratum,mode,round,b)));
      const medium=media[0];
      const pick=available.filter(e=>e.work.mediaType===medium).sort((a,b)=>
        cmp(hash('source',stratum,mode,round,a.key),hash('source',stratum,mode,round,b.key))||cmp(a.key,b.key))[0];
      used.add(pick.key);usage.set(medium,(usage.get(medium)||0)+1);perTab.get(mode).add(medium);
      // Slot hash is domain-separated from source selection and ID; it is
      // chosen before the worker is even imported, and never uses item count.
      const slotIndex=parseInt(hash('slot',stratum,mode,pick.key).slice(0,12),16)%3;
      plan.push({...pick,mode,stratum,slotIndex,id:hash('row',stratum,mode,pick.key).slice(0,12)});
    }
  }
}
if(plan.length!==60||used.size!==60||new Set(plan.map(x=>x.id)).size!==60||
  plan.some(x=>omitted.has(x.key))||
  modes.some(mode=>strata.some(stratum=>plan.filter(x=>x.mode===mode&&x.stratum===stratum).length!==5)))
  throw Error('E sample invariant failed; no substituted cases permitted.');

// Fresh anonymous single-source visit, as in the actual client: all cards
// rendered by each prior tab become previousReasons and shown for later tabs.
// No other visited sources, feedback, archive, or previously exposed deck.
// Keep networking stubbed even during worker module initialization.
globalThis.fetch=async()=>Response.json({},{status:503});
const workerArg=process.argv.slice(2).find(arg=>arg.startsWith('--worker='));
if(process.argv.slice(2).some(arg=>!arg.startsWith('--worker=')))throw Error('Unknown command argument');
const worker=(await import(pathToFileURL(resolve(workerArg?workerArg.slice('--worker='.length):'dist/server/index.js')).href)).default;
if(typeof worker?.fetch!=='function')throw Error('Expected Worker default export with fetch');
const shared=readFileSync('src/work-reference.js','utf8');
const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(shared+'\nexport {cardTitleKey}').toString('base64'));
const cardKey=cardTitleKey(load('dist/client/search-catalog.json'));
const rows=[];
for(const entry of plan){
  const w=entry.work,work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey};
  const shown=[],previousReasons=[];
  for(const tab of modes){
    const scope=tab==='discovery'?'discovery':'featured';
    const response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{
      method:'POST',
      headers:{'content-type':'application/json','cf-connecting-ip':'holdout-e-'+entry.id,'x-taste-check':'1'},
      body:JSON.stringify({modePreview:'v130',work,mode:tab==='discovery'?'deep':tab,scope,recent:[],shown:shown.slice(-18),exposed:[],previousReasons:previousReasons.slice(-90)})
    }),{});
    if(!response.ok)throw Error('E fixture response failed: HTTP '+response.status+' at row '+entry.id+' / '+tab);
    const data=await response.json();
    if(!Array.isArray(data.items))throw Error('Malformed E fixture deck at row '+entry.id);
    const items=[];
    for(const item of data.items){
      // Same fresh-guest UI rules: skip the visited title and deduplicate
      // canonical displayed titles before taking the first three cards.
      if(items.length>=3)break;
      if(!item?.title||cardKey(item.title)===cardKey(work.title)||items.some(x=>cardKey(x.title)===cardKey(item.title)))continue;
      items.push(item);
    }
    if(tab===entry.mode){
      const x=items[entry.slotIndex]; // undefined means EMPTY, not another card.
      rows.push({
        id:entry.id,mode:tab,source:[w.title,w.year,w.mediaType],
        target:x?[x.title,x.year,x.mediaType]:null,
        reason:x?(x.reason??null):null,
        stratum:entry.stratum,slotIndex:entry.slotIndex,shownThisTab:items.length
      });
      break;
    }
    for(const item of items){
      shown.push(item.title);
      previousReasons.push([item.title,item.curatedReason||item.reason||'']);
    }
  }
}
if(rows.length!==60)throw Error('Missing E responses; no replacements permitted.');
console.log(JSON.stringify(rows.sort((a,b)=>cmp(a.id,b.id)),null,2));
