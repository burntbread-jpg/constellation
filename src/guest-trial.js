const TRIAL_MAX_WORKS=20;
const TRIAL_STORAGE_KEY='taste-constellation.guest-trial.v1';
function trialWorkSnapshot(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const str=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
  const id=str(raw.id,240),title=str(raw.title,300),creator=str(raw.creator,300),mediaType=str(raw.mediaType||raw.type||raw.media_type,20).toUpperCase(),year=Number(raw.year||raw.release_year);
  if(!id||/^(?:undefined|null|catalog:(?:undefined|null|unknown))$/i.test(id)||!title||!creator||missingCreator(creator)||!['FILM','TV','ANIME','BOOK','MANGA','GAME'].includes(mediaType)||!Number.isInteger(year)||year<1000||year>2100||raw.catalogStatus==='quarantined')return null;
  const posterUrl=str(raw.posterUrl||raw.poster_url,1200);
  return {id,title,creator,mediaType,year,originalTitle:str(raw.originalTitle||raw.original_title,300),description:str(raw.description||raw.quote,1800),tags:Array.isArray(raw.tags)?raw.tags.filter(x=>typeof x==='string').slice(0,12).map(x=>str(x,80)):[],posterUrl:/^https?:\/\//i.test(posterUrl)?posterUrl:'',source:str(raw.source,100),externalId:str(raw.externalId||raw.external_id,240)};
}
function trialSameEdition(a,b,key=referenceKey){
  if(!a||!b)return false;
  if(a.id&&a.id===b.id)return true;
  if(a.mediaType!==b.mediaType||Number(a.year)!==Number(b.year))return false;
  const aa=[key(a.title),key(a.originalTitle)].filter(Boolean),bb=[key(b.title),key(b.originalTitle)].filter(Boolean);
  return aa.some(x=>bb.includes(x))&&(!['BOOK','MANGA'].includes(a.mediaType)||referenceKey(a.creator)===referenceKey(b.creator));
}
function trialWorkList(raw,key=referenceKey){
  if(!Array.isArray(raw))return [];
  const result=[];
  for(const item of raw.slice(0,TRIAL_MAX_WORKS)){
    const work=trialWorkSnapshot(item);
    if(work&&!result.some(saved=>trialSameEdition(saved,work,key)))result.push(work);
  }
  return result;
}
