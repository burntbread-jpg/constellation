// Frozen independent adjudications; does not edit either the sample or ratings.
import fs from 'node:fs';import {createHash} from 'node:crypto';
const path='quality/reports/v130-typed-e-',load=(p)=>JSON.parse(fs.readFileSync(p));
const grades=new Set(['pass','partial','fail']),hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const runs=['x','y'].map(version=>{
 const f=path+'independent-'+version+'.json',g=path+'ratings-'+version+'.json';
 const rows=load(f),ratings=load(g),m=new Map(ratings.map(r=>[r.id,r]));
 if(rows.length!==60||new Set(rows.map(r=>r.id)).size!==60||ratings.length!==60||m.size!==60)throw Error('Wrong coverage: '+version);
 const summary={total:60,provided:0,empty:0,strict:0,partial:0,fail:0},byMode={};
 const vals=rows.map(a=>{
  const r=m.get(a.id);if(!r||!grades.has(r.grade)||!r.note?.trim()||!a.target&&r.grade!=='fail')throw Error('Wrong ID/grade '+a.id);
  const b=byMode[a.mode]??={total:0,provided:0,strict:0,partial:0,fail:0};b.total++;b.provided+=+!!a.target;summary.provided+=+!!a.target;summary.empty+=+!a.target;
  const key=r.grade==='pass'?'strict':r.grade;summary[key]++;b[key]++;return {...a,grade:r.grade,note:r.note};
 });
 return{version,sampleSha256:hash(f),ratingSha256:hash(g),summary,byMode,vals};
});
const xy=[],d={newlyFilled:0,newlyEmpty:0,sameEmpty:0,sameCardAndReason:0,sameShownDifferentlyRated:0,changedTargetOrReason:0,previousUnfilledNowStrict:0,previousNonpassNowStrict:0,previousStrictNowNonpass:0};
for(const [i,a] of runs[0].vals.entries()){
 const b=runs[1].vals[i];for(const k of ['id','mode','source','slotIndex','stratum'])if(JSON.stringify(a[k])!==JSON.stringify(b[k]))throw Error('Not paired: '+k+' '+a.id);
 if(!a.target&&!b.target)d.sameEmpty++;else if(!a.target){d.newlyFilled++;d.previousUnfilledNowStrict+=+(b.grade==='pass');}else if(!b.target)d.newlyEmpty++;else if(JSON.stringify(a.target)===JSON.stringify(b.target)&&a.reason===b.reason){d.sameCardAndReason++;d.sameShownDifferentlyRated+=+(a.grade!==b.grade);}else d.changedTargetOrReason++;
 d.previousNonpassNowStrict+=+(a.grade!=='pass'&&b.grade==='pass');d.previousStrictNowNonpass+=+(a.grade==='pass'&&b.grade!=='pass');
 xy.push({id:a.id,mode:a.mode,source:a.source,slotIndex:a.slotIndex,x:{target:a.target,grade:a.grade,note:a.note},y:{target:b.target,grade:b.grade,note:b.note}});
}
console.log(JSON.stringify({scope:'Identical preregistered source/mode/slot. Different independent AI graders, not human behavior, single judge per variant, no statistical or causal conclusion. X=0da0a4a; Y=typed frozen worker.',runs:runs.map(({vals,...r})=>r),paired:d,rows:xy},null,2));
