import {readFile,writeFile} from 'node:fs/promises';
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const before=await load('quality/reports/v130-repair-holdout.json');
const ratings=await load('quality/reports/v130-repair-independent-ratings.json');
const after=new Map((await load(process.argv[2])).map(x=>[x.id,x]));
const summary=Object.fromEntries(['total','provided'].map(key=>[key,{denominator:0,pass:0,partial:0,fail:0}]));
const byMode={};const failures=[];for(const row of before){
 const r=ratings.find(t=>t.id===row.id);if(!r||!['pass','partial','fail'].includes(r.grade))throw Error(row.id);
 const mode=byMode[row.mode]??={denominator:0,provided:0,pass:0,partial:0,fail:0};
 mode.denominator++;mode.provided+=+!!row.target;mode[r.grade]++;
 for(const key of ['total',...(row.target?['provided']:[])]){summary[key].denominator++;summary[key][r.grade]++}
 if(r.grade==='fail'&&row.target){const a=after.get(row.id);if(!a||a.reason===row.reason)throw Error('Still exposed: '+row.id);
   failures.push({id:row.id,mode:row.mode,source:row.source,priorTarget:row.target,finding:r.note,newTarget:a.target,newReason:a.reason,postRepairStatus:a.target?'replacement-not-graded':'withheld'});}
}
const sourceNotes=[['171187b2','상점 출입구 음료 자판기가 원문 장소이며 빈집이 아니다. 재확인 전 과거 추천 사유 격리.','https://www.tvusd.k12.ca.us/cms/lib/CA02208611/Centricity/Domain/5824/The%20Road%20Text.pdf#page=17'],['11a288a5','천문연구소가 관측 자료를 보유한다. 지동설 문제와 관측 기록 자체를 혼동하면 안 된다.','https://www.anime-chi.jp/story/detail.php?id=9'],['03b6efd6','수술한 융커스의 경고·실종 이후 과거와 이어진다. 서명이 첫 단서라는 이전 사유는 기각.','https://www.ntv.co.jp/monster/static/story.html']];
if(failures.length!==7)throw Error('Wrong audit denominator');
await writeFile('quality/reports/v130-repair-d-replay.json',JSON.stringify({scope:'Frozen blind 60, 10 per mode and 5 per stratum; after-review guard replay is not a new blind score. No generalization from this purposively stratified small sample.',summary,byMode,sourceNotes,failures},null,2)+'\n');
