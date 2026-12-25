/** Runtime-safe evidence ledger: only earlier admitted exact receipts and fresh
 * independently strict proposals with bilateral checked URLs. No score from prose. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../quality/reason-grounding-m/',import.meta.url);const read=async n=>JSON.parse(await readFile(new URL(n,root),'utf8'));const sha=v=>createHash('sha256').update(v).digest('hex');
export async function reasonGroundingLedgerM(){
 const manifest=await read('frozen-ledger-manifest.json');for(const [f,expected] of Object.entries(manifest.files))if(sha(await readFile(new URL(f,root)))!==expected)throw Error('Frozen M ledger changed '+f);
 const prior=await read('prior-receipts.json'),proposals=await read('new-proposals.json');
 const ratings=await read('new-ratings.json').catch(e=>{if(e.code==='ENOENT')return [];throw e;});
 const votes=new Map(ratings.map(x=>[x.id,x]));if(votes.size!==ratings.length)throw Error('Duplicate M review');
 const panel=await read('new-panel.json');if(JSON.stringify(panel)!==JSON.stringify(proposals.map(({receipt,...x})=>x)))throw Error('M new proposal changed since panel freeze');
 if(ratings.length&&ratings.length!==proposals.length)throw Error('M partial ratings are not a finalized admission');
 const repairs=await read('new-repair-proposals.json');const repairPanel=await read('new-repair-panel.json');const repairRatings=await read('new-repair-ratings.json').catch(e=>{if(e.code==='ENOENT')return [];throw e});if(JSON.stringify(repairPanel)!==JSON.stringify(repairs.map(({receipt,priorId,...x})=>x))||repairs.some(e=>!proposals.some(p=>p.id===e.priorId)))throw Error('M repair panel mismatch');if(repairRatings.length&&repairRatings.length!==repairs.length)throw Error('M repair incomplete');for(const r of repairRatings){if(votes.has(r.id))throw Error('M duplicate repair review');votes.set(r.id,r)}
 const targetPanel=await read('panel-S-targeted.json'),targetRatings=await read('ratings-S-targeted.json');
 const targetBy=new Map(targetRatings.map(x=>[x.id,x]));if(targetPanel.length!==6||targetBy.size!==6||targetPanel.some(x=>!targetBy.has(x.id)))throw Error('Incomplete S actual receipt adjudication');
 for(const x of targetPanel){const e=[...proposals,...repairs].find(v=>v.id===x.id);if(!e||e.reason!==x.reason||e.source!==x.source||e.target!==x.target||e.mode!==x.mode||!e.sourceIds.includes(x.sourceId)||!e.targetIds.includes(x.targetId)||e.citations.some(c=>!x.sources.some(v=>v.edition===c.edition&&v.source===c.source)))throw Error('S actual receipt identity/copy mismatch '+x.id);}
 const fresh=[...proposals,...repairs].filter(e=>{const final=targetBy.get(e.id);if(final&&(!['strict','pass'].includes(final.grade)||e.citations.some(c=>!(final.checked||[]).includes(c.source))))return false;const v=votes.get(e.id);if(!['strict','pass'].includes(v?.grade))return false;const checked=new Set(v.checked||[]);return [e.source,e.target].every(k=>e.citations.some(c=>c.edition===k&&checked.has(c.source)));}).map(e=>({...e,receipt:'M-independent:'+e.id}));
 const scopes=new Map();for(const e of [...fresh,...prior.edges]){
  const key=JSON.stringify([e.source,e.target,e.mode]);if(scopes.has(key))continue;
  if(e.source===e.target||!['deep','story','mood','idea','visual','discovery'].includes(e.mode)||!Array.isArray(e.sourceIds)||!Array.isArray(e.targetIds)||!e.sourceIds.length||!e.targetIds.length||[...e.sourceIds,...e.targetIds].some(x=>!x||['undefined','catalog:undefined'].includes(x))||!e.sourceCreator||!e.targetCreator||!e.reason?.trim()||!e.receipt||![e.source,e.target].every(k=>e.citations.some(c=>c.edition===k&&/^https:\/\//.test(c.source)&&c.label)))throw Error('Invalid M evidence receipt '+e.id);
  scopes.set(key,e);
 }
 // Same two verified facts and the same authored comparative inference remain
 // applicable when reading a bilateral comparison in reverse. Never derive
 // a reversed discovery claim, which depends on the reader's exposure.
 for(const e of [...scopes.values()]){
  if(e.mode==='discovery'||e.receipt.startsWith('M-independent:'))continue;
  // Only the explicit, named two-sided format is reversible without prose edits.
  const a=e.source.split('|').slice(2).join('|'),b=e.target.split('|').slice(2).join('|');
  if(!e.reason.includes('〈'+a+'〉')||!e.reason.includes('〈'+b+'〉'))continue;
  const key=JSON.stringify([e.target,e.source,e.mode]);if(scopes.has(key))continue;
  scopes.set(key,{...e,id:sha(e.id+'|reverse').slice(0,20),source:e.target,target:e.source,sourceCreator:e.targetCreator,targetCreator:e.sourceCreator,sourceIds:e.targetIds,targetIds:e.sourceIds,receipt:e.receipt+'|same-two-facts-reverse'});
 }
 return [...scopes.values()];
}
