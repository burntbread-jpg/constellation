import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p));
const all=read(process.argv[2]);
assert.equal(all.length,60);
const after=new Map(all.map(r=>[r.id,r]));
const entries=new Map();
for(const arm of ['x','y']){
 const prefix='quality/reports/v130-typed-e-';
 const source=new Map(read(prefix+'independent-'+arm+'.json').map(r=>[r.id,r]));
 for(const grade of read(prefix+'ratings-'+arm+'.json')){
  const old=source.get(grade.id), next=after.get(grade.id);
  assert.deepEqual([old.source,old.mode,old.slotIndex],[next.source,next.mode,next.slotIndex]);
  if(grade.grade!=='fail'||!old.target)continue;
  // Same target is permitted in future if the unsupported explanation does
  // not recur. This is regression tracking, not a new semantic assessment.
  assert.notEqual(old.reason,next.reason,old.id);
  const key=old.id+'|'+old.reason;
  if(!entries.has(key))entries.set(key,{id:old.id,mode:old.mode,source:old.source,formerTarget:old.target,nowTarget:next.target,oldReasonAbsent:true,arms:[]});
  entries.get(key).arms.push(arm);
 }
}
const partial=after.get('af57a0faefa1');
console.log(JSON.stringify({scope:'Old supplied fail rationales, frozen E sample only. Targeted replay, not independent regrading. No assessment of replacement content.',failedPublishedReasons:entries.size,allPreviousReasonsAbsent:true,rows:[...entries.values()],extraPartialReplay:{source:partial.source,mode:partial.mode,oldTarget:['시간을 달리는 소녀',2010,'FILM'],nowTarget:partial.target,reference:'https://jfdb.jp/en/title/2290'}},null,2));
