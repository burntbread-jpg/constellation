// Appendix to the unchanged v130 preview. Exact pair facts, not tag matches.
// Supplement missing VISUAL slots only: never displace a pre-existing card or
// influence STORY/MOOD/IDEA/DEEP/DISCOVERY via extra indexed facets.
const visualPairsI=new Map(),visualNeighborsI=new Map();
for(const e of VISUAL_PAIRS_I){
 const key=[e.a,e.b].sort().join('~~');visualPairsI.set(key,e);
 for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){
  if(!visualNeighborsI.has(a))visualNeighborsI.set(a,new Set());
  visualNeighborsI.get(a).add(b);
 }
}
function visualExactProofI(a,b){
 const ak=editionKey(a),bk=editionKey(b),e=visualPairsI.get([ak,bk].sort().join('~~'));
 if(!e||ak===bk)return null;
 const vals=ak===e.a?[e.visualA,e.visualB]:[e.visualB,e.visualA];
 return {tier:'sourced-facets',method:'edition-form-contrast',axis:'visual/edition-form-contrast',fields:['form'],score:.98,details:vals.map(v=>v.text),
 evidence:e.bridge+'\n〈'+a.title+'〉 '+vals[0].text+'\n〈'+b.title+'〉 '+vals[1].text,bridge:e.bridge,
 citations:vals.map((v,i)=>({edition:[ak,bk][i],facet:'form',source:v.url,label:v.label,kind:'observed'}))};
}
function visualCandidatesI(source){
 const key=editionKey(source),peers=visualNeighborsI.get(key);if(!peers)return [];
 const known=VISUAL_IDENTITIES_I.get(key);
 // Search-only editions must agree on exact identity, not just a translated
 // title; illustrated catalog entries may have a canonical fallback ID.
 if(known?.searchOnly&&known.id&&source.id!==known.id)return [];
 const out=[];
 for(const k of peers){
  const ref=WORK_REFERENCES.find(w=>editionKey(w)===k)||visualSeedWorks.find(w=>editionKey(w)===k);
  if(!ref)continue;
  const id=ref.id||ref.providerId||publicCandidates.find(w=>editionKey(w)===k)?.id;
  if(!id||CATALOG_NON_WORK_IDS.has(id))continue;
  out.push({...ref,id,source:'검수 카탈로그'});
 }
 return out;
}
