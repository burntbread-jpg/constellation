import {loadALRuntimeSnapshot,verifyALAssets} from './release-runtime-al.mjs';
import {reasonGroundingLedgerM} from './reason-grounding-ledger-m.mjs';
import {archiveMeaningAB} from './archive-meaning-AB-ledger.mjs';
import {firstCardLedgerAC} from './first-card-quality-AC-ledger.mjs';
import {threeModesLedgerAD} from './three-modes-AD-ledger.mjs';
import {deepLedgerAE} from './deep-search-AE-ledger.mjs';
import {search18LedgerAE} from './search18-ledger-AE.mjs';
import {homeFirstLedgerV} from './home-first-ledger-v.mjs';
import {catalogWideLedgerW} from './catalog-wide-W-ledger.mjs';
import {catalogMissing352X} from './catalog-missing352-X-ledger.mjs';
import {catalogMissing352Y} from './catalog-missing352-Y-ledger.mjs';
import {visualLegacyAttestations} from './visual-legacy-attestation.mjs';
import {visualLegacyFacts,expandVisualLegacyKeys} from './visual-legacy-facts.mjs';
import {visualPairLedger} from './visual-pair-ledger.mjs';
import {visualReplacementLedgerK} from './visual-replacement-ledger-k.mjs';
import {visualReplacementLedgerL} from './visual-replacement-ledger-l.mjs';
import {deepBridgeLedger} from './deep-pair-ledger.mjs';
import {assembleEvidence,catalogCases,kinds,tuple} from './edition-evidence-ledger.mjs';
import {mkdir, readFile, readdir, copyFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

export const bundles = {
  client: [
    'src/client/00-auth.js',
    'src/work-reference.js',
    'src/client/01-core.js',
    'src/client/02-recommendations.js',
    'src/client/03-archive.js',
    'src/client/navigation.js',
    'src/client/04-events.js'
  ],
  trial: ['src/guest-trial.js','src/client/guest-trial.js'],
  reasonCards: ['src/client/reason-cards.js'],
  review: [
    'src/client/05-ai-ab.js',
    'src/client/06-duplicates.js'
  ],
  server: [
    'src/work-reference.js',
    'src/guest-trial.js',
    'src/server/01-providers.js',
    'src/server/02-storage.js',
    'src/server/03-taste-engine.js',
    'src/server/04-archive.js',
    'src/server/connection-themes.js',
    'src/server/connection-scenes.js',
    'src/server/connection-motifs.js',
    'src/server/connection-parallels.js',
    'src/server/connection-comparisons.js',
    'src/server/edition-links.js',
    'src/server/visual-evidence-v130.js',
    'src/server/mode-evidence-v130.js',
    'src/server/sourced-modes-v130.js',
    'src/server/typed-story-v130.js',
    'src/server/typed-mood-v130.js',
    'src/server/typed-mood-supplement-v130.js',
    'src/server/typed-idea-v130.js',
    'src/server/typed-visual-v130.js',
    'src/server/typed-deep-v130.js',
    'src/server/typed-sourced-match-v130.js',
    'src/server/deep-pair-v130.js',
    'src/server/visual-pair-i-v130.js',
    'src/server/edition-claim-guard-v130.js',
    'src/server/mode-policy-v130.js',
    'src/server/reason-grounding-m.js',
    'src/server/05-recommendations.js',
    'src/server/05-recommendations-preview-v130.js',
    'src/server/guest-trial.js',
    'src/server/06-router.js'
  ]
};

// Preload only the illustrated, reviewed subset, not the entire editorial archive.
export async function instantReferences() {
  const exclusions = JSON.parse(await readFile(join(root, 'src/server/catalog-exclusions.json'), 'utf8'));
  const blocked = new Set(exclusions.map(item => item.id));
  // Description, tags, and recognition are used when selecting, saving, and ranking.
  // Omit private review history and fields not needed by the public client.
  const fields = ['id','providerId','externalId','canonicalKey','title','originalTitle','aliases','cardFamily',
    'year','mediaType','creator','source','posterUrl','editorialIntro','description','edited','tags',
    'recognition','countries','evidenceUrl','editionVerified'];
  return (await workReferences()).filter(work =>
    !work.searchOnly && work.title && work.year && work.posterUrl && work.creator && work.editorialIntro &&
    !blocked.has(work.id) && !blocked.has(work.providerId) && work.catalogStatus !== 'quarantined')
    .map(work => Object.fromEntries(fields.filter(field => Object.hasOwn(work,field)).map(field => [field,work[field]])));
}

// Preserve a useful first result for the launch shortcuts and the reference query
// even if the connection drops before the preloaded index arrives.
export async function compose(parts) {
  let catalog = '';
  if (parts === bundles.client) {
    const first = new Set(['신세기 에반게리온|1995','기생충|2019','Her|2013','컨택트|2016']);
    const launch = (await instantReferences()).filter(item => first.has(item.title+'|'+item.year))
      .map(({id,title,mediaType,year,creator,posterUrl,aliases,editorialIntro}) =>
        ({id,title,mediaType,year,creator,posterUrl,aliases,editorialIntro}));
    catalog = 'let instantReferences = ' + JSON.stringify(launch) + ';\n';
  }
  return catalog + `${(await Promise.all(parts.map(file => readFile(join(root, file), 'utf8'))))
    .map(source => source.replace(/\r\n/g, '\n').trimEnd())
    // Bundle without opt-in, full-line implementation notes. Do not rewrite code or literals.
    .map(source => parts === bundles.client ? source.replace(/^[ \t]*\/\/ @internal [^\n]*\n/gm, '') : source)
    // Drop indentation in two code-only client modules (no multiline literals).
    .map((source,i) => parts===bundles.client && ['src/client/02-recommendations.js','src/client/04-events.js'].includes(parts[i]) && !source.includes('\\\n') && source.split('\n').every(line=>(line.match(/`/g)||[]).length%2===0) ? source.replace(/^[ \t]+(?=\S)/gm,'') : source)
    .join('\n')}\n`;
}

export async function workReferences({includeMetaphorEdits = true, includeCompletion = includeMetaphorEdits} = {}) {
  const audit = JSON.parse(await readFile(join(root, 'quality/reports/catalog-review-100.json'), 'utf8'));
  const evidence = JSON.parse(await readFile(join(root, 'src/server/work-evidence.json'), 'utf8'));
  const references = new Map();
  const key = ({title, mediaType, year}) => JSON.stringify([title, mediaType, year]);
  for (const {title, mediaType, year, creator, intro, description, posterUrl, posterReachable, canonicalKey, artworkSource, externalId} of audit.items) {
    // Keep old catalog: links intact. An audited identifier is an additional lookup key,
    // never a replacement for an edition ID already saved in an archive.
    const provider = {'FILM:TMDB':'tmdb:movie','BOOK:Google Books':'googlebooks','BOOK:Open Library':'openlibrary','MANGA:AniList':'anilist'}[mediaType+':'+artworkSource];
    const providerId = provider && externalId ? provider+':'+externalId : null;
    if (posterReachable) references.set(key({title, mediaType, year}), {
      title, mediaType, year, creator, editorialIntro: intro, description, posterUrl, canonicalKey, ...(providerId ? {providerId} : {})
    });
  }
  for (const item of evidence.filter(item=>!item.supplement)) references.set(key(item), {...references.get(key(item)), ...item});
  const auditEdits = JSON.parse(await readFile(join(root, 'src/server/editorial-audit.json'), 'utf8'));
  for (const [identity, editorialIntro] of Object.entries(auditEdits)) {
    const [mediaType, title, year] = identity.split('|');
    const referenceKey = key({title, mediaType, year:Number(year)});
    const previous = references.get(referenceKey);
    if (!previous) throw new Error(`Editorial audit work missing from catalog: ${identity}`);
    references.set(referenceKey, {...previous, editorialIntro, edited:true});
  }
  const edits = JSON.parse(await readFile(join(root, 'src/server/editorial-v7.json'), 'utf8'));
  const personal = JSON.parse(await readFile(join(root, 'src/server/editorial-personal.json'), 'utf8'));
  const continuation = JSON.parse(await readFile(join(root, 'src/server/editorial-continuation.json'), 'utf8'));
  for (const edit of [...continuation, ...edits, ...personal]) {
    const identity=key(edit);
    const existing=references.get(identity);
    const slot=existing?.id&&edit.id&&existing.id!==edit.id?`${identity}:${edit.id}`:identity;
    const previous = references.get(slot);
    const aliases = [...new Set([...(previous?.aliases || []), ...edit.aliases])];
    references.set(slot, {...previous, ...edit, aliases, edited:true});
  }
  const revisions = JSON.parse(await readFile(join(root, 'quality/reports/editorial-style-revisions.json'), 'utf8'));
  for (const {id, title, mediaType, year, creator, before, after, source, newReference, providerMediaType} of revisions) {
    const identity = key({title, mediaType, year});
    const slot = Array.from(references.entries()).find(([, item]) =>
      key(item) === identity && (item.id || null) === id)?.[0];
    const previous = references.get(slot);
    if (newReference) {
      if (slot || !id || !creator) throw new Error(`Invalid new editorial reference: ${id || title}`);
      references.set(`${identity}:${id}`, {id,title,mediaType,year,creator,editorialIntro:after,evidenceUrl:source,edited:true,
        ...(providerMediaType ? {providerMediaType} : {})});
      continue;
    }
    if (!previous || previous.reviewStatus || previous.editorialIntro !== before) {
      throw new Error(`Editorial revision baseline changed: ${id || title}`);
    }
    references.set(slot, {...previous, editorialIntro:after, edited:true});
  }
  if (includeMetaphorEdits) {
    const metaphorEdits = JSON.parse(await readFile(join(root, 'quality/reports/editorial-metaphor-revisions.json'), 'utf8'));
    for (const {id,title,mediaType,year,before,after,priorReview,newReference,creator,aliases,source} of metaphorEdits) {
      const identity = key({title,mediaType,year});
      const slot = Array.from(references.entries()).find(([,item]) =>
        key(item)===identity && (item.id||null)===id)?.[0];
      const previous = references.get(slot);
      if (newReference && !previous) {
        references.set(identity,{title,mediaType,year,creator,aliases,editorialIntro:after,evidenceUrl:source,edited:true});
        continue;
      }
      if (!previous || previous.editorialIntro!==before || previous.reviewStatus!==priorReview) {
        throw new Error(`Editorial metaphor baseline changed: ${id||identity}`);
      }
      references.set(slot, {...previous,editorialIntro:after,edited:true,
        ...(priorReview ? {approvedEditorialIntro:before} : {})});
    }
  }
  for(const {supplement,...item} of evidence.filter(item=>item.supplement)){
    const original=references.get(key(item));
    if(!original)throw new Error('Missing supplement target '+item.title);
    references.set(key(item),{...item,...original,aliases:[...new Set([...(item.aliases||[]),...(original.aliases||[])])]});
  }
  const catalog = [...references.values()];
  if (!includeCompletion) return catalog;

  // Reconcile against the exact edition *after* the historical approval snapshots.
  // Only the changes object is public. Sources, prior text and holds stay off the wire.
  const updates = JSON.parse(await readFile(join(root, 'quality/reports/catalog-completion.json'), 'utf8'));
  const identity = item => JSON.stringify([item.id || null, item.title, item.mediaType, item.year]);
  const byEdition = new Map(catalog.map(work => [identity(work), work]));
  if (byEdition.size !== catalog.length) throw new Error('Duplicate catalog identity');
  const allowed = new Set(['creator','year','posterUrl','editorialIntro','providerId','editionLabel','catalogStatus','providerOnly','directOnly']);
  for (const update of updates) {
    const {changes, before, lineEvidence, sourceUrl, posterEvidence} = update;
    const record = byEdition.get(identity(update));
    if (!record || Object.keys(changes).some(k => !allowed.has(k)) ||
        (changes.creator && !sourceUrl) || (changes.year && (record.year || !sourceUrl)) ||
        (changes.posterUrl && (record.posterUrl || !posterEvidence)) ||
        (changes.editorialIntro && (record.reviewStatus || !lineEvidence || record.editorialIntro !== before)) ||
        (changes.providerOnly && !changes.providerId) ||
        (changes.catalogStatus && changes.catalogStatus !== 'quarantined')) {
      throw new Error('Invalid catalog completion: ' + identity(update));
    }
    byEdition.delete(identity(update));
    Object.assign(record, changes);
    // A verified image does not constitute recommendation approval or justify a bigger preload.
    if (changes.posterUrl) record.searchOnly = true;
  }
  for (const work of catalog) {
    if (work.mediaType === 'BOOK' && work.description)
      work.description = work.description.replace('의 책로,', '의 책으로,');
  }
  return catalog;
}

export async function composeServer(references = null) {
  const data = references || await workReferences();
  const links = JSON.parse(await readFile(join(root, 'src/server/editorial-edition-links.json'), 'utf8'));
  const exclusions = JSON.parse(await readFile(join(root, 'src/server/catalog-exclusions.json'), 'utf8'));
  const referencesByKey=new Map(data.map(item=>[JSON.stringify([item.title,item.mediaType,item.year]),item]));
  const editions=links.map(({target,...edition})=>{
    const reference=referencesByKey.get(JSON.stringify([target.title,target.mediaType,target.year]));
    if(!reference?.editorialIntro)throw new Error(`Editorial edition target missing: ${edition.id}`);
    return [edition.id,{...edition,target,targetMediaType:reference.mediaType,text:reference.editorialIntro}];
  });
  const excludedIds=[...exclusions,...data.filter(work=>work.catalogStatus==='quarantined'||work.directOnly)].map(item=>item.id).filter(Boolean);
  const cases=await catalogCases(data), full=await assembleEvidence(cases), keyCounts=new Map();
  for(const w of cases) keyCounts.set(tuple(w),(keyCounts.get(tuple(w))||0)+1);
  const compact=[...full.values()].filter(r=>keyCounts.get(r.editionKey)===1).map(r=>[r.editionKey,Object.fromEntries(kinds.filter(k=>r.facets[k]).map(k=>{
    const x=r.facets[k],s=r.sources[x.src];return [k,{text:x.text,axis:x.axis,kind:x.kind,url:s.url,label:s.label}];
  }))]);
  const deepOnly=JSON.parse(await readFile(join(root,'quality/deep-evidence-only/h-new-editions.json'),'utf8')).map(r=>{
   const k=tuple(r);if(keyCounts.get(k)!==1||compact.some(x=>x[0]===k))throw Error('New exact DEEP-only evidence collides: '+k);
   return [k,Object.fromEntries(Object.entries(r.facets).map(([f,x])=>{const s=r.sources[x.src];if(!kinds.includes(f)||!s?.url?.startsWith('https://')||!s.label||!s.anchor||!x.text||!x.axis||!['observed','inference'].includes(x.kind))throw Error('Invalid DEEP-only source '+k);return [f,{text:x.text,axis:x.axis,kind:x.kind,url:s.url,label:s.label}];}))];
  });
  const deepPairs=await deepBridgeLedger([...compact,...deepOnly]);
  // DEEP preview only. Restore provider identities that have been checked against
  // the exact work; never manufacture IDs from titles, and never undo a block.
  const idRows=JSON.parse(await readFile(join(root,'quality/deep-verified-provider-ids.json'),'utf8'));
  const verifiedIds=new Map(),taken=new Set(data.map(r=>r.id||r.providerId).filter(Boolean));
  for(const {edition,id,url,label} of idRows){
    const r=cases.find(x=>tuple(x)===edition);
    if(keyCounts.get(edition)!==1||!r?.searchOnly||([r.id,r.providerId].filter(Boolean).some(x=>x!==id))||r.directOnly||r.catalogStatus==='quarantined'||!r.posterUrl||!r.creator||
       !id||!/^https:\/\//.test(url)||!label||(taken.has(id)&&(![r.id,r.providerId].includes(id)||data.some(x=>tuple(x)!==edition&&[x.id,x.providerId].includes(id))))||excludedIds.includes(id)||verifiedIds.has(edition))throw Error('Invalid DEEP-only catalog identity: '+edition+' / '+id);
    const match=id.startsWith('wikidata:')?url.endsWith('/'+id.slice(9)):id.startsWith('openlibrary:')?url.includes(id.slice(12)):id.startsWith('anilist:')?new RegExp('/(?:manga|anime)/'+id.slice(8)+'(?:/|$)').test(url):false;
    if(!match)throw Error('Provider identity does not match link: '+id);
    verifiedIds.set(edition,id);taken.add(id);
  }

  const visualI=await visualPairLedger(cases,excludedIds);
  const legacyVisualJ=expandVisualLegacyKeys(visualLegacyAttestations(),data);
  const legacyFactsJ=expandVisualLegacyKeys(visualLegacyFacts(),data);
  const replacementsK=await visualReplacementLedgerK(data,excludedIds);
  const replacementsL=await visualReplacementLedgerL(data,excludedIds,exclusions.map(x=>x.id).filter(Boolean));
  const mEvidence=await reasonGroundingLedgerM(),vEvidence=await homeFirstLedgerV(data,excludedIds);
  const wEvidence=await catalogWideLedgerW(cases,excludedIds,mEvidence,vEvidence),oldReasons=[...mEvidence,...vEvidence,...wEvidence],x=await catalogMissing352X(cases,excludedIds,oldReasons);
  const y=await catalogMissing352Y(cases,excludedIds,[...oldReasons,...x.edges]);
  const verifiedReasonsM=[...oldReasons,...x.edges,...y.edges];
  const archiveReasonsAB=await archiveMeaningAB(cases,excludedIds);
  const firstPairsAC=await firstCardLedgerAC(cases,excludedIds,verifiedReasonsM,archiveReasonsAB,x.oldHolds);
  const additionalAD=await threeModesLedgerAD(cases,excludedIds,[...verifiedReasonsM,...firstPairsAC]);
  const additionalAE=await deepLedgerAE(cases,excludedIds,[...verifiedReasonsM,...firstPairsAC,...additionalAD]);
  // The full independently adjudicated AL source tree is retained privately.
  // Production rebuilds use only the exact hash-bound admitted runtime values.
  const alRelease=await loadALRuntimeSnapshot();
  const firstCombined=alRelease.FIRST_CHECKED_AC;
  const priorFirst=[...firstPairsAC,...additionalAD,...additionalAE];
  if(JSON.stringify(firstCombined.slice(0,priorFirst.length))!==JSON.stringify(priorFirst))
    throw Error('AL release previous exact first-card registry drift');
  const personalAG=alRelease.PERSONAL_FACET_AG,personalAH=alRelease.PERSONAL_FACET_AH;
  const personalAI=alRelease.PERSONAL_FACET_AI,personalAJ=alRelease.PERSONAL_FACET_AJ;
  const personalAK=alRelease.PERSONAL_FACET_AK,personalAL=alRelease.PERSONAL_FACET_AL;
  const search18AE=await search18LedgerAE(cases);
  const reasonFactCorrectionsM=JSON.parse(await readFile(join(root,'quality/reason-grounding-m/post-panel-fact-corrections.json'),'utf8'));
  const reasonFacetIndexM=new Map(compact),reasonFactKeysM=new Set();for(const r of reasonFactCorrectionsM){const k=r.edition+'|'+r.facet;if(reasonFactKeysM.has(k)||reasonFacetIndexM.get(r.edition)?.[r.facet]?.text!==r.old||!r.replacement?.trim()||!r.url?.startsWith('https://')||!r.anchor||!r.label)throw Error('M fact correction not bound to old exact field '+k);reasonFactKeysM.add(k);}
  return `const REASON_FACT_CORRECTIONS_M=new Map(${JSON.stringify(reasonFactCorrectionsM.map(x=>[x.edition+'|'+x.facet,x]))});\nconst MISSING_COVERAGE_X=new Set(${JSON.stringify(x.missing)});\nconst REASON_HOLDS_X=new Set(${JSON.stringify(x.oldHolds)});\nconst SEARCH_IDENTITY_RECOVERY_Y=${JSON.stringify(y.identity)};\nconst SEARCH_IDENTITIES_AE=${JSON.stringify(search18AE)};\nconst VERIFIED_REASONS_M=${JSON.stringify(verifiedReasonsM)};\nconst ARCHIVE_CHECKED_AB=${JSON.stringify(archiveReasonsAB)};\nconst PERSONAL_FACET_AL=${JSON.stringify(personalAL)};\nconst PERSONAL_FACET_AK=${JSON.stringify(personalAK)};\nconst PERSONAL_FACET_AJ=${JSON.stringify(personalAJ)};\nconst PERSONAL_FACET_AI=${JSON.stringify(personalAI)};\nconst PERSONAL_FACET_AH=${JSON.stringify(personalAH)};\nconst PERSONAL_FACET_AG=${JSON.stringify(personalAG)};\nconst FIRST_CHECKED_AC=${JSON.stringify(firstCombined)};\nconst VISUAL_LEGACY_J=new Map(${JSON.stringify(legacyVisualJ)});\nconst VISUAL_REPLACEMENTS_K=new Map(${JSON.stringify(replacementsK.edges)});\nconst VISUAL_HOLDS_K=new Map(${JSON.stringify(replacementsK.holds)});\nconst VISUAL_RETAINED_K=new Map(${JSON.stringify(replacementsK.legacy)});\nconst VISUAL_REPLACEMENTS_L=new Map(${JSON.stringify(replacementsL.edges)});\nconst VISUAL_HOLDS_L=new Map(${JSON.stringify(replacementsL.holds)});\nconst VISUAL_RETAINED_L=new Map(${JSON.stringify(replacementsL.legacy)});\nconst VISUAL_FACTS_J=new Map(${JSON.stringify(legacyFactsJ)});\nconst VISUAL_PAIRS_I=${JSON.stringify(visualI.pairs)};\nconst VISUAL_IDENTITIES_I=new Map(${JSON.stringify(visualI.sources)});\nconst DEEP_ONLY_H=new Map(${JSON.stringify(deepOnly)});\nconst VERIFIED_PUBLIC_DEEP_IDS_V130=new Map(${JSON.stringify([...verifiedIds])});\nconst DEEP_PAIRS_V130 = ${JSON.stringify(deepPairs.entries)};\nconst INDEPENDENT_V130 = new Map(${JSON.stringify(compact)});\nconst WORK_REFERENCES = ${JSON.stringify(data)};\nconst EDITORIAL_EDITIONS = new Map(${JSON.stringify(editions)});\nconst CATALOG_NON_WORK_IDS = new Set(${JSON.stringify(excludedIds)});\n${await compose(bundles.server)}`;
}

async function build() {
  await mkdir(join(root, 'dist/client'), {recursive: true});
  await mkdir(join(root, 'dist/server'), {recursive: true});
  await writeFile(join(root, 'dist/client/app.js'), await compose(bundles.client));
  await writeFile(join(root, 'dist/client/ai-ab.js'), await compose(bundles.review));
  await writeFile(join(root, 'dist/client/guest-trial.js'), await compose(bundles.trial));
  await writeFile(join(root, 'dist/client/reason-cards.js'), await compose(bundles.reasonCards));
  await writeFile(join(root, 'dist/client/personal-facet-af.js'), await readFile(join(root, 'src/client/personal-facet-af.js'), 'utf8'));
  const references = await workReferences();
  await writeFile(join(root, 'dist/server/index.js'), await composeServer(references));
  await writeFile(join(root, 'dist/client/work-reference.json'), JSON.stringify(references));
  await writeFile(join(root, 'dist/client/search-editions-AE.json'), JSON.stringify(await search18LedgerAE(await catalogCases(references))));
  await writeFile(join(root, 'dist/client/search-catalog.json'), JSON.stringify(await instantReferences()));

  // Sites serves root assets while local previews use dist/client. Keep both views in sync.
  for (const entry of await readdir(join(root, 'dist/client'), {withFileTypes: true})) {
    if (entry.isFile()) {
      await copyFile(join(root, 'dist/client', entry.name), join(root, 'dist', entry.name));
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await build();
  await verifyALAssets();
}
