/** Fixed seed plan independent of K outcomes. Later materialize only actual
 * API output, including every blank slot, no info on old/new or grades. */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-k/',base=JSON.parse(fs.readFileSync('quality/visual-legacy-audit/final-replay.json')),queue=JSON.parse(fs.readFileSync(d+'queue.json'));
const stableHash=v=>createHash('sha256').update(v).digest('hex'),planPath=d+'post-K-seed-plan.json';
if(process.argv.includes('--plan')){
 if(fs.existsSync(planPath))throw Error('Plan already locked');
 const targetIds=new Set(queue.map(x=>x.seedIndex));
 const oldJ=new Set(JSON.parse(fs.readFileSync('quality/visual-legacy-audit/post-j-heldout-36.json')).map(x=>Number(x.row.split('-')[1])));
 const select=(label,target,counts)=>Object.entries(counts).flatMap(([media,n])=>base.seedStates.map((x,i)=>({seedIndex:i,edition:x.edition,id:x.id})).filter(x=>x.edition.startsWith(media+'|')&&targetIds.has(x.seedIndex)===target&&!oldJ.has(x.seedIndex)).sort((a,b)=>stableHash('K-'+label+'-frozen-v1:'+a.edition).localeCompare(stableHash('K-'+label+'-frozen-v1:'+b.edition))).slice(0,n));
 const target=select('target',true,{ANIME:2,BOOK:2,FILM:3,MANGA:3,TV:2}),outside=select('outside',false,{ANIME:2,BOOK:2,FILM:4,MANGA:2,TV:2});
 if(target.length!==12||outside.length!==12)throw Error('Insufficient strata');
 fs.writeFileSync(planPath,JSON.stringify({schema:'K-holdout-fixed-seeds/1',target,outside},null,2)+'\n');
 console.log('Plan SHA',stableHash(fs.readFileSync(planPath)));process.exit(0);
}
const source=process.argv[2];if(!source||!fs.existsSync(planPath))throw Error('Use fixed plan and actual replay file');
const replay=JSON.parse(fs.readFileSync(source)),plan=JSON.parse(fs.readFileSync(planPath));
for(const label of ['target','outside']){
 const path=d+'post-K-'+label+'-36.json';if(fs.existsSync(path))throw Error('Panel already frozen');
 const rows=plan[label].flatMap(w=>Array.from({length:3},(_,i)=>{
 const c=replay.visual.find(x=>x.seedIndex===w.seedIndex&&x.rank===i+1);
 return {id:'K-'+label+'-'+w.seedIndex+'-'+(i+1),mode:'VISUAL',source:w.edition,sourceId:w.id,rank:i+1,target:c?.target||null,targetId:c?.targetId||null,reason:c?.reason||null,citations:c?.citations||[]};
 }));
 fs.writeFileSync(path,JSON.stringify(rows,null,2)+'\n');
 console.log(label,rows.length,'shown',rows.filter(x=>x.target).length,'SHA',stableHash(fs.readFileSync(path)));
}
