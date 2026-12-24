import {readFile,readdir} from 'node:fs/promises';
const dir=new URL('../quality/deep-bridges/',import.meta.url);
const allowed=new Set(['story','mood','idea','form']);
const sourceFields=new Set(['story','form']), stakesFields=new Set(['idea','mood']);
export async function deepBridgeLedger(compact){
 // Exact-edition supplementary evidence stays inside DEEP; do not change scoring
 // in the other five independently evaluated modes.
 const valid=new Map(compact.map(([k,v])=>[k,{...v}])),supp=new Map();
 for(const s of JSON.parse(await readFile(new URL('../quality/deep-facet-supplements.json',import.meta.url),'utf8'))){
  const existing=valid.get(s.edition)?.[s.facet],claimKey=s.edition+'~~'+s.facet;
  if(!valid.has(s.edition)||!allowed.has(s.facet)||supp.has(claimKey)||
    (existing?s.supersedesSource!==existing.url:!!s.supersedesSource)||
    !['observed','inference'].includes(s.kind)||!/^https:\/\//.test(s.url)||![s.label,s.anchor,s.text].every(x=>typeof x==='string'&&x.trim()))throw Error('Invalid DEEP-only supplemental/replaced source: '+s.edition+' '+s.facet);
  valid.get(s.edition)[s.facet]=s;supp.set(s.edition+'~~'+s.facet,s);
 }
 const seen=new Map(),entries=[],duplicate=[];
 const texts=new Set();
 for(const file of (await readdir(dir)).filter(x=>x.endsWith('.json')).sort()){
  const batch=JSON.parse(await readFile(new URL(file,dir),'utf8'));if(!Array.isArray(batch))throw Error(file+': expected array');
  for(const x of batch){
   const fail=m=>{throw Error('DEEP '+file+': '+x.a+' <-> '+x.b+': '+m)};
   if(![x.a,x.b].every(k=>valid.has(k)))fail('unmatched/ambiguous edition');
   if(x.a.split('|')[0]===x.b.split('|')[0]||x.a.split('|').slice(2).join('|')===x.b.split('|').slice(2).join('|'))fail('identical medium or title');
   for(const side of ['A','B']){
    const sheet=valid.get(x[side.toLowerCase()]), refs=x['refs'+side],extra=x['extraSources'+side]||[];
    if(!Array.isArray(refs)||new Set(refs).size!==refs.length||!refs.every(k=>allowed.has(k)&&sheet[k]?.url)||
       !refs.some(k=>sourceFields.has(k))||!refs.some(k=>stakesFields.has(k)))fail(side+': need documented operation AND consequence/stake from exact edition');
    if(!Array.isArray(extra)||extra.some(s=>!/^https:\/\//.test(s.url)||!s.label||!s.anchor))fail(side+': invalid supplementary source');
    if(typeof x['fact'+side]!=='string'||x['fact'+side].trim().length<12)fail(side+': missing concrete evidence');
   }
   if(!x.bridge||x.bridge.length<30||x.factA===x.factB)fail('missing meaningful distinction');
   const pair=[x.a,x.b].sort().join('~~');
   if(seen.has(pair)){duplicate.push({key:pair,retained:seen.get(pair),omitted:file});continue;}
   if(texts.has(x.bridge))fail('identical bridge sentence on two different pairs');
   seen.set(pair,file);texts.add(x.bridge);
   // No claimant score, free-text length, popularity, or wording at rank time.
   const deepFacetSources={};for(const side of ['A','B']){
    const sources=x['refs'+side].map(f=>supp.get(x[side.toLowerCase()]+'~~'+f)).filter(Boolean);
    if(sources.length)deepFacetSources[side]=Object.fromEntries(sources.map(s=>[s.facet,{url:s.url,label:s.label,kind:s.kind}]));
   }
   entries.push({...Object.keys(deepFacetSources).length?{deepFacetSources}:{},a:x.a,b:x.b,factA:x.factA,factB:x.factB,bridge:x.bridge,refsA:x.refsA,refsB:x.refsB,...(x.extraSourcesA?{extraSourcesA:x.extraSourcesA}:{}),...(x.extraSourcesB?{extraSourcesB:x.extraSourcesB}:{})});
  }
 }
 return {entries,duplicate};
}
