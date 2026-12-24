// In-sample coverage diagnostics only. This is not an independent relevance
// rating. All 556 provider/edition starts and missing facets are retained.
import fs from 'node:fs';import vm from 'node:vm';
const rows=JSON.parse(fs.readFileSync('quality/reports/v130-edition-facets-inventory.json')).rows;
const compact=rows.map(r=>[r.editionKey,Object.fromEntries(Object.entries(r.fields).filter(([,f])=>f.source).map(([k,f])=>[k,{...f,url:f.source.url,label:f.source.label,kind:f.status==='source-supported'?'observed':'inference'}]))]);
const counts=new Map();for(const [k] of compact)counts.set(k,1+(counts.get(k)||0));
const ctx={INDEPENDENT_V130:new Map(compact.filter(([k,v])=>counts.get(k)===1&&Object.keys(v).length))};
vm.createContext(ctx);
const filenames=['typed-story-v130.js','typed-mood-v130.js','typed-mood-supplement-v130.js','typed-idea-v130.js','typed-visual-v130.js','typed-deep-v130.js','typed-sourced-match-v130.js'];
for(const file of filenames)vm.runInContext(fs.readFileSync('src/server/'+file,'utf8'),ctx);
const stats=vm.runInContext(`Object.fromEntries(['story','mood','idea','visual','deep'].map(mode=>{
 const groups=[...typedV130Reverse.values()].filter(g=>g.mode===mode);
 const memberships=new Set(),pers=new Set(),pairs=new Set();
 for(const g of groups)for(const a of g.editions){
  memberships.add(a);
  for(const b of g.editions)if(a!==b&&(mode!=='deep'||a.split('|')[0]!==b.split('|')[0])&&
     (mode!=='visual'||visibleInBothV130(g,a,b))&&a.split('|').slice(2).join('|')!==b.split('|').slice(2).join('|')){
    pairs.add([a,b].sort().join('~'));pers.add(a);
  }
 }
 return [mode,{families:groups.length,rulesWithDirectPeer:groups.filter(g=>g.editions.size>=2).length,editionMemberships:memberships.size,editionsWithReachablePeer:pers.size,distinctUnorderedPairs:pairs.size}];
}))`,ctx);
const upper={story:0,mood:0,idea:0,visual:0,deep:0,discovery:0};const byMedium={};
for(const r of rows){const f=Object.fromEntries(Object.entries(r.fields).map(([k,v])=>[k,!!v.source]));for(const k of ['story','mood','idea'])upper[k]+=+f[k];
 upper.visual+=+f.form;upper.deep+=Number((f.story||f.form)&&(f.mood||f.idea));upper.discovery+=+Object.values(f).some(Boolean);
 byMedium[r.mediaType]??={sources:0,story:0,mood:0,idea:0,form:0};byMedium[r.mediaType].sources++;for(const k of ['story','mood','idea','form'])byMedium[r.mediaType][k]+=+f[k];
}
const slots=3*Object.values(upper).reduce((x,y)=>x+y,0);
console.log(JSON.stringify({schema:'typed-pair-audit/1',starts:rows.length,perMode:stats,byMedium,sourceSideOnly:{upperQualifiedStarts:upper,theoreticalMaxSlots:slots,possibleSlots:18*rows.length,maximumAverageDistinct:slots/rows.length,minimumAdditionalDeckSlotsFor16:16*rows.length-slots,minimumAdditionalSourceFacetModeGapsAtThreePerGap:Math.ceil((16*rows.length-slots)/3),caution:'Upper bound for solely independently sourced cards under current per-mode requirements. Generous: allows all book forms as visual, treats every supported source as having 3 distinct independently supported targets, no duplicates, no recognition/quality exclusions. Not a bound on historical mixed-source v129 or legacy evidence, and fixing one title may fix multiple mode gaps.'}},null,2));
