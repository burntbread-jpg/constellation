/** Same 556 editions/shortcut titles, same six-tab order; no production traffic. */
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const worker=(await import(pathToFileURL(resolve(process.argv[2]||'dist/server/index.js')))).default;
const refs=JSON.parse(readFileSync('dist/client/work-reference.json'));
const scenes=readFileSync('src/server/connection-scenes.js','utf8');
const {bridgeWorks}=await import('data:text/javascript;base64,'+Buffer.from('const WORK_REFERENCES=[];\n'+scenes+'\nexport {bridgeWorks}').toString('base64'));
const shared=readFileSync('src/work-reference.js','utf8');
const {cardTitleKey}=await import('data:text/javascript;base64,'+Buffer.from(shared+'\nexport {cardTitleKey}').toString('base64'));
const key=cardTitleKey(refs.filter(r=>!r.searchOnly));
const cases=[...refs,...bridgeWorks],modes=['deep','story','mood','idea','visual','discovery'];
globalThis.fetch=async()=>Response.json({},{status:503});
const matrixPath=process.argv.find(v=>v.startsWith('--matrix='))?.slice(9),matrix=[];
const visualPath=process.argv.find(v=>v.startsWith('--visual-evidence='))?.slice(18),visualRows=[];
const perMode=Object.fromEntries(modes.map(t=>[t,{sources:0,eligibleCards:0,three:0,zero:0,one:0,two:0,coreZero:0,otherZero:0,tiers:{}}]));
const result={perMode,sources:cases.length,decks:0,slots:0,distinct:0,canonicalDistinct:0,repeat:0,lastReasonIdentical:0,discoveryNoNew:0,shortDecks:0,noSharedTags:0,belowFloor:0,missingExplanation:0,exactProofWithoutSharedTags:0,exactProofBelowFloor:0,unsupportedNoSharedTags:0,unsupportedBelowFloor:0,basis:{},detailedTraces:[]};
for(const [index,w] of cases.entries()){
  const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},last=new Map(),seen=new Set(),shown=[],previousReasons=[],trace=[];
  for(const tab of modes){
    const discovery=tab==='discovery';
    const response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'fixture-'+index,'x-taste-check':'1'},
      body:JSON.stringify({modePreview:process.argv.includes('--preview-v130')?'v130':undefined,work,shown:shown.slice(-18),previousReasons,mode:discovery?'deep':tab,scope:discovery?'discovery':'featured'})
    }),{});
    if(!response.ok)throw Error(w.title+' '+response.status);
    const {items}=await response.json();let newCount=0;
    const count=perMode[tab];count.sources++;count.eligibleCards+=items.length;count[['zero','one','two','three'][items.length]]++;if(!items.length)count[w.searchOnly?'otherZero':'coreZero']++;
    for(const x of items){
      const tier=x.modeEvidence?.tier||x.connectionBasis||'missing';count.tiers[tier]=(count.tiers[tier]||0)+1;
      const k=key(x.title);
      if(last.has(x.title)){result.repeat++;result.lastReasonIdentical+=Number(last.get(x.title)===x.reason)}
      if(!seen.has(k))newCount++;seen.add(k);last.set(x.title,x.reason);
      previousReasons.push([x.title,x.reasonToken||x.reason]);shown.push(x.title);
      // The old lexical floor is still reported unmodified. A separately
      // admitted exact bilateral receipt is stronger than a shared-keyword
      // overlap; unverified or provisional cards get no exception.
      const ed=v=>[v.mediaType,v.year,v.title].join('|'),proof=x.reasonEvidence;
      const exact=proof?.status==='source-checked'&&!x.exploratory&&proof.mode===tab&&[ed(w),ed(x)].every(e=>proof.citations?.some(c=>c.edition===e&&/^https:\/\//.test(c.source||'')));
      const noTags=!x.sharedTags?.length,below=x.similarity<.32||x.exploratory;
      result.noSharedTags+=Number(noTags);result.belowFloor+=Number(below);
      result.exactProofWithoutSharedTags+=Number(noTags&&exact);result.exactProofBelowFloor+=Number(below&&exact);
      result.unsupportedNoSharedTags+=Number(noTags&&!exact);result.unsupportedBelowFloor+=Number(below&&!exact);
      result.missingExplanation+=Number(!x.reason?.trim());result.basis[x.connectionBasis]=(result.basis[x.connectionBasis]||0)+1;
    }
    if(visualPath&&tab==='visual'){const ek=w=>[w.mediaType,w.year,w.title].join('|');for(const x of items){const cs=x.modeEvidence?.citations||[];visualRows.push({source:ek(w),target:ek(x),tier:x.modeEvidence?.tier||null,method:x.modeEvidence?.method||null,reason:x.reason,citations:cs,hasBilateralForm:[ek(w),ek(x)].every(k=>cs.some(c=>c.edition===k&&c.facet==='form'&&/^https:\/\//.test(c.source||'')))});}}
    if(discovery&&!newCount)result.discoveryNoNew++;
    result.decks++;result.slots+=items.length;result.shortDecks+=Number(items.length<3);
    trace.push({tab,titles:items.map(x=>x.title),newCount});
  }
  if(matrixPath)matrix.push({id:work.id,title:w.title,year:w.year,mediaType:w.mediaType,canonicalUnique:seen.size,tabCounts:Object.fromEntries(trace.map(d=>[d.tab,d.titles.length]))});
  result.distinct+=last.size;result.canonicalDistinct+=seen.size;
  if(['위플래쉬','신세기 에반게리온','인터스텔라'].includes(w.title)&&!w.searchOnly)result.detailedTraces.push({title:w.title,year:w.year,trace});
}
result.averageUnique=result.canonicalDistinct/result.sources;result.discoveryNoNewRate=result.discoveryNoNew/result.sources;
result.legacyLexicalOnlyGate=!(result.noSharedTags||result.belowFloor||result.missingExplanation);
result.gates={unique:result.averageUnique>=16,discovery:result.discoveryNoNewRate<=.05,fullTrio:result.shortDecks===0,grounded:!(result.unsupportedNoSharedTags||result.unsupportedBelowFloor||result.missingExplanation)};
if(matrixPath)writeFileSync(matrixPath,JSON.stringify(matrix,null,2)+'\n');
if(visualPath)writeFileSync(visualPath,JSON.stringify(visualRows,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--gate')&&!Object.values(result.gates).every(Boolean))process.exitCode=1;
