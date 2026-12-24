// Runtime index of authored, edition-bounded, cross-medium comparisons. These
// proof objects belong to this pair, not to two independently matched tags.
const deepEdgeIndexV130=new Map(),deepNeighborsV130=new Map();
const deepKeyV130=(a,b)=>[a,b].sort().join('~~');
// Both records are adaptations of the same book. Only this explicitly sourced
// reversal (Jim held by Silver vs Silver shielding Jim against his crew in ep19)
// supersedes an old shared-motif sentence; explicit negative pair decisions stand.
const deepDivergentAdaptationsV130=new Set([deepKeyV130('FILM|1996|머펫의 보물섬','ANIME|1978|보물섬')]);
for(const edge of DEEP_PAIRS_V130){
 deepEdgeIndexV130.set(deepKeyV130(edge.a,edge.b),edge);
 for(const [a,b] of [[edge.a,edge.b],[edge.b,edge.a]]){
  if(!deepNeighborsV130.has(a))deepNeighborsV130.set(a,new Set());
  deepNeighborsV130.get(a).add(b);
 }
}
function deepExactProofV130(a,b){
 const ak=editionKey(a),bk=editionKey(b),edge=deepEdgeIndexV130.get(deepKeyV130(ak,bk));
 if(!edge||ak===bk||ak.split('|')[0]===bk.split('|')[0])return null;
 const forward=ak===edge.a;
 const citations=[];
 for(const side of forward?['A','B']:['B','A']){
  const key=edge[side.toLowerCase()],sheet=INDEPENDENT_V130.get(key)||DEEP_ONLY_H.get(key);
  for(const facet of edge['refs'+side]){
   const s=edge.deepFacetSources?.[side]?.[facet]||sheet?.[facet];if(!s?.url)return null;
   citations.push({edition:key,facet,source:s.url,label:s.label,kind:s.kind});
  }
  for(const s of edge['extraSources'+side]||[])citations.push({edition:key,facet:'supplement',source:s.url,label:s.label,kind:'observed'});
 }
 const details=forward?[edge.factA,edge.factB]:[edge.factB,edge.factA];
 // Body is a short comparison readable in either direction; concrete incidents
 // are written under their actual title and never swapped when visiting back.
 const evidence=edge.bridge+'\n〈'+a.title+'〉 '+details[0]+'\n〈'+b.title+'〉 '+details[1];
 return {axis:'cross-media-specific-analogy',method:'edition-pair-contrast',tier:'sourced-facets',score:.978,details,evidence,bridge:edge.bridge,citations,fields:[...new Set([...edge.refsA,...edge.refsB])]};
}
