// Replay the same 30 pre-existing synthetic archived tastes. The previous
// personalization audit's profile plans are fixed, no pair-aware sampling.
import fs from 'node:fs';
import worker from '../dist/server/index.js';
const plan=JSON.parse(fs.readFileSync(new URL('../quality/personal-relevance-AA/profile-plan.json',import.meta.url)));
const refs=JSON.parse(fs.readFileSync(new URL('../dist/client/work-reference.json',import.meta.url)));
const result=[];
const get=entry=>{const r=refs[entry.index];if([r.mediaType,r.year,r.title].join('|')!==entry.edition||r.creator!==entry.creator)throw Error('Frozen edition changed '+entry.edition);return {...r,id:entry.id}};
let call=0;
async function request(trialWorks){
 const response=await worker.fetch(new Request('https://fixture.test/api/constellation/associations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'ab-replay-'+call++},body:JSON.stringify({trialWorks})}),{});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
for(const p of plan){
 const works=p.saved.map(get),d=await request(works);
 if(d.associationSummary.works!==works.length)throw Error('Missing exact saved edition '+p.id);
 result.push({id:p.id,works:works.map(w=>({id:w.id,edition:[w.mediaType,w.year,w.title].join('|'),creator:w.creator})),...d});
}
const totals={profiles:result.length,profilesWithChecked:result.filter(x=>x.associations.length).length,savedWorks:result.reduce((a,x)=>a+x.associationSummary.works,0),pairedWorks:result.reduce((a,x)=>a+x.associationSummary.paired,0),checkedConnections:result.reduce((a,x)=>a+x.associationSummary.verifiedConnections,0),modes:Object.fromEntries(['story','mood','idea'].map(m=>[m,result.flatMap(x=>x.associations).filter(a=>a.mode===m).length]))};
const output={totals,profiles:result};
console.log(JSON.stringify(totals));
fs.writeFileSync(new URL('../quality/constellation-meaning-AB/fixed30-replay.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
