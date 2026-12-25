import fs from 'node:fs';import {createHash} from 'node:crypto';
const d='quality/visual-replacement-l/',c=process.argv[2];if(!/^(?:[A-E]|ALL)$/.test(c||''))throw Error('Cohort name');
const cohorts=c==='ALL'?['A','B','C','D','E']:[c],output=d+'identity-panel-'+c+'.json',hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
if(fs.existsSync(output))throw Error('Identity panel already frozen');
const proposals=cohorts.flatMap(x=>JSON.parse(fs.readFileSync(d+'proposals-'+x+'.json'))),refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json')),tuple=w=>[w.mediaType,w.year,w.title].join('|'),seen=new Set();
const raw=cohorts.flatMap(x=>JSON.parse(fs.readFileSync(d+'identities-'+x+'.json')));
const unique=new Map();for(const x of raw){if(x.runtimeRekey===false)continue;
 const needs=proposals.some(p=>p.source===x.edition&&(!p.sourceId||['catalog:undefined','undefined'].includes(p.sourceId))||p.target===x.edition&&(!p.targetId||p.targetId===x.verifiedProviderId));
 if(!needs&&!/^(?:anilist:|wikidata:)/.test(x.verifiedProviderId||''))continue;
 if(unique.has(x.edition)&&unique.get(x.edition).verifiedProviderId!==x.verifiedProviderId)throw Error('Conflicting new provider '+x.edition);if(!unique.has(x.edition))unique.set(x.edition,x);}
const rows=[...unique.values()].map(x=>{
 const e=x.edition,id=x.verifiedProviderId;
 if(!proposals.some(p=>p.source===e||p.target===e)||!((id?.startsWith('anilist:')&&/^https:\/\/anilist\.co\/(manga|anime)\/\d+(?:\/|$)/.test(x.url||''))||(id?.startsWith('wikidata:')&&/^https:\/\/(?:www\.)?wikidata\.org\/wiki\/Q[1-9]\d*(?:$|[?#])/.test(x.url||'')))||!x.creator||!x.claim)throw Error('Unbound or invalid identity '+e);
 const local=refs.filter(w=>tuple(w)===e).map(w=>({edition:e,providerId:w.providerId||w.id||null,canonicalKey:w.canonicalKey||null,creator:w.creator,originalTitle:w.originalTitle||null,searchOnly:!!w.searchOnly,poster:!!w.posterUrl}));
 if(local.length!==1||seen.has(e))throw Error('Ambiguous duplicate identity '+e);seen.add(e);
 const clean={edition:e,verifiedProviderId:id,url:x.url,creator:x.creator,claim:x.claim,local};return {id:hash(clean).slice(0,24),...clean};
});
if(!rows.length){console.log('No new identity requests');process.exit(0)}
fs.writeFileSync(output,JSON.stringify(rows,null,2)+'\n');console.log(output,rows.length,createHash('sha256').update(fs.readFileSync(output)).digest('hex'));
