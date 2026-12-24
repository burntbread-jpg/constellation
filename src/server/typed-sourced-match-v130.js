// A reusable two-sided index over independent records, never over card copy.
// Group keys are compiled once per worker, joined by exact edition, not a
// normalized title.  Match confidence depends on bilateral evidence, not how
// elaborate the prose will look.  No catalog/telemetry/user writes occur here.
const typedDefinitionsV130={story:typedStoryV130,mood:[...typedMoodV130,...typedMoodSupplementV130],idea:typedIdeaV130,visual:typedVisualV130};
const unpicturedLiteraryDevicesV130=new Set(['first-person-narration','multi-perspective','nested-testimony','embedded-documents','retrospective-voice','sensory-memory','time-layering','generational-parallel','symbolic-object','symbolic-nature','ordinary-fantastic','case-comparison','conceptual-organising','process-order','anthology-structure','paired-plot','nested-performance','narrative-loop']);
const typedV130Sheets=new Map(),typedV130Reverse=new Map();
const fKeyV130=m=>m==='visual'?'form':m;
function visibleInBothV130(g,ak,bk){
 // A novel's first-person voice is a useful literary form for DEEP and
 // DISCOVERY; it is not visual evidence. Pictorial page layout is eligible.
 return !(g.mode==='visual'&&unpicturedLiteraryDevicesV130.has(g.id)&&(ak.startsWith('BOOK|')||bk.startsWith('BOOK|')));
}
function attachTypedV130(k,mode,rule){
 const key=mode+'/'+rule.id;
 let g=typedV130Reverse.get(key);
 if(!g){g={...rule,mode,key,editions:new Set()};typedV130Reverse.set(key,g);}
 g.editions.add(k);
 let sheet=typedV130Sheets.get(k);if(!sheet){sheet=new Map();typedV130Sheets.set(k,sheet);}
 if(!sheet.has(mode))sheet.set(mode,[]);
 if(!sheet.get(mode).includes(g))sheet.get(mode).push(g);
}
for(const [k,row] of INDEPENDENT_V130){
 for(const [mode,rules] of Object.entries(typedDefinitionsV130)){
  const f=row[fKeyV130(mode)];if(!f)continue;
  for(const rule of rules)if(rule.axis.test(f.axis)&&rule.anchor.test(f.text)&&!rule.veto?.test(f.text))attachTypedV130(k,mode,rule);
 }
 for(const rule of typedDeepV130){
  const x=row[rule.a],y=row[rule.b];
  if(x&&y&&(!rule.axisA||rule.axisA.test(x.axis))&&(!rule.axisB||rule.axisB.test(y.axis))&&rule.testA.test(x.text)&&rule.testB.test(y.text))attachTypedV130(k,'deep',rule);
 }
}
function typedHitsV130(ak,bk,mode){
 const groups=typedV130Sheets.get(ak)?.get(mode);
 return groups?.filter(g=>g.editions.has(bk)&&(mode!=='visual'||visibleInBothV130(g,ak,bk))).sort((a,b)=>a.editions.size-b.editions.size||a.id.localeCompare(b.id))||[];
}
function typedPeerKeysV130(ak,mode){
 const sheet=typedV130Sheets.get(ak);const out=new Set();
 if(sheet)for(const [t,list] of sheet)if(mode===t||mode==='discovery'||mode==='deep')for(const g of list)for(const k of g.editions)if(ak!==k&&(mode!=='visual'||visibleInBothV130(g,ak,k)))out.add(k);
 return out;
}
function typedFacetProofV130(a,b,mode){
 const ak=editionKey(a),bk=editionKey(b);if(ak===bk)return null;
 const l=INDEPENDENT_V130.get(ak),r=INDEPENDENT_V130.get(bk);
 if(!l||!r||!typedV130Sheets.has(ak)||!typedV130Sheets.has(bk))return null;
 const cross=(a.media_type||a.mediaType)!==(b.media_type||b.mediaType);
 if(mode==='deep'&&!cross)return null;
 const selected=[], fields=[];
 let tag=null;
 if(mode==='deep'){
  const mechanism=typedHitsV130(ak,bk,'deep')[0];
  if(mechanism){selected.push(mechanism);fields.push(mechanism.a,mechanism.b);}
  else {
   // Look for two independent dimensions: the initiating plot or the formal
   // operation, plus its emotional effect or ethical stakes. This is not a
   // "same genre" admission and does not imply identical outcomes.
   const pairs=[];
   for(const op of ['story','visual'])for(const payoff of ['idea','mood']){
    const x=typedHitsV130(ak,bk,op)[0],y=typedHitsV130(ak,bk,payoff)[0];
    if(x&&y)pairs.push({x,y,op,payoff,rarity:x.editions.size*y.editions.size});
   }
   const p=pairs.sort((u,v)=>u.rarity-v.rarity)[0];
   if(!p)return null;
   selected.push(p.x,p.y);fields.push(fKeyV130(p.op),p.payoff);
  }
 }else {
  let g=typedHitsV130(ak,bk,mode)[0];
  if(mode==='discovery'){
   const matches=['story','visual','idea','mood'].flatMap(t=>typedHitsV130(ak,bk,t));
   g=matches.sort((x,y)=>x.editions.size-y.editions.size||x.key.localeCompare(y.key))[0];
  }
  if(!g)return null;
  selected.push(g);fields.push(fKeyV130(g.mode));tag=g.mode;
 }
 const cites=fields.flatMap(f=>[[ak,l[f]],[bk,r[f]]].map(([edition,rec])=>({edition,source:rec.url,label:rec.label,kind:rec.kind,facet:f})));
 const details=[l[fields[0]].text,r[fields[0]].text];
 const q=fields.some(f=>l[f].kind==='inference'||r[f].kind==='inference');
 const framing=mode==='deep'?'매체를 건너 비교할 지점':mode==='discovery'?'새 작품을 만나는 단서':q?'비교해서 읽을 지점':'함께 볼 지점';
 const note=selected.map(g=>g.label).join(' / ');
 let evidence=framing+' · '+note+'\n〈'+a.title+'〉 '+details[0]+'\n〈'+b.title+'〉 '+details[1];
 if(fields.length>1)evidence+='\n두 번째 단서 · 〈'+a.title+'〉 '+l[fields[1]].text+' 〈'+b.title+'〉 '+r[fields[1]].text;
 // Both field readings are explicit on DEEP; no guessed causal arrow from
 // separate observations. Exposure history uses the edition-specific
 // details, so replaying with only a different label is not a new lens.
 return {axis:selected.map(g=>g.key).join('+'),tier:'sourced-facets',method:'typed-bilateral',score:Math.min(.989,.949+Math.min(.018,1/Math.max(...selected.map(g=>g.editions.size))*.075)+(fields.length>1?.016:0)),citations:cites,details,evidence,tag,fields};
}
