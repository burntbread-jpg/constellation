// Deterministic first discovery session, stratified across illustrated and
// search-only works. Never send anything to production. No author selection.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import worker from '../dist/server/index.js';
const refs=JSON.parse(readFileSync('dist/client/work-reference.json'));
const tabs=['deep','story','mood','idea','visual','discovery'];
const seed=x=>createHash('sha256').update(x).digest('hex');
const buckets=[refs.filter(w=>!w.searchOnly),refs.filter(w=>w.searchOnly)];
globalThis.fetch=async()=>Response.json({},{status:503});
const stage=process.argv.includes('--repair-holdout')?'d':process.argv.includes('--facets-holdout')?'c':process.argv.includes('--holdout')?'b':'a';
const prior=stage==='d'?['v130-mode-sample-draft.json','v130-mode-holdout.json','v130-facet-holdout.json']:stage==='c'?['v130-mode-sample-draft.json','v130-mode-holdout.json']:stage==='b'?['v130-mode-sample-draft.json']:[];
const omitted=new Set(prior.flatMap(name=>JSON.parse(readFileSync('quality/reports/'+name)).map(r=>r.source.join('|'))));
const rows=[];
for(const tab of tabs)for(const [group,pool] of buckets.entries()){
 const ordered=pool.filter(w=>!omitted.has([w.title,w.year,w.mediaType].join('|'))).map(work=>({key:seed('130evidence/'+stage+'/'+tab+'/'+work.canonicalKey+'/'+work.year+'/'+work.title),work})).sort((x,y)=>x.key.localeCompare(y.key));
 for(const {key,work:w} of ordered.slice(0,5)){
  const work={...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},shown=[],previousReasons=[];
  for(const t of tabs){
   const response=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'sample-'+key,'x-taste-check':'1'},body:JSON.stringify({modePreview:"v130",work,shown,previousReasons,mode:t==='discovery'?'deep':t,scope:t==='discovery'?'discovery':'featured'})}),{});
   if(!response.ok)throw Error(response.status);
   const {items}=await response.json();if(t===tab){
    const x=items[parseInt(key.slice(0,2),16)%Math.max(1,items.length)];
    rows.push({id:key.slice(0,8),mode:t,source:[w.title,w.year,w.mediaType],target:x?[x.title,x.year,x.mediaType]:null,reason:x?.reason||null,stratum:group?'search':'illustrated',shownThisTab:items.length});break;
   }for(const x of items){previousReasons.push([x.title,x.reason]);shown.push(x.title)}
  }
 }
}
console.log(JSON.stringify(rows.sort((a,b)=>a.id.localeCompare(b.id)),null,2));
