/** Review receipts are separate immutable data. Only strict passes identified
 * in those receipts enter the ordinary build. Corrected proposals have their
 * own source file; old failed pair prose remains available for audit. */
import fs from 'node:fs';import {createHash} from 'node:crypto';import {join} from 'node:path';
const dir='quality/visual-batches',reports='quality/reports';
const manifests=[
 ['i-a.json','v130-i-a-editorial-ratings.json'],
 ['i-final-copy-remedies.json','v130-i-final-copy-remedy-ratings.json'],
 ['i-target2-copy-remedies.json','v130-i-target2-copy-remedy-ratings.json'],
 ['i-b.json','v130-i-b-editorial-ratings.json'],
 ['i-c.json','v130-i-c-editorial-ratings.json'],['i-c-extra.json','v130-i-c-editorial-ratings.json'],
 ['i-d.json','v130-i-d-editorial-ratings.json'],
 ['i-d-extra.json','v130-i-d-extra-ratings.json'],
 ['i-d-remedy-proposals.json','v130-i-d-remedy-ratings.json'],
 ['i-d-firebird-remedy.json','v130-i-d-firebird-ratings.json'],
 ['i-c-remedy-proposals.json','v130-i-c-remedy-ratings.json'],
 ['i-a-remedy-proposals.json','v130-i-a-date-only-ratings.json'],
 ['i-b-remedy-proposals.json','v130-i-b-remedy-ratings.json'],
 ['i-a-extra.json','v130-i-a-extra-remedy-ratings.json'],['i-a-remedy-proposals.json','v130-i-a-extra-remedy-ratings.json']
];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const entries=[];
const held=fs.existsSync(join(dir,'post-audit-holds.json'))?JSON.parse(fs.readFileSync(join(dir,'post-audit-holds.json'))):[];
for(const [file,audit] of manifests){
 if(!fs.existsSync(join(dir,file))||!fs.existsSync(join(reports,audit)))continue;
 const items=JSON.parse(fs.readFileSync(join(dir,file))),raw=JSON.parse(fs.readFileSync(join(reports,audit))),ratings=Array.isArray(raw)?raw:raw.results||raw.ratings;
 if(!Array.isArray(ratings))throw Error(audit+' requires an array of pair decisions');
 for(const row of items){if(held.some(h=>h.file===file&&h.a===row.a&&h.b===row.b))continue;const r=ratings.find(x=>x.a===row.a&&x.b===row.b&&(!x.file||x.file===file));if(r?.grade==='pass')entries.push({file,a:row.a,b:row.b,sha256:digest(row),review:audit});}
}
fs.writeFileSync(join(dir,'admission.json'),JSON.stringify({rule:'Strict source review only. Partial, fail, missing and unverified pairs excluded.',entries},null,2)+'\n');console.log(entries.length);
