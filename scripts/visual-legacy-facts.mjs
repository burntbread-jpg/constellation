/** Evidence-backed factual copy fixes for exact frozen VISUAL paths. This does
 * not make a recommendation a strict editorial pass, nor change its score. */
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('../quality/visual-legacy-audit/',import.meta.url);
const file=f=>new URL(f,dir),read=f=>JSON.parse(fs.readFileSync(file(f)));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function visualLegacyFacts(){
 const base=read('baseline-replay.json'),facts=read('factual-copy-corrections.json'),byRow=new Map();
 for(const f of facts){
  if(!f.id||!f.edition||!f.old||!f.new||!f.verified||!f.anchor||!/^https:\/\//.test(f.source)||f.old===f.new)throw Error('Bad exact fact fix '+f.id);
  const rows=base.visual.filter(b=>[b.source,b.target].includes(f.edition)&&b.reason.includes(f.old));
  if(JSON.stringify(rows.map(b=>b.row))!==JSON.stringify(f.rows))throw Error('Changed frozen factual copy scope '+f.id);
  for(const b of rows){
   if(!b.sourceId||!b.targetId||b.reasonDigest!==hash(b.reason))throw Error('No exact fact identity '+f.id);
   if(!byRow.has(b.row))byRow.set(b.row,{key:JSON.stringify([b.source,b.sourceId,b.target,b.targetId,b.reason]),rules:[]});
   byRow.get(b.row).rules.push(f);
  }
 }
 return [...byRow.values()].map(x=>[x.key,x.rules.map(({id,edition,old,new:replacement,source,anchor})=>({id,edition,old,replacement,source,anchor}))]);
}

/** Add only local catalog aliases of the exact frozen identity. A title/year
 * match alone does not authorize evidence for an arbitrary provider ID.
 * Ambiguous canonical keys/IDs or exact-edition provider collisions stay frozen. */
export function expandVisualLegacyKeys(entries,refs){
 const tuple=w=>[w.mediaType,w.year,w.title].join('|'),groups=new Map(),owners=new Map();
 const known=w=>[w.id,w.providerId,w.canonicalKey?'catalog:'+w.canonicalKey:null].filter(id=>typeof id==='string'&&id&&!['catalog:undefined','undefined'].includes(id));
 for(const w of refs){
  if(w.directOnly||w.catalogStatus==='quarantined')continue;
  const e=tuple(w),ids=[...new Set(known(w))];if(!ids.length)continue;
  if(!groups.has(e))groups.set(e,[]);groups.get(e).push(ids);
  for(const id of ids){if(!owners.has(id))owners.set(id,new Set());owners.get(id).add(e);}
 }
 const aliases=(e,id)=>{
  const rows=(groups.get(e)||[]).filter(x=>x.includes(id));
  if(rows.length!==1||(owners.get(id)?.size||0)>1)return[id];
  // Do not merge title collisions or transitive aliases. This exact record
  // must carry a real external/local provider ID, not solely a title key.
  const ids=rows[0];if(!ids.some(x=>!x.startsWith('catalog:')))return[id];
  return [id,...ids.filter(x=>x!==id&&owners.get(x)?.size===1)];
 };
 const out=new Map();
 for(const [k,v] of entries){
  const [a,aid,b,bid,reason]=JSON.parse(k);
  for(const s of aliases(a,aid))for(const t of aliases(b,bid)){
    const key=JSON.stringify([a,s,b,t,reason]);
    if(out.has(key)&&JSON.stringify(out.get(key))!==JSON.stringify(v))throw Error('Conflicting legacy audit alias '+key);
    out.set(key,v);
  }
 }
 return [...out];
}
