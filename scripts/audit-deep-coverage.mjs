import fs from 'node:fs';import {deepBridgeLedger} from './deep-pair-ledger.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));
const [oldfile,newfile,out,csv]=process.argv.slice(2);if(!csv)throw Error('audit-deep-coverage OLD_556_MATRIX NEW_556_MATRIX OUTPUT_JSON OUTPUT_CSV');
const inv=read('quality/reports/v130-edition-facets-inventory.json').rows,old=read(oldfile),current=read(newfile);
if([old,current,inv].some(x=>x.length!==556))throw Error('All original 556 are mandatory');
const compact=inv.filter(r=>r.evidenceBatch).map(r=>[r.editionKey,Object.fromEntries(Object.entries(r.fields).filter(([,s])=>s.source).map(([k,s])=>[k,{url:s.source.url}]))]);
const {entries,duplicate}=await deepBridgeLedger(compact),adj=new Map(),cross={};
for(const e of entries){for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){if(!adj.has(a))adj.set(a,new Set());adj.get(a).add(b);}
 const mk=[e.a.split('|')[0],e.b.split('|')[0]].sort().join(' ↔ ');cross[mk]=(cross[mk]||0)+1;}
const split={},reasons={},change={unchangedPositive:0,stayedZero:0,opened:0,lost:0};const table=[['editionId','editionKey','bucket','reviewed','documentedPeers','beforeShown','afterShown','diagnostic']];
for(const [i,w] of inv.entries()){
 const a=old[i],b=current[i];const k=w.editionKey;if([a,b].some(x=>x.title!==w.title||x.year!==w.year||x.mediaType!==w.mediaType))throw Error('Mismatched matrix '+i);
 const before=a.tabCounts.deep,now=b.tabCounts.deep,degree=adj.get(k)?.size||0;
 const g=split[w.mediaType]??={n:0,before0:0,after0:0,before3:0,after3:0,served:0};
 g.n++;g.before0+=Number(!before);g.after0+=Number(!now);g.before3+=Number(before===3);g.after3+=Number(now===3);g.served+=now;
 change[before?(now?'unchangedPositive':'lost'):(now?'opened':'stayedZero')]++;
 const r=now?'served':!w.evidenceBatch?'no verified edition sheet':!degree?'no admitted cross-medium pair':'pair exists but no eligible target passes public card filters';
 if(!now)reasons[r]=(reasons[r]||0)+1;
 table.push([w.id,k,w.bucket,!!w.evidenceBatch,degree,before,now,r]);
}
fs.writeFileSync(out,JSON.stringify({starts:556,authored:entries.length+duplicate.length,admitted:entries.length,endpointEditions:adj.size,duplicate,cross,split,change,emptyReasons:reasons},null,2)+'\n');
const escape=x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
fs.writeFileSync(csv,'\ufeff'+table.map(line=>line.map(escape).join(',')).join('\n')+'\n');
