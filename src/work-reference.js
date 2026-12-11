function referenceKey(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function withWorkReference(work, references) {
  const media = work.mediaType || work.type;
  const titles = [work.title, work.originalTitle].map(referenceKey).filter(Boolean);
  const year = Number(work.year);
  const creator = referenceKey(work.creator);
  const matched = references.filter(item =>
    (item.mediaType === media || (media === 'OTHER' && item.mediaType === 'GAME')) &&
    (year === item.year || ((!year || media==='BOOK' || media==='MANGA') && creator && creator === referenceKey(item.creator))) &&
    [item.title, ...(item.aliases || [])].some(title => titles.includes(referenceKey(title))));
  if (matched.length !== 1) return work;
  const item = matched[0];
  if(item.edited)work={...work,editorialIntro:item.editorialIntro,quote:null};
  if(!item.posterUrl)return work;
  return {
    ...work,
    mediaType: item.mediaType,
    type: item.mediaType,
    year: work.year || item.year,
    creator: !creator || /^(작자미상|미상|정보없음|제작진정보없음|영화|애니메이션|도서)$/.test(creator) ? item.creator || work.creator : work.creator,
    posterUrl: item.posterUrl || work.posterUrl,
    reviewedPosterUrl: item.posterUrl,
    canonicalKey: work.canonicalKey || item.canonicalKey,
    description: work.description || item.description,
    editorialIntro: work.editorialIntro || item.editorialIntro,
    tags: work.tags?.length ? work.tags : item.tags,
    recognition: item.recognition,
    referenceCountries: item.countries,
    evidenceUrl: item.evidenceUrl,
    referenceId: item.id,
    referenceSource: item.source
  };
}

function hasWorkRecognition(work) {
  return Boolean(work.recognition?.length || work.wikidata?.awards?.some(award =>
    award.canonical || award.tier === 'top' || work.wikidata.catalogVersion === 2));
}
