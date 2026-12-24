import {readFile,writeFile} from 'node:fs/promises';
const before=JSON.parse(await readFile('quality/reports/v130-facet-holdout.json','utf8'));
const after=JSON.parse(await readFile(process.argv[2]||'/tmp/v130-post-c.json','utf8'));
const rerun=new Map(after.map(x=>[x.id,x]));
const list={'01f9d0d8':'만화 아키라에 극장판의 팔 형상을 잘못 대입','0a90d7ba':'같은 판본 혼동이 다른 모드에 재등장','024347eb':'실제 습격을 취재를 위한 위장으로 바꿈','02819b17':'우주선과 행성의 시간·위치를 혼동','0a8c1b94':'어린 시절의 가고시마 약속을 후기 전개와 혼동'};
const results=before.filter(x=>list[x.id]).map(x=>{
 const y=rerun.get(x.id);if(!y||!x.reason||y.reason===x.reason)throw Error('Unrepaired sampled row '+x.id);
 return {id:x.id,mode:x.mode,source:x.source,priorTarget:x.target,issue:list[x.id],newTarget:y.target,newReason:y.reason,status:y.target?'changed; not newly graded':'withheld',oldReasonIdentical:false};
});
if(results.length!==5)throw Error('Missing required independent-audit case');
await writeFile('quality/reports/v130-audit-repair-replay.json',JSON.stringify({scope:'Same sampled starting source, previous tab sequence, deterministic card selector; original rating preserved unchanged. New card not deemed correct merely because different.',results},null,2)+'\n');
