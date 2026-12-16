import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {workReferences} from './build.mjs';

const file = path => new URL('../'+path,import.meta.url);
const read = async path => JSON.parse(await readFile(file(path),'utf8'));
const key = ({id,title,mediaType,year}) => JSON.stringify([id||null,title,mediaType,year]);
const shared = await readFile(file('src/work-reference.js'),'utf8');
const {missingCreator} = await import('data:text/javascript;base64,'+
  Buffer.from(shared+'\nexport {missingCreator}').toString('base64'));
const counts = rows => {
  const count = predicate => rows.filter(predicate).length;
  return {
    records:rows.length,
    fieldUpdates:count(w=>w.fields.length),
    addedArt:count(w=>w.fields.includes('posterUrl')),
    addedCredits:count(w=>w.credit==='filled'),
    correctedCredits:count(w=>w.credit==='corrected'),
    addedYears:count(w=>w.fields.includes('year')),
    revisedLines:count(w=>w.fields.includes('editorialIntro')),
    descriptionGrammar:count(w=>w.grammar),
    missingArt:count(w=>w.missing.includes('posterUrl')),
    missingCredits:count(w=>w.missing.includes('creator')),
    missingYears:count(w=>w.missing.includes('year')),
    priorLineRetainedForReview:count(w=>w.lineHold),
    complete:count(w=>!w.missing.length),
    unchangedComplete:count(w=>!w.missing.length&&!w.fields.length),
    updatedComplete:count(w=>!w.missing.length&&w.fields.length),
    quarantined:count(w=>w.status==='quarantined'),
    directOnly:count(w=>w.directOnly),
    relatedAliases:count(w=>w.aliasOf)
  };
};

export async function coverage() {
  const base=await workReferences({includeCompletion:false}),current=await workReferences();
  const proof=new Map((await read('quality/reports/catalog-completion.json')).map(row=>[key(row),row]));
  const seeds=await read('quality/recommendation-eval-set.json');
  const rows=base.map((original,index)=>{
    const {title,mediaType,year,id}=original,work=current[index],review=proof.get(key(original));
    const fields=['creator','posterUrl','year','editorialIntro'].filter(field=>original[field]!==work[field]);
    const missing=['creator','posterUrl','year','editorialIntro'].filter(field=>field==='creator'
      ?missingCreator(work.creator):!work[field]);
    const alias=review?.duplicateOf;
    return {index,id:id||null,title,mediaType,year,
      prior:seeds.some(seed=>seed.title===title&&seed.mediaType===mediaType&&seed.year===year),
      status:work.catalogStatus==='quarantined'?'quarantined':missing.length?'hold':fields.length?'updated':'retained',
      fields,missing,
      ...(fields.includes('creator')?{credit:missingCreator(original.creator)?'filled':'corrected'}:{}),
      ...(work.description!==original.description?{grammar:true}:{}),
      ...(review?.hold?{reason:review.hold}:{}),...(review?.lineHold?{lineHold:true}:{}),
      ...(alias?{aliasOf:base.findIndex(row=>key(row)===key(alias))}:{}),
      ...(work.directOnly?{directOnly:true}:{}),...(work.providerOnly?{provider:work.providerId}:{})};
  });
  const outside=await read('src/server/catalog-exclusions.json');
  const historical=(await read('quality/reports/editorial-162-audit.json')).filter(w=>w.status==='held');
  const mapping=await read('src/server/editorial-edition-links.json');
  return {
    scope:'v119 public work references. Index and (id,title,mediaType,year) refer to the original record; changes and sources are in catalog-completion.json. No external search universe, archive, account, or new recommendation approvals.',
    prior:counts(rows.filter(w=>w.prior)),remaining:counts(rows.filter(w=>!w.prior)),all:counts(rows),
    separateLists:{excluded:outside.length,editionMappings:mapping.length,historicalHolds:historical.length,
      historicalHoldsStillOutside:historical.filter(w=>!rows.some(item=>item.id===w.id)).length},
    records:rows
  };
}

export function serializeCoverage({records,...summary}){
  return JSON.stringify(summary,null,2).slice(0,-2)+',\n  "records": [\n'+
    records.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}\n';
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=await coverage();
  await writeFile(file('quality/reports/catalog-coverage.json'),serializeCoverage(result));
  console.log(result.remaining);
}
