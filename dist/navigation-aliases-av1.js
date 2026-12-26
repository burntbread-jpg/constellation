// Loaded only for a previously shared exact ID that the initial local catalog
// cannot resolve. Keep the application shell small and never use a title-only
// fallback. These documented work aliases do NOT establish a specific printing.
let aliasJob;
export async function resolveAV1(id,title,media,year,edition,{matches,localReference,referenceKey,loadWorkReferences}){
 if(year){
  const aliases=await (aliasJob||=fetch('/navigation-aliases-AV1.json?v=1').then(r=>r.ok?r.json():[]).catch(()=>[])),known=aliases.find(a=>a.id===id&&String(a.year)===String(year)&&a.mediaType===media&&referenceKey(a.title)===referenceKey(title));
  if(known){const candidates=(await loadWorkReferences()).filter(w=>w.posterUrl&&w.catalogStatus!=='quarantined'&&w.creator===known.creator&&w.title===known.title&&Number(w.year)===Number(known.year)&&w.mediaType===known.mediaType&&matches(w));if(candidates.length===1)return {...localReference(candidates[0]),id};}
 }
 // Earlier exact-ID online fallback, never substring/title-only matching.
 try{const response=await fetch('/api/search?q='+encodeURIComponent(edition?title+' '+edition:title)),items=response.ok?(await response.json()).items||[]:[];return items.find(w=>w.id===id&&matches(w));}catch{return null;}
}
