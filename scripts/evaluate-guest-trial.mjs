import fs from 'node:fs';import worker from '../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const get=(title,year)=>{const r=refs.find(w=>w.title===title&&(!year||w.year===year)&&!w.searchOnly);if(!r)throw Error(title);return {...r,id:r.id||r.providerId||'catalog:'+(r.canonicalKey||r.mediaType.toLowerCase()+':'+r.title.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase()+':'+r.year)}};
const family=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사'].map(t=>get(t)),sf=['공각기동대','매트릭스','블레이드 러너','가타카','신세기 에반게리온'].map(t=>get(t));
const seeds=['인터스텔라','신세기 에반게리온','기생충','위플래쉬','센과 치히로의 행방불명','퍼소나','이터널 선샤인','컨택트'].map(t=>get(t));
const modes=['deep','story','mood','idea','visual','discovery'];
const results=[];let i=0;
globalThis.fetch=async()=>Response.json({},{status:503});
const profiles=[['family',family],['sf',sf]];
const ids=d=>d.items.map(x=>x.id);
const orderChanged=(a,b)=>JSON.stringify(ids(a))!==JSON.stringify(ids(b));
const setChanged=(a,b)=>JSON.stringify([...ids(a)].sort())!==JSON.stringify([...ids(b)].sort());
const savedMatches=(deck,list)=>deck.items.filter(x=>list.some(w=>w.id===x.id||w.title===x.title&&Number(w.year)===Number(x.year)&&w.mediaType===x.mediaType));
const compact=d=>({trial:d.trial||null,items:d.items.map(({id,title,year,mediaType,similarity,personalization,archiveMatch})=>({id,title,year,mediaType,similarity,personalization,archiveMatch}))});
async function measure(work,mode,trialWorks,preview){let r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'guest-trial-eval-'+i++,'x-taste-check':'1'},body:JSON.stringify({work,mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured',trialWorks,...(preview?{modePreview:'v130'}:{})})}),{});if(!r.ok)throw Error(r.status);return r.json()}
for(const preview of [false,true])for(const source of seeds)for(const mode of modes){
 const baseline=await measure(source,mode,[],preview),record={preview,source:[source.id,source.title,source.year],mode,baseline:compact(baseline),profiles:[]};
 for(const [profile,list] of profiles){
  let prior=baseline;
  for(const n of [1,3,5]){
    const works=list.slice(0,n),d=await measure(source,mode,works,preview),nonExclusion=savedMatches(baseline,works).length===0,additions=works.slice(n===1?0:n===3?1:3);
    record.profiles.push({profile,n,nonExclusion,ordered:orderChanged(baseline,d),membership:setChanged(baseline,d),stepNonExclusion:savedMatches(prior,additions).length===0,stepOrdered:orderChanged(prior,d),stepMembership:setChanged(prior,d),leak:savedMatches(d,works).length,positive:d.items.filter(x=>x.personalization>0).length,changedSharedSimilarity:d.items.filter(x=>baseline.items.some(y=>x.id===y.id&&x.similarity!==y.similarity)).length,deck:compact(d)});
    prior=d;
  }
 }
 const A=record.profiles.find(p=>p.profile==='family'&&p.n===5),B=record.profiles.find(p=>p.profile==='sf'&&p.n===5);
 record.oppositeNonExclusion=A.nonExclusion&&B.nonExclusion&&savedMatches(A.deck,sf).length===0&&savedMatches(B.deck,family).length===0;
 record.oppositeOrdered=orderChanged(A.deck,B.deck);record.oppositeMembership=setChanged(A.deck,B.deck);
 results.push(record);
}
const summarize=preview=>{
 const r=results.filter(x=>x.preview===preview),p=r.flatMap(x=>x.profiles),non=p.filter(x=>x.nonExclusion);
 return {decks:r.length,comparisons:p.length,noExclusion:non.length,ordered:non.filter(x=>x.ordered).length,membership:non.filter(x=>x.membership).length,leak:p.reduce((a,x)=>a+x.leak,0),positive:non.filter(x=>x.positive).length,oppositeNoExclusion:r.filter(x=>x.oppositeNonExclusion).length,oppositeOrder:r.filter(x=>x.oppositeNonExclusion&&x.oppositeOrdered).length,oppositeSet:r.filter(x=>x.oppositeNonExclusion&&x.oppositeMembership).length,steps:[1,3,5].map(n=>{const v=p.filter(x=>x.n===n&&x.stepNonExclusion);return {n,count:v.length,order:v.filter(x=>x.stepOrdered).length,set:v.filter(x=>x.stepMembership).length,positive:v.filter(x=>x.positive).length}}),modeCoverage:Object.fromEntries(modes.map(m=>{const v=r.filter(x=>x.mode===m).flatMap(x=>x.profiles).filter(x=>x.nonExclusion);return [m,{noExclusion:v.length,membership:v.filter(x=>x.membership).length,order:v.filter(x=>x.ordered).length}]}))};
};
const report={method:'Actual worker.fetch, offline public fixtures; every comparison has same source and mode, no prior exposure; all 0/1/3/5 steps recorded. Non-exclusion means no baseline panel work is among currently saved editions. No human satisfaction inference.',default:summarize(false),preview:summarize(true),profiles:profiles.map(([name,w])=>({name,works:w.map(({id,title,year,mediaType})=>({id,title,year,mediaType}))})),results};
fs.writeFileSync('quality/guest-trial-T/personalization-replay.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({default:report.default,preview:report.preview},null,2));
