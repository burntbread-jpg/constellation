/** Freeze genuine candidate/legacy comparisons in opaque order, without review scores.
 * Usage: node scripts/freeze-visual-replacement-k-panel.mjs PANEL-NAME [A,B,...]
 * The blind reviewer reads panel-*.json only. Never alter an existing panel.
 */
import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-l/',j='quality/visual-legacy-audit/',read=(p)=>JSON.parse(fs.readFileSync(p)),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const name=process.argv[2],cohorts=(process.argv[3]||'A,B,C,D,E').split(',');if(!name||!/^[-a-zA-Z0-9]+$/.test(name))throw Error('Panel name required');
const panel=d+'panel-'+name+'.json',mapFile=d+'panel-map-'+name+'.json';
if(fs.existsSync(panel)||fs.existsSync(mapFile))throw Error('Already frozen');
const queue=read(d+'queue.json').flatMap(x=>x.rows),byRow=new Map(queue.map(x=>[x.row,x]));
const audit=read(j+'merged-audit.json'),old=new Map(audit.flatMap(x=>x.exposures.map(e=>[e.row,x.audit]))),all=[];
const entries=[];
const normalize=v=>({text:v.text||v.verifiedClaim||'',url:v.url,label:v.label,anchor:v.anchor});
const add=(details,internal)=>{
 const id=hash(details).slice(0,24);if(all.some(x=>x.id===id))return;
 all.push({id,...details});entries.push({id,...internal,digest:hash(details)});
};
const seenPrior=new Set(fs.readdirSync(d).filter(x=>/^panel-map-.*\.json$/.test(x)).flatMap(x=>read(d+x).map(r=>r.digest)));
for(const c of cohorts){
 const rows=read(d+'cohort-'+c+'.json').flatMap(x=>x.rows);
 const legacyFile=d+'legacy-'+c+'.json',researched=fs.existsSync(legacyFile)?read(legacyFile):[];
 const proposalFiles=fs.readdirSync(d).filter(n=>new RegExp('^proposals-'+c+'(?:[0-9]+)?\\.json$').test(n)).sort();
 const proposals=proposalFiles.flatMap(n=>read(d+n));
 const gapsFile=d+'gaps-'+c+'.json',gaps=fs.existsSync(gapsFile)?read(gapsFile):[];
 if(researched.length!==rows.length||new Set(researched.map(x=>x.row)).size!==rows.length||researched.some(x=>!rows.some(y=>y.row===x.row&&y.source===x.source&&y.sourceId===x.sourceId&&y.oldTarget===x.oldTarget&&y.oldTargetId===x.oldTargetId)))throw Error('Incomplete exact L legacy audit '+c);
 if(rows.some(x=>!proposals.some(p=>p.row===x.row)&&!gaps.some(g=>g.row===x.row)))throw Error('L research denominator incomplete '+c);

 // Candidate exact copy; no status labels or old candidate titles exposed to graders.
 for(const p of proposals){
   const q=byRow.get(p.row);
   if(!q||!rows.some(x=>x.row===p.row)||p.source!==q.source||p.sourceId!==q.sourceId||p.oldTarget!==q.oldTarget||p.oldTargetId!==q.oldTargetId||p.status!=='source-checked')throw Error('Candidate outside frozen scope '+c+'/'+p.row);
   const details={source:p.source,sourceId:p.sourceId,target:p.target,targetId:p.targetId,reason:p.bridge+'\n〈'+p.source.split('|').slice(2).join('|')+'〉 '+p.visualA.text+'\n〈'+p.target.split('|').slice(2).join('|')+'〉 '+p.visualB.text,aEvidence:[normalize(p.visualA)],bEvidence:[normalize(p.visualB)],sourceIdentity:p.sourceIdentity,targetIdentity:p.targetIdentity};
   if(seenPrior.has(hash(details)))continue;
   add(details,{kind:'candidate',row:p.row,proposal:p});
 }
 // Only previously unpaired or disputed existing rows need regrading in this
 // wave, but every such row stays in the fixed 162-slot ledger.
 for(const q of rows){
   const research=researched.find(x=>x.row===q.row);
   if(research&&(research.source!==q.source||research.oldTarget!==q.oldTarget))throw Error('Legacy research identity changed '+q.row);
   const ae=[...(q.aEvidence||[]),...(research?.aEvidence||[])].map(normalize),be=[...(q.bEvidence||[]),...(research?.bEvidence||[])].map(normalize);
   const details={source:q.source,sourceId:q.sourceId,target:q.oldTarget,targetId:q.oldTargetId,reason:q.oldReason,aEvidence:ae,bEvidence:be,sourceIdentity:null,targetIdentity:null};
   if(seenPrior.has(hash(details)))continue;
   add(details,{kind:'legacy',row:q.row});
 }
}
if(!all.length)throw Error('Empty panel');
const key=x=>hash('Constellation-L-blind-'+name+':'+x.id);
all.sort((a,b)=>key(a).localeCompare(key(b)));
entries.sort((a,b)=>all.findIndex(x=>x.id===a.id)-all.findIndex(x=>x.id===b.id));
fs.writeFileSync(panel,JSON.stringify(all,null,2)+'\n');fs.writeFileSync(mapFile,JSON.stringify(entries,null,2)+'\n');
console.log(JSON.stringify({file:panel,map:mapFile,rows:all.length,sha256:createHash('sha256').update(fs.readFileSync(panel)).digest('hex'),candidate:entries.filter(x=>x.kind==='candidate').length,legacy:entries.filter(x=>x.kind==='legacy').length}));
