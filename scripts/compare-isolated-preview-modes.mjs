import fs from 'node:fs';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {catalogCases} from './edition-evidence-ledger.mjs';
const [oldfile,newfile]=process.argv.slice(2);if(!newfile)throw Error('Provide two built workers');
const [a,b]=await Promise.all([oldfile,newfile].map(p=>import(pathToFileURL(resolve(p))).then(x=>x.default)));
const cases=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json'))),modes=['story','mood','idea','visual','discovery'];
globalThis.fetch=async()=>Response.json({},{status:503});const changes=Object.fromEntries(modes.map(m=>[m,[]])),digest=r=>JSON.stringify(r.items.map(x=>[x.title,x.mediaType,x.year,x.reason,x.modeEvidence]));
for(const [i,w] of cases.entries())for(const mode of modes){
 const data={work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},mode:mode==='discovery'?'deep':mode,scope:mode==='discovery'?'discovery':'featured',modePreview:'v130',shown:[],previousReasons:[]};
 const bodies=await Promise.all([a,b].map(async wk=>{const r=await wk.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'compare-'+i,'x-taste-check':'1'},body:JSON.stringify(data)}),{});if(!r.ok)throw Error('HTTP'+r.status);return r.json()}));
 if(digest(bodies[0])!==digest(bodies[1]))changes[mode].push([w.mediaType,w.year,w.title]);
}
console.log(JSON.stringify({starts:cases.length,tabs:modes.length,total:cases.length*modes.length,changes},null,2));
