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
  review: [
    'src/client/05-ai-ab.js',
    'src/client/06-duplicates.js'
  ],
  server: [
    'src/server/01-providers.js',
    'src/server/02-storage.js',
    'src/server/03-taste-engine.js',
    'src/server/04-archive.js',
    'src/work-reference.js',
    'src/server/connection-themes.js',
    'src/server/05-recommendations.js',
    'src/server/06-router.js'
  ]
};

export async function compose(parts) {
  return `${(await Promise.all(parts.map(file => readFile(join(root, file), 'utf8'))))
    .map(source => source.replace(/\r\n/g, '\n').trimEnd())
    .join('\n')}\n`;
}

export async function workReferences({includeMetaphorEdits = true} = {}) {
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
  return [...references.values()];
}

export async function composeServer(references = null) {
  const data = references || await workReferences();
  const links = JSON.parse(await readFile(join(root, 'src/server/editorial-edition-links.json'), 'utf8'));
  const exclusions = JSON.parse(await readFile(join(root, 'src/server/catalog-exclusions.json'), 'utf8'));
  const referencesByKey=new Map(data.map(item=>[JSON.stringify([item.title,item.mediaType,item.year]),item]));
  const editions=links.map(({target,...edition})=>{
    const reference=referencesByKey.get(JSON.stringify([target.title,target.mediaType,target.year]));
    if(!reference?.editorialIntro)throw new Error(`Editorial edition target missing: ${edition.id}`);
    return [edition.id,{...edition,targetMediaType:reference.mediaType,text:reference.editorialIntro}];
  });
  const excludedIds=exclusions.map(item=>item.id);
  return `const WORK_REFERENCES = ${JSON.stringify(data)};\nconst EDITORIAL_EDITIONS = new Map(${JSON.stringify(editions)});\nconst CATALOG_NON_WORK_IDS = new Set(${JSON.stringify(excludedIds)});\n${await compose(bundles.server)}`;
}

async function build() {
  await mkdir(join(root, 'dist/client'), {recursive: true});
  await mkdir(join(root, 'dist/server'), {recursive: true});
  await writeFile(join(root, 'dist/client/app.js'), await compose(bundles.client));
  await writeFile(join(root, 'dist/client/ai-ab.js'), await compose(bundles.review));
  const references = await workReferences();
  await writeFile(join(root, 'dist/server/index.js'), await composeServer(references));
  await writeFile(join(root, 'dist/client/work-reference.json'), JSON.stringify(references));

  // Sites serves root assets while local previews use dist/client. Keep both views in sync.
  for (const entry of await readdir(join(root, 'dist/client'), {withFileTypes: true})) {
    if (entry.isFile()) {
      await copyFile(join(root, 'dist/client', entry.name), join(root, 'dist', entry.name));
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await build();
}
