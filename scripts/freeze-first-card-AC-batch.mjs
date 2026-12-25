import fs from 'node:fs';import {createHash} from 'node:crypto';const root='quality/first-card-quality-AC/',c=process.argv[2],admission=process.argv.includes('--admission'),read=f=>JSON.parse(fs.readFileSync(root+f)),sha=x=>createHash('sha256').update(x).digest('hex'),write=(f,v)=>fs.writeFileSync(root+f,JSON.stringify(v,null,2)+'\n');
if(!/^[A-E]$/.test(c))throw Error('invalid cohort');
const cohort=read('cohort-'+c+'.json'),proposals=read('proposals-'+c+'.json'),gaps=read('gaps-'+c+'.json'),by=new Map(cohort.map(x=>[x.seedIndex,x]));
if(cohort.length!==24||proposals.length+gaps.length!==24||new Set([...proposals,...gaps].map(x=>x.seedIndex)).size!==24||[...proposals,...gaps].some(x=>!by.has(x.seedIndex)))throw Error('Incomplete cohort '+c);
for(const p of proposals){const src=by.get(p.seedIndex);if(src.source!==p.source||src.sourceId!==p.sourceId||src.sourceCreator!==p.sourceCreator||src.mode!==p.mode||!p.reason||!p.targetEvidence?.url||!p.sourceEvidence?.url)throw Error('Cohort source drift '+p.seedIndex)}
const panel=proposals.map(p=>({...p,id:sha(JSON.stringify(p)).slice(0,20)})).sort((a,b)=>sha('AC-source-review-'+a.id).localeCompare(sha('AC-source-review-'+b.id))),name='panel-'+c+'.json';
if(!admission){if(fs.existsSync(root+name))throw Error('already frozen');write(name,panel);console.log(c,panel.length,sha(fs.readFileSync(root+name)))}else{
 const ratings=read('ratings-'+c+'.json'),frozen=read(name);if(JSON.stringify(frozen)!==JSON.stringify(panel)||ratings.length!==panel.length||ratings.some((r,i)=>r.id!==panel[i].id))throw Error('Incomplete ratings '+c);
 write('admission-'+c+'.json',{schema:'AC-independent-admission/1',cohort:c,files:Object.fromEntries(['cohort-'+c+'.json','proposals-'+c+'.json','gaps-'+c+'.json',name,'ratings-'+c+'.json'].map(f=>[f,sha(fs.readFileSync(root+f))]))});
 console.log(c,ratings.filter(r=>r.grade==='strict'||r.grade==='pass').length,'/',ratings.length,'strict');
}
