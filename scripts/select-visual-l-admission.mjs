import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-l/',read=n=>JSON.parse(fs.readFileSync(d+n)),exists=n=>fs.existsSync(d+n),sha=n=>createHash('sha256').update(fs.readFileSync(d+n)).digest('hex');
const panels=[],pending=[];
for(const p of fs.readdirSync(d).filter(n=>/^panel-[A-E](?:[0-9]+|-[a-zA-Z0-9_-]+)?\.json$/.test(n)).sort()){
 const z=p.slice(6,-5),m='panel-map-'+z+'.json',r='ratings-'+z+'.json';
 if(!exists(m)||!exists(r)){pending.push(z);continue;}
 const x=read(p),y=read(r),arr=Array.isArray(y)?y:y.results||y.ratings||[];
 if(arr.length!==x.length||new Set(arr.map(v=>v.id)).size!==x.length||arr.some(v=>!x.some(a=>a.id===v.id))){pending.push(z);continue;}
 const g={};for(const a of arr){const k=a.grade||a.verdict;g[k]=(g[k]||0)+1;}
 panels.push({panel:p,panelSha:sha(p),map:m,mapSha:sha(m),ratings:r,ratingsSha:sha(r),counts:g});
}
const ids=[];
for(const p of fs.readdirSync(d).filter(x=>/^identity-panel-(?:ALL|REPAIR|[A-E])\.json$/.test(x))){
 if(exists('identity-panel-ALL.json')&&!['identity-panel-ALL.json','identity-panel-REPAIR.json'].includes(p))continue;
 const r=p.replace('identity-panel','identity-ratings');if(!exists(r))continue;
 const a=read(p),raw=read(r),b=Array.isArray(raw)?raw:raw.results||raw.ratings||[];
 if(b.length!==a.length||new Set(b.map(x=>x.id)).size!==a.length||b.some(x=>!a.some(y=>y.id===x.id)))continue;
 ids.push({panel:p,panelSha:sha(p),ratings:r,ratingsSha:sha(r)});
}
fs.writeFileSync(d+'admission.json',JSON.stringify({schema:'constellation-l-independent-admission/1',queueSha:read('frozen-manifest.json').files['queue.json'],panels,pending},null,2)+'\n');
if(ids.length)fs.writeFileSync(d+'identity-admission.json',JSON.stringify({panels:ids},null,2)+'\n');
console.log(JSON.stringify({panels:panels.map(x=>[x.panel,x.counts]),pending,identities:ids.length}));
