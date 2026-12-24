import worker from '../dist/server/index.js';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const refs=JSON.parse(readFileSync('dist/client/work-reference.json'));
const scenes=readFileSync('src/server/connection-scenes.js','utf8');
const {bridgeWorks}=await import('data:text/javascript;base64,'+Buffer.from('const WORK_REFERENCES=[];\n'+scenes+'\nexport {bridgeWorks}').toString('base64'));
refs.push(...bridgeWorks);
const modes=['deep','story','mood','idea','visual','discovery'];
const journey=process.argv.includes('--journey');
const queue=new Map();
const results=[],failures=[],counts={};
globalThis.fetch=async()=>Response.json({}, {status:503});
for(const [index,w] of refs.entries()){
  const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey};
  const shown=[], previousReasons=[];
  for(const tab of modes){
    const discovery=tab==='discovery';
    const res=await worker.fetch(new Request('https://site.test/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'10.1.'+Math.floor(index/250)+'.'+index%250,'x-taste-check':'1'},
      body:JSON.stringify({work,shown:shown.slice(-18),previousReasons,mode:discovery?'deep':tab,scope:discovery?'discovery':'featured'})
    }),{});
    const {items=[]}=await res.json();
    if(journey){shown.push(...items.map(x=>x.title));previousReasons.push(...items.map(x=>[x.title,x.reason]));}
    const issue=[];
    if(!res.ok||items.length!==3)issue.push('count:'+res.status);
    if(items.some(x=>x.title===work.title)||new Set(items.map(x=>x.title)).size!==items.length)issue.push('duplicate');
    if(items.some(x=>!x.reason||!x.connectionBasis||x.reason.includes('undefined')))issue.push('reason');
    const reasons=items.filter(x=>!x.exploratory).map(x=>x.reason);
    if(items.some(item=>!['pair','scene','parallel'].includes(item.connectionBasis)||item.reason.includes('↔')))issue.push('weak');
    const parts=reasons.flatMap(r=>r.split(/[.?]\s+/u).map(s=>s.replace(/[.?]$/u,'')));
    if(new Set(parts).size!==parts.length)issue.push('repeatedSentence');
    if(reasons.some(r=>r.includes(' — ')))issue.push('narrowFallback');
    if(new Set(reasons.map(r=>r.split('. ').at(-1))).size!==reasons.length)issue.push('repeatedConclusion');
    if(new Set(reasons).size!==reasons.length)issue.push('repeatedReason');
    if(!w.searchOnly&&items.some(x=>x.connectionBasis==='parallel'))issue.push('coreNeedsComparison');
    if(issue.length)failures.push({index,title:w.title,tab,issue});
    for(const x of items){
      counts[x.connectionBasis]=(counts[x.connectionBasis]||0)+1;
      if(x.connectionBasis!=='parallel')continue;
      const source=[w.mediaType,w.year,w.title,w.id||w.providerId||''];
      const target=[x.mediaType,x.year,x.title,x.id];
      const key=JSON.stringify([source,target]);
      if(!queue.has(key))queue.set(key,{source,target,modes:[],reasons:[]});
      const entry=queue.get(key);
      entry.modes.push(tab);
      if(!entry.reasons.includes(x.reason))entry.reasons.push(x.reason);
    }
    results.push([index,w.title,tab,items.map(x=>[x.title,x.connectionBasis,x.sharedTags,x.reason])]);
    if(w.title==='듄')console.log(work.year,tab,items.map(x=>x.title).join('/'));
  }
}
const core=results.filter(([i])=>!refs[i].searchOnly);
const reviewed={sources:core.length/modes.length,cards:core.length*3};
for(const [, , ,items] of core)for(const [,basis] of items)reviewed[basis]=(reviewed[basis]||0)+1;
const distinct=new Set(),pending=new Set();
for(const [index,,,items] of results)for(const [title,basis] of items){
  const key=index+'|'+title;
  distinct.add(key);
  if(basis==='motif')pending.add(key);
}
const report={distinct:distinct.size,legacyTemplatePairs:pending.size,parallelEditions:queue.size,reviewed,sources:refs.length,decks:results.length,counts,failures};
console.log(JSON.stringify({...report,failures:failures.length,sample:failures.slice(0,3)}));
if(process.argv.includes('--details')){
  mkdirSync('.review-tools',{recursive:true});
  const parallelEditions=[...queue.values()].sort((a,b)=>b.modes.length-a.modes.length);
  writeFileSync('.review-tools/'+(journey?'journey':'default')+'-links.json',JSON.stringify({report,results,parallelEditions}));
}
if(failures.length)process.exitCode=1;
