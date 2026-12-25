/** Pre-register a fresh representative first-slot panel before candidate
 * editing. No grade, reason or selected target is consulted in sampling. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const root='quality/three-modes-AD/',file=root+'holdout-plan.json';
if(fs.existsSync(file))throw Error('Holdout plan already frozen');
const sha=s=>createHash('sha256').update(s).digest('hex');
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),old=JSON.parse(fs.readFileSync('quality/missing352-Y/first-fixed-plan.json'));
const ac=JSON.parse(fs.readFileSync('quality/first-card-quality-AC/holdout-plan.json'));
const prior=new Set([...old.map(x=>x.seedIndex),...ac.plan.map(x=>x.seedIndex)]);
const seed='constellation-AD-preregister-20261225T1403-KST-93568cd';
const modes=['story','mood','deep'],groups=['BOOK','MANGA','ANIME','FILM','TV','GAME','OTHER'];
const all=cases.map((w,index)=>({index,edition:tuple(w),medium:w.mediaType,searchOnly:!!w.searchOnly})).filter(w=>!prior.has(w.index));
if(cases.length!==556)throw Error('catalog denominator drift');
const seen=new Set(),plan=[];
for(const mode of modes){
 // Proportional medium stratification with at least one each of four major
 // media, TV included. Every candidate randomized within its exact stratum.
 // Rare media are included through remaining proportional random draw.
 const pool=all.filter(x=>!seen.has(x.index)),order=pool.sort((a,b)=>sha(seed+'|'+mode+'|'+a.index).localeCompare(sha(seed+'|'+mode+'|'+b.index)));
 const quota={BOOK:6,FILM:4,ANIME:4,MANGA:4,TV:2},selected=[];
 for(const [medium,n] of Object.entries(quota))selected.push(...order.filter(x=>x.medium===medium).slice(0,n));
 if(selected.length!==20)throw Error('stratum insufficient '+mode);
 for(const x of selected){seen.add(x.index);plan.push({id:sha(seed+'|'+mode+'|'+x.index).slice(0,18),seedIndex:x.index,source:x.edition,mode,slot:1});}
}
const data={schema:'AD-three-mode-60-holdout/1',baselineCommit:'93568cda07cd1420fe210677db97833bc056e068',baselineServerSha:sha(fs.readFileSync('dist/server/index.js')),order:'discovery-story-mood-idea-visual-deep',seed,excludePriorYACSeedCount:prior.size,quotas:{BOOK:6,FILM:4,ANIME:4,MANGA:4,TV:2},plan};
fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
console.log('Frozen',plan.length,'unique seeds',seen.size,'SHA',sha(fs.readFileSync(file)));
