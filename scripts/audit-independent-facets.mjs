import {readFile,writeFile} from 'node:fs/promises';
import {catalogCases,assembleEvidence,inventory,kinds} from './edition-evidence-ledger.mjs';
const cases=await catalogCases(JSON.parse(await readFile('dist/client/work-reference.json','utf8')));
const evidence=await assembleEvidence(cases),result=await inventory(cases,evidence);
const isFilled=f=>['source-supported','grounded-reading'].includes(f.status);
result.allFour=result.rows.filter(r=>kinds.every(k=>isFilled(r.fields[k]))).length;
result.editionsWithNoSource=result.rows.filter(r=>!r.evidenceBatch).length;
result.notReviewed=result.rows.filter(r=>!r.evidenceBatch&&!r.lookupHold).length;
result.sourceSupported=Object.values(result.totals).reduce((n,t)=>n+(t['source-supported']||0),0);
result.groundedReadings=Object.values(result.totals).reduce((n,t)=>n+(t['grounded-reading']||0),0);
result.uniqueSourceURLs=new Set(result.rows.flatMap(r=>kinds.filter(k=>isFilled(r.fields[k])).map(k=>r.fields[k].source.url))).size;
if(process.argv.includes('--write')){
 await writeFile('quality/reports/v130-edition-facets-inventory.json',JSON.stringify(result,null,2)+'\n');
 const csvCell=s=>{let text=s==null?'':String(s);if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'};
 const cols=['edition_id','title','year','medium','evidence_batch',...kinds.flatMap(k=>[k+'_status',k+'_axis',k+'_claim',k+'_source',k+'_source_url',k+'_source_evidence']), 'lookup_holds'];
 const lines=[cols,...result.rows.map(r=>[r.id,r.title,r.year,r.mediaType,r.evidenceBatch,...kinds.flatMap(k=>{const f=r.fields[k];return [f.status,f.axis,f.text,f.source?.label,f.source?.url,f.source?.anchor]}),r.lookupHold?.map(h=>h.reason).filter(Boolean).join('; ')])];
 await writeFile('quality/reports/v130-edition-facets.csv','\ufeff'+lines.map(row=>row.map(csvCell).join(',')).join('\n')+'\n');
}
console.log(JSON.stringify(Object.fromEntries(Object.entries(result).filter(([key])=>key!=='rows')),null,2));
