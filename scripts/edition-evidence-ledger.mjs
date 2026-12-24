import {readFile,readdir} from 'node:fs/promises';
export const kinds=['story','mood','idea','form'];
export const tuple=w=>[w.mediaType,String(w.year),w.title].join('|');
export const providerID=w=>w.id||w.providerId||w.canonicalKey||null;
export const rowID=w=>tuple(w)+'#'+(providerID(w)||'unassigned');
export async function catalogCases(refs){
 const scenes=await readFile(new URL('../src/server/connection-scenes.js',import.meta.url),'utf8');
 const mod=await import('data:text/javascript;base64,'+Buffer.from('const WORK_REFERENCES=[];\n'+scenes+'\nexport {bridgeWorks}').toString('base64'));
 return [...refs,...mod.bridgeWorks];
}
const db=new URL('../quality/evidence-batches/',import.meta.url);
export async function assembleEvidence(cases) {
 const known=new Map();
 for(const w of cases){const k=tuple(w);known.set(k,[...(known.get(k)||[]),w])}
 const extra=new URL('../quality/evidence-supplements/',import.meta.url);
 const files=(await readdir(db)).filter(f=>f.endsWith('.json')).sort().map(file=>({file,base:db,supplement:false}));
 for(const file of (await readdir(extra).catch(e=>{if(e.code==='ENOENT')return [];throw e})).filter(f=>f.endsWith('.json')).sort())files.push({file,base:extra,supplement:true});
 const all=new Map();
 for(const {file,base,supplement} of files){
  const rows=JSON.parse(await readFile(new URL(file,base),'utf8'));
  if(!Array.isArray(rows))throw Error(file+' is not a batch');
  for(const row of rows){
   const k=tuple(row), choices=known.get(k)||[];
   const matches=row.editionId?choices.filter(x=>(rowID(x)===row.editionId||providerID(x)===row.editionId)):choices;
   if(matches.length!==1)throw Error('Missing/ambiguous edition: '+k+' '+matches.length);
   const id=rowID(matches[0]);
   if(!supplement&&all.has(id))throw Error('Duplicate evidence ownership: '+id);
   const original=all.get(id);
   if(supplement&&(!original||Object.keys(row.facets||{}).some(f=>original.facets[f])))throw Error('Supplement duplicates or lacks original: '+id);
   if(!row.sources?.length || !row.sources.every(s=>/^https:\/\//.test(s.url)&&s.label?.trim()&&s.anchor?.trim()))throw Error('Invalid evidence sources: '+k);
   for(const [name,f] of Object.entries(row.facets)){
    if(!kinds.includes(name)||!['observed','inference'].includes(f.kind)||!f.text?.trim()||!f.axis?.trim()||!Number.isInteger(f.src)||!row.sources[f.src])throw Error('Invalid facet '+k+' '+name);
   }
   if(supplement){
    const offset=original.sources.length;
    const facets=Object.fromEntries(Object.entries(row.facets).map(([name,f])=>[name,{...f,src:f.src+offset}]));
    all.set(id,{...original,sources:[...original.sources,...row.sources],facets:{...original.facets,...facets},supplements:[...(original.supplements||[]),file]});
   }else all.set(id,{...row,id,file,editionKey:k});
  }
 }
 return all;
}
export const nonNarrative=new Set(['BOOK|1950|고독한 군중','BOOK|2010|Tokyo cyberpunk','BOOK|1990|Sexual Personae','BOOK|2025|Anime, Religion, and Theology','BOOK|2025|AI 돌봄 윤리','BOOK|2025|AI와 UX 디자인','BOOK|2024|AI와 인간중심주의','BOOK|2024|영화 속 인공지능','BOOK|2025|애니메이션 속 AI','BOOK|2026|향수와 AI','BOOK|2023|프로덕트','BOOK|2025|휴머노이드, 유토피아인가 디스토피아인가','BOOK|2017|나를 보는 당신을 바라보았다','BOOK|2022|우리는 아름답게 어긋나지']);
// Non-narrative is an editorial decision for a documented essay, criticism,
// poetry or reference work. Never use it as a proxy when the plot is missing.
for(const k of ['BOOK|1956|사랑의 기술','BOOK|1991|사랑의 기술:선과 정신분석(홍신사상신서 39)','BOOK|2019|내 인생의 모든 것 영화에서 배웠다','BOOK|2016|서민의 기생충 콘서트','BOOK|2019|The (Un)Certain Future of Empathy in Posthumanism, Cyberculture and Science Fiction','BOOK|2018|키덜트 캐릭터','BOOK|2026|철학은 어떻게 인생의 길이 되는가','BOOK|2026|생각이 크는 인문학 31 - 인구','BOOK|2026|메멘토 모리: 사라짐을 통해 삶을 이해하는 법','BOOK|2012|Pianist Now(피아니스트 나우)','BOOK|2017|the sun and her flowers','BOOK|2012|영화 이론:영화는 육체와 어떤 관계인가?','BOOK|2021|메멘토 모리, 죽음을 기억하라','BOOK|2021|Encuentra tu persona vitamina','BOOK|2020|개미지옥에 빠진 크리에이터를 위한 회사생활 안내서'])nonNarrative.add(k);
export async function inventory(cases,all) {
 const holds=new Map();const dir=new URL('../quality/reports/',import.meta.url);
 for(const file of (await readdir(dir)).filter(f=>/^v130-.*-holds\.json$/.test(f))){
  const raw=JSON.parse(await readFile(new URL(file,dir),'utf8'));const entries=Array.isArray(raw)?raw:raw.rows||raw.holds||[];
  for(const h of entries)if(h.title&&Object.hasOwn(h,'year')&&h.mediaType){
   const key=tuple(h)+(h.editionId||h.id?'#'+(h.editionId||h.id):''),source=h.searchPath||h.sources||h.attempted||h.attemptedSources||h.lookup||[h.url,h.otherUrl].filter(Boolean);
   const note={file,reason:h.gapReason||h.reason||h.holdReason||null,source,fields:h.missing||h.fields||null,next:h.next||null};
   holds.set(key,[...(holds.get(key)||[]),note]);
  }
 }
 const rows=cases.map((w,index)=>{
  const id=rowID(w),k=tuple(w),r=all.get(id),lookupHold=[...(holds.get(k)||[]),...(holds.get(id)||[])];
  const fields=Object.fromEntries(kinds.map(f=>{
    const x=r?.facets[f];
    if(x)return [f,{status:x.kind==='observed'?'source-supported':'grounded-reading',confidence:x.kind==='observed'?'direct support':'interpretation anchored to source',axis:x.axis,text:x.text,source:r.sources[x.src]}];
    return [f,{status:r&&f==='story'&&nonNarrative.has(k)?'not-applicable':r?'unverified':lookupHold.length?'searched-no-sufficient-source':'not-reviewed'}];
  }));
  return {id,providerId:providerID(w),title:w.title,year:w.year||null,mediaType:w.mediaType,editionKey:k,bucket:index>=cases.length-2?'bridge':w.searchOnly?'search':'illustrated',evidenceBatch:r?.file||null,previousSourceLead:w.evidenceUrl||null,...(lookupHold.length?{lookupHold}:{}),...(r?.supplements?{supplements:r.supplements}:{}),fields};
 });
 const totals={},byMedium={};
 for(const x of rows){
  const by=byMedium[x.mediaType]??={editions:0,reviewed:0,fields:0};
  by.editions++;by.reviewed+=Number(!!x.evidenceBatch);
  for(const [facet,field] of Object.entries(x.fields)){
   const t=totals[facet]??={};t[field.status]=(t[field.status]||0)+1;
   by.fields+=Number(field.status==='source-supported'||field.status==='grounded-reading');
  }
 }
 return {schema:'edition-evidence-inventory/1',journeys:rows.length,distinctIds:new Set(rows.map(x=>x.id)).size,reviewedRows:rows.filter(x=>x.evidenceBatch).length,totals,byMedium,rows};
}
