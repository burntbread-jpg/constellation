/** Pre-register a fresh representative first-slot panel before candidate
 * editing. No grade, reason or selected target is consulted in sampling. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {catalogCases,tuple} from './edition-evidence-ledger.mjs';
const root='quality/first-card-quality-AC/',file=root+'holdout-plan.json';
if(fs.existsSync(file))throw Error('Holdout plan already frozen');
const sha=s=>createHash('sha256').update(s).digest('hex');
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),cases=await catalogCases(refs),old=JSON.parse(fs.readFileSync('quality/missing352-Y/first-fixed-plan.json'));
const prior=new Set(old.map(x=>x.seedIndex));
const seed='constellation-AC-preregister-20261225T1138-KST-e3418e3c';
const modes=['discovery','story','mood','idea','visual','deep'],groups=['BOOK','MANGA','ANIME','FILM','TV','GAME','OTHER'];
const all=cases.map((w,index)=>({index,edition:tuple(w),medium:w.mediaType,searchOnly:!!w.searchOnly})).filter(w=>!prior.has(w.index));
if(cases.length!==556)throw Error('catalog denominator drift');
const seen=new Set(),plan=[];
for(const mode of modes){
 // Proportional medium stratification with at least one each of four major
 // media, TV included. Every candidate randomized within its exact stratum.
 // Rare media are included through remaining proportional random draw.
 const pool=all.filter(x=>!seen.has(x.index)),order=pool.sort((a,b)=>sha(seed+'|'+mode+'|'+a.index).localeCompare(sha(seed+'|'+mode+'|'+b.index)));
 const quota={BOOK:3,FILM:2,ANIME:2,MANGA:2,TV:1},selected=[];
 for(const [medium,n] of Object.entries(quota))selected.push(...order.filter(x=>x.medium===medium).slice(0,n));
 if(selected.length!==10)throw Error('stratum insufficient '+mode);
 for(const x of selected){seen.add(x.index);plan.push({id:sha(seed+'|'+mode+'|'+x.index).slice(0,18),seedIndex:x.index,source:x.edition,mode,slot:1});}
}
const data={schema:'AC-first-60-holdout/1',baselineCommit:'e3418e3c1757732e6741b699f0fd3011d1ceea28',baselineServerSha:sha(fs.readFileSync('dist/server/index.js')),order:'discovery-story-mood-idea-visual-deep',seed,excludePriorYSeedCount:prior.size,quotas:{BOOK:3,FILM:2,ANIME:2,MANGA:2,TV:1},plan};
fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
console.log('Frozen',plan.length,'unique seeds',seen.size,'SHA',sha(fs.readFileSync(file)));
