/** Deterministic stratified actual API output, no selection by pass/fail.
 * Exclude seeds touched by first three independent panels to avoid regrading;
 * include empty slots explicitly and preserve only displayed evidence.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-legacy-audit/',r=f=>JSON.parse(fs.readFileSync(d+f));
const b=r('final-replay.json');
const panels=['1','new-strict','calibration'].flatMap(p=>r('recheck-panel-'+p+'.json'));
const touched=new Set(panels.flatMap(x=>x.exposures.map(e=>e.source)));
const key=w=>createHash('sha256').update('constellation-J-post-holdout-v1:'+w.edition).digest('hex');
const groups=['ANIME','BOOK','FILM','GAME','MANGA','TV'];
const picks=groups.flatMap(g=>b.seedStates.map((w,i)=>({...w,seedIndex:i})).filter(x=>x.edition.startsWith(g+'|')&&!touched.has(x.edition)).sort((a,b)=>key(a).localeCompare(key(b))).slice(0,g==='FILM'?3:g==='GAME'?1:2));
if(picks.length!==12)throw Error('Stratum lacked seeds');
const rows=picks.flatMap(w=>Array.from({length:3},(_,i)=>{
 const c=b.visual.find(x=>x.seedIndex===w.seedIndex&&x.rank===i+1);
 return {row:'JH-'+w.seedIndex+'-'+(i+1),mode:'VISUAL',source:w.edition,sourceId:w.id,rank:i+1,target:c?.target||null,targetId:c?.targetId||null,reason:c?.reason||null,citations:c?.citations||[]};
}));
fs.writeFileSync(d+'post-j-heldout-36.json',JSON.stringify(rows,null,2)+'\n');
console.log('fixed',rows.length,'shown',rows.filter(x=>x.target).length,'sha',createHash('sha256').update(fs.readFileSync(d+'post-j-heldout-36.json')).digest('hex'));
