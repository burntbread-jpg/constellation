import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-l/',k='quality/visual-replacement-k/',j='quality/visual-legacy-audit/';
const read=p=>JSON.parse(fs.readFileSync(p)),hash=x=>createHash('sha256').update(x).digest('hex'),planPath=d+'post-L-seed-plan.json';
const base=read(k+'final-replay.json'),q=read(d+'queue.json');
if(process.argv.includes('--plan')){
 if(fs.existsSync(planPath))throw Error('L plan already locked');
 const qs=new Set(q.map(x=>x.seedIndex)),kp=read(k+'post-K-seed-plan.json'),prior=new Set([...kp.target,...kp.outside].map(x=>x.seedIndex));
 for(const x of read(j+'post-j-heldout-36.json'))prior.add(Number(x.row.split('-')[1]));
 const select=(label,inside,preferred)=>{
  const eligible=base.seedStates.map((x,i)=>({seedIndex:i,edition:x.edition,id:x.id})).filter(x=>qs.has(x.seedIndex)===inside&&!prior.has(x.seedIndex)).sort((a,b)=>hash('L-predeclared-v1:'+label+':'+a.edition).localeCompare(hash('L-predeclared-v1:'+label+':'+b.edition)));
  const chosen=Object.entries(preferred).flatMap(([m,n])=>eligible.filter(x=>x.edition.startsWith(m+'|')).slice(0,n));
  for(const x of eligible){if(chosen.length>=12)break;if(!chosen.some(y=>y.seedIndex===x.seedIndex))chosen.push(x);}
  if(chosen.length!==12)throw Error('L independent strata shortage');return chosen;
 };
 const plan={schema:'fixed-L-heldout/1',target:select('target',true,{ANIME:3,BOOK:3,FILM:2,MANGA:3,TV:1}),outside:select('outside',false,{ANIME:3,BOOK:2,FILM:3,MANGA:2,TV:2}),priorExcluded:[...prior]};
 fs.writeFileSync(planPath,JSON.stringify(plan,null,2)+'\n');console.log('L holdout plan SHA',hash(fs.readFileSync(planPath)));process.exit(0);
}
const replay=read(process.argv[2]),plan=read(planPath);
for(const label of ['target','outside']){
 const f=d+'post-L-'+label+'-36.json';if(fs.existsSync(f))throw Error('L holdout already frozen');
 const rows=plan[label].flatMap(w=>Array.from({length:3},(_,i)=>{const c=replay.visual.find(x=>x.seedIndex===w.seedIndex&&x.rank===i+1);return {id:'L-'+label+'-'+w.seedIndex+'-'+(i+1),mode:'VISUAL',source:w.edition,sourceId:w.id,rank:i+1,target:c?.target||null,targetId:c?.targetId||null,reason:c?.reason||null,citations:c?.citations||[]};}));
 fs.writeFileSync(f,JSON.stringify(rows,null,2)+'\n');console.log(label,rows.length,rows.filter(x=>x.target).length,hash(fs.readFileSync(f)));
}
