const LEXICON=[
 ['고독','MOOD',['고독','외로','lonely','loneliness','isolation','alienation','소외','홀로']],
 ['자아정체성','IDEA',['정체성','자아','identity','self','나는 누구','personhood']],
 ['기억','IDEA',['기억','memory','memories','망각','과거','회상']],
 ['상실','MOOD',['상실','loss','grief','이별','떠나','죽음','death','mourning']],
 ['성장','STORY',['성장','coming of age','youth','청춘','소년','소녀','어른']],
 ['가족','STORY',['가족','family','부모','아버지','어머니','parent','child','형제','자매']],
 ['사랑과 친밀감','MOOD',['사랑','love','romance','연인','친밀','relationship','marriage']],
 ['인간과 비인간','IDEA',['인공지능','android','robot','cyborg','ai ','인간성','non-human','비인간','artificial']],
 ['계급과 불평등','IDEA',['계급','class','poverty','가난','부자','inequality','불평등','노동','capital']],
 ['권력과 통제','IDEA',['권력','power','control','통제','독재','정부','조직','감시','surveillance']],
 ['존재와 죽음','IDEA',['존재','existence','죽음','death','삶의 의미','mortality','영혼']],
 ['연결의 실패','MOOD',['소통','연결','communication','disconnect','오해','관계','고립']],
 ['종말과 재난','STORY',['종말','apocalypse','disaster','재난','멸망','전쟁','war','end of the world']],
 ['미지와 우주','IDEA',['우주','space','alien','외계','미지','cosmic','planet','행성']],
 ['기술과 미래','IDEA',['기술','technology','future','미래','cyber','virtual','network','science fiction','sf']],
 ['꿈과 현실','VISUAL',['꿈','dream','reality','현실','환상','fantasy','surreal','초현실']],
 ['신체와 변형','VISUAL',['신체','body','body horror','변형','mutation','육체','괴물','monster']],
 ['도시적 고독','VISUAL',['도시','city','urban','metropolis','거리','아파트']],
 ['공간과 경계','VISUAL',['공간','space','집','house','room','방','경계','boundary','침입']],
 ['운명과 선택','STORY',['운명','fate','destiny','선택','choice','결정','시간','time']],
 ['정의와 죄책감','IDEA',['정의','justice','죄','guilt','복수','revenge','범죄','crime']],
 ['자연과 인간','IDEA',['자연','nature','환경','environment','생태','ecology','동물']],
 ['멜랑콜리','MOOD',['멜랑콜리','melancholy','슬픔','sad','우울','depression','쓸쓸']],
 ['불안과 공포','MOOD',['불안','anxiety','fear','공포','horror','두려','긴장']],
 ['유머와 아이러니','MOOD',['유머','humor','comedy','코미디','아이러니','satire','풍자']]
];
const FALLBACK={ANIME:['자아정체성','성장','연결의 실패','꿈과 현실','가족','불안과 공포'],FILM:['기억','사랑과 친밀감','공간과 경계','운명과 선택','상실','멜랑콜리'],TV:['가족','권력과 통제','성장','정의와 죄책감','사랑과 친밀감','연결의 실패'],BOOK:['존재와 죽음','기억','고독','성장','사랑과 친밀감','운명과 선택'],OTHER:['자아정체성','기억','연결의 실패','성장','고독','꿈과 현실']};
function stableHash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function tasteVector(tags){const scores=new Map((tags||[]).map(x=>[x.tag,Number(x.score)||0]));return`[${LEXICON.map(([tag])=>(scores.get(tag)||0).toFixed(4)).join(',')}]`}
function vectorValues(tags,category){const scores=new Map((tags||[]).map(x=>[x.tag,Number(x.score)||0]));return LEXICON.map(([tag,group])=>category&&group!==category?0:scores.get(tag)||0)}
function weightedVectorValues(tags,mode){const category=MODE_CATEGORY[mode],scores=new Map((tags||[]).map(x=>[x.tag,Number(x.score)||0]));return LEXICON.map(([tag,group])=>(scores.get(tag)||0)*(category?(group===category?1.8:.35):1))}
const vectorLiteral=values=>`[${values.map(value=>(Number(value)||0).toFixed(4)).join(',')}]`;
function cosineSimilarity(a,b){let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i]}return aa&&bb?dot/Math.sqrt(aa*bb):0}
// Short Korean terms can be syllables inside unrelated words. Match a room
// or house with particles, not 방법, 이방인, 뒤집는 or 편집. Test each term
// independently so a second, valid occurrence in a note still counts.
const koreanContext=new Map([
  ['집',/(?:^|[^가-힣]|시골|고향|우리|빈|외갓|옆|초가|이웃|새)집(?=$|[^가-힣]|[이은을도만과의에]|으로|까지|처럼|밖|안)/u],
  ['방',/(?:^|[^가-힣]|다락|단칸|건넌|지하|쪽|빈|안)방(?=$|[^가-힣]|[이은을도만과의에]|으로|까지|처럼|밖|안)/u],
  ['정의',/(?:^|[^가-힣]|사회)정의/u]
]);
function tasteText(work,comment=''){
  return [work.title,work.original_title,work.creator,work.description,...(work.tags||[]),comment]
    .filter(Boolean).join(' ').toLowerCase();
}
function tasteWord(text,term){
  if(!text.includes(term))return false;
  if(term==='기술')return text.replace(/(?:사랑|연애|설득|협상|대화|말하기|글쓰기)의\s*기술/gu,' ').includes(term);
  return koreanContext.get(term)?.test(text)??true;
}
function currentEvidence(work,analysis,tag){
  // Historical metadata may have mistaken 감정의 for 정의. Do not fetch
  // private notes, rewrite saved ratings, or suppress note-only evidence.
  const term=tag?.evidence;
  if(analysis?.wordContext===1||(!koreanContext.has(term)&&term!=='기술'))return true;
  const text=tasteText(work);
  return !text.includes(term)||tasteWord(text,term);
}
function analyzeTaste(work,myComment,rating){
  const source=tasteText(work,myComment),found=[];
  for(const [tag,category,words] of LEXICON){
    const hits=words.filter(word=>tasteWord(source,word.toLowerCase()));
    if(hits.length)found.push({tag,category,score:Math.min(.96,.62+hits.length*.08+
      (myComment.toLowerCase().includes(tag.toLowerCase())?.06:0)),evidence:hits[0]});
  }
  const preferred=FALLBACK[work.media_type]||FALLBACK.OTHER;let cursor=stableHash(`${work.id}:${myComment}`)%preferred.length;while(found.length<6){const tag=preferred[cursor%preferred.length],entry=LEXICON.find(x=>x[0]===tag);if(entry&&!found.some(x=>x.tag===tag))found.push({tag,category:entry[1],score:.58+((stableHash(work.id+tag)%23)/100),evidence:(work.tags||[])[0]||work.media_type});cursor++}found.sort((a,b)=>b.score-a.score);const tags=found.slice(0,8).map((x,i)=>({...x,score:Number(Math.max(.5,x.score-i*.015).toFixed(2))}));const [a,b]=tags;const reflection=myComment?`“${myComment.slice(0,72)}${myComment.length>72?'…':''}”라는 감상에서 ${a.tag}과 ${b.tag}의 결을 읽었습니다.`:`${work.title}에서 ${a.tag}과 ${b.tag}의 결이 가장 선명하게 드러납니다.`;return{engine:'metadata-lexicon-v1',wordContext:1,generatedAt:new Date().toISOString(),rating,tags,aiComment:reflection,summary:`${a.tag}을 중심으로 ${b.tag}과 맞닿는 작품`,cost:'free'}}
const LOCAL_AI_BLOCKED_HOSTS=new Set(['api.openai.com','api.anthropic.com','generativelanguage.googleapis.com','api.mistral.ai','api.cohere.com']);
const EDITORIAL_PROMPT_VERSION='personal-editorial-v8-copyedit';
const EDITORIAL_WEAK_ENDING = /마주(?:하|한|할|해|했|치|친|칠|쳐|쳤)|충돌하|담긴|그려지는|보여주는|(?:다|요)\s+작품\.|[가-힣]{2,}의\s+작품\.|성장의 밑거름|거대한 파도|의 의미를 새로 묻/u;
const EDITORIAL_GENERIC_ANCHOR = /^(?:작품|기억|상실|가족|사랑|정체성|세계|성장|고독|여정|운명|소년|소녀|남자|여자|사람|일상|하루)$/u;
const EDITORIAL_V8_GUIDE = [
  '기존 소개문 draft를 교정한다. 작품만의 사물과 행동, 원문의 좋은 리듬과 시점은 살리고 고칠 이유가 있는 부분만 손본다. approvedExamples는 편집자가 실제 3점을 준 기준 문장이다. 수정안은 JSON candidates 배열로 반환한다.',
  'description 속 사물·장소·행동을 짧게 그대로 복사해 anchorEvidence에 넣고 intro에도 그 단어를 쓴다.',
  '먼저 근거 속 인물·행동·목적을 확인한다. 출발 목적과 나중에 생긴 바람, 인물별 나이·관계·역할을 섞지 않는다. 근거에서 확인할 수 없는 수식어나 동기는 빼라.',
  '장면을 압축해서 다시 말하면 줄거리다. 장면 속 물건이 뜻밖의 일을 하게 쓰거나, 같은 행동이 두 인물에게 다르게 보이는 지점을 잡거나, 구체적인 대가 하나를 보여준다.',
  '원문이 추상적이면 공개 설명에서 장면 하나만 빌린다. 좋은 문장은 억지로 뒤집지 않는다.',
  '인물의 가장 뛰어난 능력과 스스로 맡고자 하는 역할처럼 실제로 함께 성립하는 두 사실이 긴장할 때만 역설을 쓴다. 인물의 행동이나 선언을 살려 독자가 그 간격을 느끼게 한다.',
  '예시는 문체만 참고한다. 제목 되풀이, 여정, 분투, 삶의 궤도, 세계가 확장된다는 말, 온기나 소중함으로 문장을 마무리하지 않는다. 인물이 깨닫게 되는 교훈·결말·반전도 말하지 않는다.',
  'intro는 공백 포함 25~55자이며 정확히 작품. 으로 끝나는 한 문장이다. 자연스러운 관형절로 작품을 수식한다.'
].join(' ');
const EDITORIAL_SYNOPSIS_PATTERN=/여정을 그린|과정을 (?:그린|보여주는)|이야기를 그린|마주한다|찾아간다|나아간다|헤매(?:는|며)|되돌아보며|탐구한다|느낀다|깨닫는다|시작한다|고군분투|의미를 찾|정체성을 (?:찾|잃)|운명이 .*흔들|서로의 .*알아가|경계를 (?:묻|넘나든)|그린다\.?$/u;
const EDITORIAL_GENERIC_PATTERN=/생각하게 하는|질문을 던지는|여운을 남기는|선명하게 드러|의미를 되새|본질을 탐구|복잡한 감정|다양한 모습|성장해 가는|감동을 주는|메시지를 전하는|여정|분투|삶의\s*궤도|세계(?:가|를|로|의).{0,12}확장|온기(?:를|로).{0,10}채|소중함|삶을 재구성|성장을 거듭|발견하며 시작|깨닫|깨달/u;
const EDITORIAL_SPOILER_PATTERN=/마지막 (?:메시지|유언)|죽음을 (?:되풀이|반복)|한편이 되|정체가 드러|범인은|결말에서|최후에|마침내 .*죽/u;
const LOCAL_AI_CACHE=new Map;
const LOCAL_AI_USAGE_BUCKETS=new Map;
const boundedAiLimit=(value,fallback,max)=>Math.max(1,Math.min(max,Number.parseInt(value,10)||fallback));
function localAiUsagePolicy(env={}){return{daily:boundedAiLimit(env.LOCAL_AI_DAILY_LIMIT,20,200),hourly:boundedAiLimit(env.LOCAL_AI_HOURLY_PER_USER_LIMIT,5,40)}}
function localAiActor(request){return request?.headers?.get('oai-authenticated-user-id')||request?.headers?.get('oai-authenticated-user-email')||request?.headers?.get('cf-connecting-ip')||'anonymous'}
function consumeLocalAiMemoryBucket(key,limit,windowSeconds){const now=Date.now(),windowMs=windowSeconds*1000;let bucket=LOCAL_AI_USAGE_BUCKETS.get(key);if(!bucket||now-bucket.startedAt>=windowMs)bucket={startedAt:now,count:0};bucket.count++;LOCAL_AI_USAGE_BUCKETS.set(key,bucket);if(LOCAL_AI_USAGE_BUCKETS.size>1000)for(const[item,value]of LOCAL_AI_USAGE_BUCKETS)if(now-value.startedAt>=86400000)LOCAL_AI_USAGE_BUCKETS.delete(item);return{allowed:bucket.count<=limit,remaining:Math.max(0,limit-bucket.count),resetAt:new Date(bucket.startedAt+windowMs).toISOString(),policy:'local-fallback'}}
async function consumeLocalAiBucket(env,scope,identity,limit,windowSeconds){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`taste-ai-v1:${scope}:${identity}`));
  const key=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
  if(!dbReady(env))return consumeLocalAiMemoryBucket(key,limit,windowSeconds);
  try{
    const rows=await supabase(env,'rpc/consume_api_rate_limit',{method:'POST',body:{p_bucket_key:key,p_limit:limit,p_window_seconds:windowSeconds}});
    const row=Array.isArray(rows)?rows[0]:rows;
    if(!row||typeof row.allowed!=='boolean')throw new Error('Invalid AI usage-limit response');
    return{allowed:row.allowed,remaining:Math.max(0,Number(row.remaining)||0),resetAt:row.reset_at||null,policy:'distributed'};
  }catch(error){
    console.error('Distributed AI usage limit unavailable; generation paused',{message:error instanceof Error?error.message:String(error)});
    return{allowed:false,remaining:0,resetAt:null,policy:'unavailable'};
  }
}
async function consumeLocalAiUsage(env,actor='shared'){const limits=localAiUsagePolicy(env),hourly=await consumeLocalAiBucket(env,'actor-hour',actor,limits.hourly,3600);if(!hourly.allowed)return{allowed:false,reason:'hourly_user_limit',limits,hourly};const daily=await consumeLocalAiBucket(env,'service-day','all',limits.daily,86400);return{allowed:daily.allowed,reason:daily.allowed?'allowed':'daily_service_limit',limits,hourly,daily}}
function localAiConfig(env={}){const enabled=String(env.LOCAL_AI_ENABLED||'').toLowerCase()==='true',zeroCostAcknowledged=String(env.LOCAL_AI_ZERO_COST_ACK||'').toLowerCase()==='true',model=String(env.LOCAL_AI_MODEL||'').trim().slice(0,120),rawEndpoint=String(env.LOCAL_AI_CHAT_ENDPOINT||'').trim();let endpoint=null,reason='disabled';try{const url=new URL(rawEndpoint),local=['localhost','127.0.0.1','::1'].includes(url.hostname);if(!enabled)reason='disabled';else if(!zeroCostAcknowledged)reason='zero_cost_not_confirmed';else if(!model)reason='model_missing';else if(LOCAL_AI_BLOCKED_HOSTS.has(url.hostname.toLowerCase()))reason='metered_provider_blocked';else if(url.protocol!=='https:'&&!(local&&url.protocol==='http:'))reason='secure_endpoint_required';else if(!/\/chat\/completions\/?$/.test(url.pathname))reason='chat_endpoint_required';else{endpoint=url.toString();reason='ready'}}catch{if(enabled)reason='endpoint_invalid'}return{enabled:reason==='ready',configured:enabled,zeroCostAcknowledged,model:model||null,endpoint,reason,noPersonalData:true,fallbackEngine:'metadata-lexicon-v1',qualityGate:EDITORIAL_PROMPT_VERSION}}
function localAiPublicWork(work){return{title:String(work.title||'').slice(0,180),originalTitle:String(work.original_title||'').slice(0,180),creator:String(work.creator||'').slice(0,180),mediaType:String(work.media_type||'OTHER').slice(0,20),year:work.release_year||null,description:String(work.description||'').slice(0,1200),tags:(work.tags||[]).map(String).slice(0,12)}}
function parseLocalAiJson(value){const text=String(value||'').trim().replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();try{return JSON.parse(text)}catch{const start=text.indexOf('{'),end=text.lastIndexOf('}');if(start<0||end<=start)return null;try{return JSON.parse(text.slice(start,end+1))}catch{return null}}}
function reviewableLocalAiIntro(value){const text=String(value||'').replace(/[\r\n]+/g,' ').replace(/\s+/g,' ').trim().replace(/^[“"]|[”"]$/g,'');return text.length>=10&&text.length<=240?text:null}
function editorialTextSimilarity(left,right){const grams=value=>{const normalized=String(value||'').replace(/작품\.?$/u,'').replace(/[^가-힣a-z0-9]/giu,'').toLowerCase(),set=new Set;for(let index=0;index<normalized.length-2;index++)set.add(normalized.slice(index,index+3));return set},a=grams(left),b=grams(right);if(!a.size||!b.size)return 0;let common=0;for(const gram of a)if(b.has(gram))common++;return common/Math.min(a.size,b.size)}
function validateLocalAiIntro(value,work,controlText=''){
  const text=reviewableLocalAiIntro(value);
  if(!text || text.length<25 || text.length>55 || !text.endsWith(' 작품.') ||
     /[.!?。！？]/u.test(text.slice(0,-1)) || (text.match(/,/g)||[]).length>1)return null;
  const banned=/존재론|인식론|변증법|기표|해체주의|실존주의|내러티브|메타포|정체는|죽는다는|모든 것을 잃|시신을 수습|근친상간|결국/;
  if(banned.test(text)||EDITORIAL_GENERIC_PATTERN.test(text)||EDITORIAL_SYNOPSIS_PATTERN.test(text)||
     EDITORIAL_SPOILER_PATTERN.test(text)||EDITORIAL_WEAK_ENDING.test(text)||
     text.includes(`${work.title}에서`)||(controlText && searchKey(text)===searchKey(controlText)))return null;
  if(/일수록|일\s+수록/u.test(text))return null;
  if(text.includes('대신') && !work.description?.includes('대신'))return null;
  if(editorialTextSimilarity(text,work.description)>=.78)return null;
  return text;
}
function localAiIntroOptions(parsed){const values=[...(Array.isArray(parsed?.candidates)?parsed.candidates:[]),...(parsed?.intro?[{intro:parsed.intro,anchorEvidence:parsed.anchorEvidence}]:[])].map(item=>typeof item==='string'?{intro:item,anchorEvidence:''}:{intro:item?.intro,anchorEvidence:item?.anchorEvidence}).map(item=>({...item,text:reviewableLocalAiIntro(item.intro)})).filter(item=>item.text),seen=new Set;return values.filter(item=>{if(seen.has(item.text))return false;seen.add(item.text);return true})}
function groundedLocalAiEvidence(value,work,text) {
  const evidence = String(value || '').replace(/\s+/g,' ').trim();
  const key = searchKey(evidence);
  if (evidence.length < 2 || evidence.length > 24 || key.length < 2 ||
      EDITORIAL_GENERIC_ANCHOR.test(key) || !searchKey(work.description).includes(key)) return false;
  const intro = searchKey(text);
  return intro.includes(key) || evidence.split(/\s+/u).some(word => {
    const token = searchKey(word);
    return token.length >= 3 && !EDITORIAL_GENERIC_ANCHOR.test(token) && intro.includes(token);
  });
}
function selectLocalAiIntro(parsed,work,controlText=''){
  const options=localAiIntroOptions(parsed);
  const ranked=[];
  for(const {text,anchorEvidence} of options){
    if(!groundedLocalAiEvidence(anchorEvidence,work,text))continue;
    const intro=validateLocalAiIntro(text,work,controlText);
    if(!intro)continue;
    const abstract=(intro.match(/정체성|존재|의미|운명|감정|본질|세계|여정|갈망|과정/gu)||[]).length;
    const formula=(intro.match(/조차|대신|수록/gu)||[]).length;
    const sequence=(intro.match(/(?:하며|하면서|하고 나서|한 뒤|한 후|하게 되|기 시작)/gu)||[]).length;
    const score=20-abstract*4-formula*3-sequence*3-Math.abs(intro.length-36)/5-
      editorialTextSimilarity(intro,work.description)*10;
    ranked.push({intro,score});
  }
  const intro=ranked.sort((a,b)=>b.score-a.score)[0]?.intro||null;
  return {intro,reviewIntro:intro,allRejected:options.length>0&&!intro};
}
function validateLocalAiTags(value){const allowed=new Map(LEXICON.map(([tag,category])=>[tag,category])),items=Array.isArray(value)?value:[],seen=new Set,result=[];for(const item of items){const tag=String(typeof item==='string'?item:item?.tag||'').trim(),category=allowed.get(tag);if(!category||seen.has(tag))continue;seen.add(tag);result.push({tag,category,score:Number(Math.max(.5,Math.min(.92,Number(item?.score)||.72)).toFixed(2)),evidence:'공개 작품 메타데이터'});if(result.length===8)break}return result.length>=3?result:[]}
async function localAiCandidate(work,env,actor='shared',controlText='',reviewTimeoutMs=null){
  const config=localAiConfig(env);
  if(!config.enabled)return{intro:null,tags:[],model:config.model,outcome:`config_${config.reason}`};
  const publicWork=localAiPublicWork(work),cacheKey=`${EDITORIAL_PROMPT_VERSION}:${reviewTimeoutMs?'review':'site'}:${config.model}:${stableHash(JSON.stringify(publicWork))}:${stableHash(controlText)}`;
  if(LOCAL_AI_CACHE.has(cacheKey))return LOCAL_AI_CACHE.get(cacheKey);
  const task=(async()=>{
    try{
      const usage=await consumeLocalAiUsage(env,actor);
      if(!usage.allowed)return{intro:null,tags:[],model:config.model,outcome:'usage_limited',usage};
      const output={candidates:[{intro:'한 문장',anchorEvidence:'description에서 복사한 단어'}]};
      const payload={work:publicWork,draft:controlText||work.editorial_intro||editorialLine(work,analyzeTaste(work,'',5)),approvedExamples:approvedEditorialExamples(work),output};
      if(!reviewTimeoutMs){
        payload.allowedTags=LEXICON.map(([tag])=>tag);
        output.tags=[{tag:'string',score:.5}];
      }
      const requestBody={
        model:config.model,temperature:.55,max_tokens:720,
        ...(config.model==='@cf/google/gemma-4-26b-a4b-it'?{
          response_format:{type:'json_object'},chat_template_kwargs:{enable_thinking:false}
        }:{}),
        messages:[
          {role:'system',content:EDITORIAL_V8_GUIDE+(reviewTimeoutMs?'':' 허용 목록에서 tags를 3~8개 고른다.')},
          {role:'user',content:`/no_think\n${JSON.stringify(payload)}`}
        ]
      };
      const signal=reviewTimeoutMs?AbortSignal.timeout(reviewTimeoutMs):AbortSignal.timeout(8000);
      let response=await fetch(config.endpoint,{method:'POST',headers:{'content-type':'application/json',...(env.LOCAL_AI_BEARER_TOKEN?{authorization:`Bearer ${env.LOCAL_AI_BEARER_TOKEN}`}:{})},body:JSON.stringify(requestBody),signal});
      if(!response.ok)return{intro:null,tags:[],model:config.model,outcome:`provider_${response.status}`};
      let data=await response.json(),parsed=parseLocalAiJson(data?.choices?.[0]?.message?.content);
      let selection=parsed?selectLocalAiIntro(parsed,work,controlText):null;
      if(selection?.allRejected || (reviewTimeoutMs && !selection?.intro)){
        const retryBody={...requestBody,temperature:.35,messages:[
          ...requestBody.messages,
          {role:'user',content:'원문의 시점과 사실을 보존하고 모호한 말이나 어색한 서술어만 구체화하라. 근거가 있는 명사를 intro와 anchorEvidence에 넣어라.'}
        ]};
        response=await fetch(config.endpoint,{method:'POST',headers:{'content-type':'application/json',...(env.LOCAL_AI_BEARER_TOKEN?{authorization:`Bearer ${env.LOCAL_AI_BEARER_TOKEN}`}:{})},body:JSON.stringify(retryBody),signal:reviewTimeoutMs?signal:AbortSignal.timeout(8000)});
        if(!response.ok)return{intro:null,reviewIntro:null,tags:[],model:config.model,outcome:`provider_${response.status}`};
        data=await response.json();parsed=parseLocalAiJson(data?.choices?.[0]?.message?.content);
        if(!parsed)return{intro:null,reviewIntro:null,tags:[],model:config.model,outcome:'invalid_json'};
        selection=selectLocalAiIntro(parsed,work,controlText);
      }
      if(!parsed)return{intro:null,reviewIntro:null,tags:[],model:config.model,outcome:'invalid_json'};
      const{intro,reviewIntro}=selection,tags=validateLocalAiTags(parsed.tags);
      if(selection.allRejected)return{intro:null,reviewIntro:null,tags,model:config.model,outcome:'quality_gate_rejected'};
      if(!intro&&tags.length<3)return{intro:null,reviewIntro,tags:[],model:config.model,outcome:'quality_gate_rejected'};
      return{intro,reviewIntro,tags,model:config.model,outcome:intro?'accepted':'tags_only'};
    }catch(error){
      const name=String(error?.name||'').toLowerCase(),outcome=name.includes('timeout')?'timeout':'provider_error';
      console.warn('Optional local AI assistant unavailable; deterministic fallback retained',{outcome});
      return{intro:null,tags:[],model:config.model,outcome};
    }
  })();
  LOCAL_AI_CACHE.set(cacheKey,task);
  task.then(result=>{if(!result?.intro&&LOCAL_AI_CACHE.get(cacheKey)===task)LOCAL_AI_CACHE.delete(cacheKey)}).catch(()=>LOCAL_AI_CACHE.delete(cacheKey));
  if(LOCAL_AI_CACHE.size>200)LOCAL_AI_CACHE.delete(LOCAL_AI_CACHE.keys().next().value);
  return task;
}
async function analyzeTasteAssisted(work,myComment,rating,env){const fallback=analyzeTaste(work,myComment,rating),candidate=await localAiCandidate(work,env);if(!candidate?.tags?.length)return fallback;const byTag=new Map(fallback.tags.map(item=>[item.tag,item])),merged=[];for(const item of candidate.tags)merged.push({...item,score:Math.max(item.score,byTag.get(item.tag)?.score||0)});for(const item of fallback.tags)if(!merged.some(candidateTag=>candidateTag.tag===item.tag))merged.push(item);const tags=merged.slice(0,8),[a,b]=tags;return{...fallback,engine:'local-ai-assisted-v1',tags,summary:`${a.tag}을 중심으로 ${b.tag}과 맞닿는 작품`,assistant:{accepted:true,model:candidate.model,personalDataSent:false},cost:'free-local'}}
const AI_EDITORIAL_AB_SAMPLE=[
 ['ANIME','신세기 에반게리온','안노 히데아키',1995,'타인에게 다가갈수록 서로 상처 입는 소년들이 거대한 병기에 오른다',['고독','자아정체성','연결의 실패']],['ANIME','카우보이 비밥','와타나베 신이치로',1998,'태양계를 떠도는 현상금 사냥꾼들이 각자의 과거와 만난다',['상실','고독','기억']],['ANIME','공각기동대','오시이 마모루',1995,'의체와 네트워크가 일상이 된 도시에서 수사관이 자신의 경계를 의심한다',['인간과 비인간','자아정체성','기술과 미래']],['ANIME','퍼펙트 블루','콘 사토시',1997,'아이돌을 그만둔 배우의 현실과 타인의 시선이 뒤섞인다',['꿈과 현실','자아정체성','불안과 공포']],['ANIME','천공의 성 라퓨타','미야자키 하야오',1986,'하늘에서 내려온 소녀와 광산 마을 소년이 전설의 섬을 찾아간다',['성장','기술과 미래','자연과 인간']],['ANIME','Serial Experiments Lain','나카무라 류타로',1998,'한 소녀가 현실과 네트워크의 경계에서 또 다른 자신을 발견한다',['기술과 미래','자아정체성','연결의 실패']],['ANIME','모노노케 히메','미야자키 하야오',1997,'숲의 신들과 철을 만드는 마을 사이에 저주받은 청년이 선다',['자연과 인간','권력과 통제','운명과 선택']],['ANIME','소녀혁명 우테나','이쿠하라 쿠니히코',1997,'왕자가 되려는 소녀가 결투와 성 역할의 무대에 들어선다',['자아정체성','권력과 통제','성장']],['ANIME','플루토','우라사와 나오키',2023,'인간과 로봇이 공존하는 세계에서 강력한 로봇들이 차례로 파괴된다',['인간과 비인간','정의와 죄책감','상실']],['ANIME','바이올렛 에버가든','이시다테 타이치',2018,'전쟁에서 돌아온 소녀가 편지를 대신 쓰며 사랑이라는 말을 배운다',['상실','사랑과 친밀감','성장']],
 ['FILM','기생충','봉준호',2019,'반지하 가족이 부유한 집안에 한 사람씩 들어가며 두 집의 계단이 엇갈린다',['계급과 불평등','공간과 경계','가족']],['FILM','이터널 선샤인','미셸 공드리',2004,'헤어진 연인이 서로의 기억을 지우는 시술을 선택한다',['기억','사랑과 친밀감','상실']],['FILM','화양연화','왕가위',2000,'이웃이 된 두 사람이 배우자의 비밀을 알게 되며 가까워진다',['사랑과 친밀감','멜랑콜리','공간과 경계']],['FILM','컨택트','드니 빌뇌브',2016,'언어학자가 지구에 온 존재의 언어를 배우며 시간의 감각과 마주한다',['미지와 우주','운명과 선택','기억']],['FILM','2001 스페이스 오디세이','스탠리 큐브릭',1968,'인류의 진화와 정체불명의 돌기둥을 따라 우주 탐사가 시작된다',['미지와 우주','기술과 미래','인간과 비인간']],['FILM','헤어질 결심','박찬욱',2022,'형사가 추락사한 남자의 아내를 조사하며 의심과 매혹 사이를 걷는다',['사랑과 친밀감','정의와 죄책감','멜랑콜리']],['FILM','매드 맥스: 분노의 도로','조지 밀러',2015,'물이 권력이 된 황무지에서 한 무리가 독재자의 요새를 탈출한다',['권력과 통제','종말과 재난','자연과 인간']],['FILM','문라이트','배리 젠킨스',2016,'마이애미의 한 소년이 세 시기를 지나며 자신과 사랑의 이름을 찾는다',['성장','자아정체성','사랑과 친밀감']],['FILM','판의 미로','기예르모 델 토로',2006,'전쟁 뒤 숲에 온 소녀가 잔혹한 현실과 기묘한 미로를 오간다',['꿈과 현실','권력과 통제','성장']],['FILM','소셜 네트워크','데이비드 핀처',2010,'친구를 잇는 서비스를 만든 청년이 가장 가까운 관계를 잃어간다',['기술과 미래','연결의 실패','권력과 통제']],
 ['BOOK','노르웨이의 숲','무라카미 하루키',1987,'대학생 와타나베가 사랑과 죽음의 기억 사이에서 청춘을 건넌다',['기억','상실','사랑과 친밀감']],['BOOK','백년의 고독','가브리엘 가르시아 마르케스',1967,'부엔디아 가문의 여러 세대가 마콘도에서 같은 욕망과 실수를 되풀이한다',['가족','기억','고독']],['BOOK','어둠의 왼손','어슐러 K. 르 귄',1969,'한 외교관이 성별이 고정되지 않는 행성에서 동맹을 설득한다',['자아정체성','미지와 우주','권력과 통제']],['BOOK','빌러비드','토니 모리슨',1987,'노예제에서 도망친 가족의 집에 지워지지 않은 과거가 찾아온다',['기억','가족','상실']],['BOOK','클라라와 태양','가즈오 이시구로',2021,'인공지능 친구 클라라가 창가에서 인간의 사랑과 희망을 관찰한다',['인간과 비인간','사랑과 친밀감','기술과 미래']],['BOOK','남아 있는 나날','가즈오 이시구로',1989,'평생 주인을 섬긴 집사가 여행길에서 자신이 미뤄 둔 감정을 돌아본다',['기억','사랑과 친밀감','운명과 선택']],['BOOK','파친코','이민진',2017,'한 한국인 가족이 여러 세대에 걸쳐 일본에서 삶의 터전을 만든다',['가족','계급과 불평등','성장']],['BOOK','숨그네','헤르타 뮐러',2009,'수용소로 끌려간 청년이 굶주림과 언어를 붙들고 살아남는다',['권력과 통제','존재와 죽음','기억']],['BOOK','채식주의자','한강',2007,'한 여자의 채식 선언이 가족이 숨겨 온 폭력과 욕망을 드러낸다',['신체와 변형','가족','권력과 통제']],['BOOK','우리가 빛의 속도로 갈 수 없다면','김초엽',2019,'서로 다른 미래의 사람들이 기술이 해결하지 못한 거리와 상실을 건넌다',['기술과 미래','상실','연결의 실패']],
 ['MANGA','기생수','이와아키 히토시',1989,'오른손을 차지한 외계 생물과 고등학생이 한 몸에서 공존한다',['인간과 비인간','신체와 변형','자아정체성']],['MANGA','강철의 연금술사','아라카와 히로무',2001,'금기를 어긴 형제가 잃어버린 몸을 되찾기 위해 연금술의 대가를 좇는다',['가족','신체와 변형','정의와 죄책감']],['MANGA','아키라','오토모 가쓰히로',1982,'폭발 이후의 네오 도쿄에서 두 친구와 거대한 힘이 충돌한다',['종말과 재난','권력과 통제','신체와 변형']],['MANGA','몬스터','우라사와 나오키',1994,'한 의사가 살려 낸 소년의 범죄를 멈추기 위해 유럽을 가로지른다',['정의와 죄책감','자아정체성','불안과 공포']],['MANGA','바람계곡의 나우시카','미야자키 하야오',1982,'독으로 뒤덮인 세계에서 한 소녀가 인간과 숲이 함께 살 길을 찾는다',['자연과 인간','종말과 재난','권력과 통제']],['MANGA','베르세르크','미우라 켄타로',1989,'거대한 검을 든 용병이 야망과 우정이 얽힌 전장을 헤맨다',['운명과 선택','권력과 통제','불안과 공포']],['MANGA','블루 피리어드','야마구치 쓰바사',2017,'모범생이 한 장의 그림에 사로잡혀 미술대학 입시에 뛰어든다',['성장','자아정체성','운명과 선택']],['MANGA','던전밥','쿠이 료코',2014,'동료를 구하려는 모험가들이 던전의 괴물을 요리하며 내려간다',['가족','자연과 인간','유머와 아이러니']],['MANGA','도쿄 구울','이시다 스이',2011,'사고 뒤 인간을 먹어야 사는 존재가 된 대학생이 두 세계 사이에 선다',['인간과 비인간','신체와 변형','자아정체성']],['MANGA','고독한 미식가','구스미 마사유키',1994,'혼자 일하는 남자가 낯선 동네의 식당에서 한 끼의 자유를 찾는다',['고독','도시적 고독','유머와 아이러니']]
].map(([mediaType,title,creator,year,description,tags],index)=>({id:`ab-${mediaType.toLowerCase()}-${index+1}`,mediaType,title,creator,year,description,tags}));
const AI_EDITORIAL_PROMOTION_CACHE=new Map;
async function aiEditorialDefaultEnabled(env){if(!dbReady(env))return false;const key=env.SUPABASE_URL,hit=AI_EDITORIAL_PROMOTION_CACHE.get(key);if(hit&&Date.now()-hit.at<60000)return hit.enabled;try{const rows=await supabase(env,'ai_editorial_ab_runs?status=eq.promoted&select=id&order=promoted_at.desc&limit=1'),enabled=Boolean(rows?.length);AI_EDITORIAL_PROMOTION_CACHE.set(key,{enabled,at:Date.now()});return enabled}catch{return false}}
function aiEditorialAbMetrics(run,items,reviews){const minReviews=Math.max(1,Number(run.min_reviews_per_work||1)),target=Number(run.target_work_count)||AI_EDITORIAL_AB_SAMPLE.length,candidateQuality=review=>review.candidate_quality_pass??review.quality_pass,candidateSpoiler=review=>review.candidate_spoiler??review.spoiler,controlQuality=review=>Boolean(review.control_quality_pass),controlSpoiler=review=>Boolean(review.control_spoiler),groups=new Map,reviewers=new Set;for(const review of reviews||[]){const key=String(review.item_id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(review);reviewers.add(String(review.reviewer_id))}const eligible=[...groups.values()].filter(group=>new Set(group.map(review=>String(review.reviewer_id))).size>=minReviews),generated=items.filter(item=>Boolean(item.candidate_text)).length,approved=eligible.filter(group=>group.every(review=>candidateQuality(review)&&!candidateSpoiler(review))).length,personalApproved=eligible.filter(group=>group.every(review=>(candidateQuality(review)&&!candidateSpoiler(review))||(controlQuality(review)&&!controlSpoiler(review)))).length,spoilers=(reviews||[]).filter(candidateSpoiler).length;let candidateWins=0,controlWins=0;for(const group of eligible){const candidate=group.filter(review=>review.preference==='candidate').length,control=group.filter(review=>review.preference==='control').length;if(candidate>control)candidateWins++;else if(control>candidate)controlWins++}const aiPassRate=eligible.length?approved/eligible.length:0,passRate=eligible.length?personalApproved/eligible.length:0,preferenceUplift=eligible.length?(candidateWins-controlWins)/eligible.length:0,gates={sample:generated>=target,humanReview:eligible.length>=target,passRate:aiPassRate>=Number(run.min_pass_rate||.8),spoilers:spoilers<=Number(run.max_spoilers||0),preference:preferenceUplift>=Number(run.min_preference_uplift||.05)};return{target,generated,reviewed:eligible.length,reviewCount:(reviews||[]).length,uniqueReviewers:reviewers.size,approved,personalApproved,spoilers,candidateWins,controlWins,ties:eligible.length-candidateWins-controlWins,passRate:Number(passRate.toFixed(4)),aiPassRate:Number(aiPassRate.toFixed(4)),preferenceUplift:Number(preferenceUplift.toFixed(4)),thresholds:{minReviewsPerWork:minReviews,minPassRate:Number(run.min_pass_rate),maxSpoilers:Number(run.max_spoilers),minPreferenceUplift:Number(run.min_preference_uplift)},gates,promotable:Object.values(gates).every(Boolean)}}
const legacyEditorialCohort = run => run.name === '출시 4단계 · 독립 40작품';
const fixedEditorialCohort = run => legacyEditorialCohort(run) || /^출시 4단계 · v[678]/u.test(run.name);
const AI_EDITORIAL_AB_CURATED_CONTROLS=new Map([
 ['카우보이 비밥','끝난 과거를 우주선 화물칸에 싣고 다니는 어른들이, 놓아주는 법을 배우지 못해 떠도는 작품.'],
 ['천공의 성 라퓨타','하늘에 떠 있는 낙원을 찾아 올라갈수록, 문명이 왜 땅으로 돌아와야 하는지 묻는 작품.'],
 ['모노노케 히메','숲과 제철소 어느 편도 악으로 만들지 않고, 공존이 얼마나 피 묻은 선택인지 보여주는 작품.'],
 ['소녀혁명 우테나','왕자에게 구원받은 소녀가 스스로 왕자가 되어, 동화의 성 역할을 결투장에 세우는 작품.'],
 ['바이올렛 에버가든','사랑을 모르는 병사의 손에 편지를 쥐여, 타인의 마음을 번역하며 사람으로 돌아오게 하는 작품.'],
 ['헤어질 결심','의심해야 할 사람을 사랑하게 된 형사가, 사랑을 미결 사건으로 남기는 작품.'],
 ['매드 맥스: 분노의 도로','세상을 망친 길을 거꾸로 질주해, 빼앗긴 몸과 물과 자유를 되찾는 작품.'],
 ['문라이트','단단한 남자의 껍질 아래 숨은 첫사랑을 세 개의 달빛으로 비추는 작품.'],
 ['판의 미로','괴물보다 잔혹한 현실에서, 한 아이의 동화가 복종하지 않는 마지막 선택이 되는 작품.'],
 ['소셜 네트워크','세상을 연결한 버튼 하나가 가장 가까운 친구를 끊어 내는 과정을 보여주는 작품.'],
 ['노르웨이의 숲','죽은 사람의 기억에 붙잡힌 청춘이 살아 있는 사랑 쪽으로 걸어갈 수 있는지 묻는 작품.'],
 ['백년의 고독','한 가문의 이름과 실수가 백 년 동안 되풀이되며, 고독이 어떻게 유전되는지 보여주는 작품.'],
 ['남아 있는 나날','평생 완벽한 집사였던 남자가 황혼의 여행에서, 충성이 삶을 대신할 수 없음을 깨닫는 작품.'],
 ['파친코','고향을 잃은 가족이 세대를 건너 삶을 걸며, 역사가 빼앗지 못한 존엄을 보여주는 작품.'],
 ['숨그네','배고픔에 이름을 붙여, 인간을 지우는 수용소에서 언어로 살아남는 작품.'],
 ['채식주의자','고기를 거부한 한 사람의 몸이 가족의 폭력을 비추는 가장 조용한 반란이 되는 작품.'],
 ['우리가 빛의 속도로 갈 수 없다면','빛보다 빠른 기술도 건너지 못하는 마음의 거리를, 여러 미래의 이별로 재는 작품.'],
 ['기생수','오른손의 괴물과 한 몸이 된 소년을 통해, 인간다움이 종이 아니라 선택인지 묻는 작품.'],
 ['강철의 연금술사','죽은 어머니를 되돌리려 한 형제가, 무엇도 공짜로 얻을 수 없다는 세계의 법칙과 싸우는 작품.'],
 ['아키라','도시 하나를 날릴 힘을 사춘기 소년의 열등감에 쥐여 준 작품.'],
 ['바람계곡의 나우시카','독의 숲을 적이 아니라 상처 입은 세계의 치료 과정으로 바라보는 작품.'],
 ['베르세르크','친구의 꿈에 몸을 맡긴 용병이 배신 뒤에도 인간으로 남을 수 있는지 끝까지 시험하는 작품.'],
 ['블루 피리어드','정답만 고르던 모범생이 처음으로 자신만의 색을 찾으며 실패를 배우는 작품.'],
 ['던전밥','동료를 구하는 모험을 괴물 요리로 바꿔, 먹는 일이 곧 살아남고 이해하는 일이 되는 작품.'],
 ['도쿄 구울','인간도 괴물도 될 수 없는 한 청년의 식탁 위에서, 정체성의 경계를 묻는 작품.'],
 ['고독한 미식가','혼자 먹는 한 끼를 세상과 거리를 회복하는 작은 의식으로 바꾸는 작품.']
]);
function uniqueEditorialAbControl(work,analysis,used){const base=AI_EDITORIAL_AB_CURATED_CONTROLS.get(work.title)||editorialLine(work,analysis);if(!used.has(base)){used.add(base);return base}const premise=String(work.description||work.title).replace(/[.!?]+$/u,'').slice(0,72),tag=analysis.tags?.[0]?.tag||'삶';let line=`${premise}—그 과정에서 ${tag}의 의미를 새로 묻는 작품.`;if(used.has(line))line=`${work.title}에서 ${premise}—${tag}을 낯선 질문으로 바꾸는 작품.`;used.add(line);return line}
function aiEditorialCanonicalTitle(work){const media=String(work?.media_type||work?.mediaType||'OTHER').toUpperCase(),clean=value=>searchKey(seriesBaseTitle(value).replace(/\s*[([]\s*(?:영화|소설|만화|애니메이션|한글판|세계\s*명작선\s*\d*)\s*[)\]]\s*$/iu,'').trim()),title=clean(work?.title||''),original=clean(work?.original_title||work?.originalTitle||'');if(media==='BOOK'||media==='MANGA')return title||original||searchKey(work?.id||'');return original||title||searchKey(work?.id||'')}
const aiEditorialAbIdentity=work=>`${String(work?.media_type||work?.mediaType||'OTHER').toUpperCase()}:${aiEditorialCanonicalTitle(work)}`;
const AI_EDITORIAL_AB_MEDIA=new Set('ANIME FILM TV BOOK MANGA'.split(' '));
const AI_EDITORIAL_NON_WORK_PATTERN=/법학|판례|민사\s*(?:소송|집행)|형사\s*(?:소송|판례)|수험서|문제집|교재|워크북|자격증|해설\s*제?\d*권|문예지|계간|월간|주간|릿터\s*\d+\s*호|\b(?:journal|magazine|periodical|study guide|test preparation)\b/iu;
const AI_EDITORIAL_VARIETY_PATTERN=/기생충\s*challenge|아이돌\s*예능|리얼리티\s*예능|오마이걸/iu;
function aiEditorialAbContinuationReady(work){const media=String(work?.mediaType||'').toUpperCase(),status=String(work?.catalogStatus||'').toLowerCase(),evidence=[work?.title,work?.description,...(work?.tags||[])].filter(Boolean).join(' ');return AI_EDITORIAL_AB_MEDIA.has(media)&&['verified','curated'].includes(status)&&recommendationReady(work)&&isPublishedBook(work)&&!AI_EDITORIAL_NON_WORK_PATTERN.test(evidence)&&!(media==='TV'&&AI_EDITORIAL_VARIETY_PATTERN.test(evidence))}
async function appendAiEditorialAbItems(env,run,existing,limit=5){
  const rows=await supabase(env,'works?select=*&order=metadata_quality_score.desc.nullslast,title.asc&limit=500'),usedIdentities=new Set((existing||[]).map(item=>aiEditorialAbIdentity(item.work_json||item))),usedControls=new Set((existing||[]).map(item=>String(item.control_text||'')).filter(Boolean));
  const available=[];for(const work of (rows||[]).map(row=>toClientWork(row)).filter(aiEditorialAbContinuationReady).sort((a,b)=>Number(b.metadataQuality||0)-Number(a.metadataQuality||0)||String(a.title).localeCompare(String(b.title),'ko'))){const identity=aiEditorialAbIdentity(work);if(usedIdentities.has(identity))continue;usedIdentities.add(identity);available.push(work);if(available.length===limit)break}
  if(!available.length)return[];
  const items=available.map(work=>{const normalized=normalizeWork(work),analysis=analyzeTaste(normalized,'',5),preferred=normalized.editorial_intro||curatedEditorial(normalized);let control=preferred&&!usedControls.has(preferred)?preferred:uniqueEditorialAbControl(normalized,analysis,usedControls);usedControls.add(control);return{run_id:run.id,work_id:normalized.id,title:normalized.title,media_type:normalized.media_type,work_json:normalized,control_text:control,candidate_first:Boolean(stableHash(`${run.id}:${normalized.id}`)%2)}});
  return await supabase(env,'ai_editorial_ab_items',{method:'POST',prefer:'return=representation',body:items})||[];
}
async function aiEditorialAbSnapshot(env,reviewer){const runs=await supabase(env,"ai_editorial_ab_runs?select=*&order=created_at.desc&limit=1"),run=runs?.[0];if(!run)return{available:true,sampleSize:AI_EDITORIAL_AB_SAMPLE.length,run:null};const items=await supabase(env,`ai_editorial_ab_items?run_id=eq.${run.id}&select=*&order=id.asc`),ids=(items||[]).map(item=>item.id),reviews=ids.length?await supabase(env,`ai_editorial_ab_reviews?item_id=in.(${ids.join(',')})&select=*&order=updated_at.desc`):[],personalReviews=(reviews||[]).filter(item=>item.reviewer_id===run.created_by),mine=new Map(personalReviews.filter(item=>item.reviewer_id===reviewer.id).map(item=>[String(item.item_id),item])),metrics=aiEditorialAbMetrics(run,items||[],personalReviews);return{available:true,run:{id:run.id,name:run.name,fixed:fixedEditorialCohort(run),generationPaused:legacyEditorialCohort(run),model:run.model,status:run.status,createdAt:run.created_at,promotedAt:run.promoted_at,personal:true},metrics,items:(items||[]).map(item=>{const candidateFirst=Boolean(item.candidate_first),review=mine.get(String(item.id));return{id:item.id,title:item.title,mediaType:item.media_type,outcome:item.candidate_outcome,generatedAt:item.generated_at,reviewed:Boolean(review),variantA:candidateFirst?item.candidate_text:item.control_text,variantB:candidateFirst?item.control_text:item.candidate_text}}).filter(item=>item.variantA&&item.variantB)}}
async function aiEditorialAb(request,env){if(!await currentUser(request))return json({error:'로그인이 필요합니다.'},401);const reviewer=metadataReviewer(request,env);if(!reviewer)return json({error:'검수 권한이 없습니다.'},403);if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);if(request.method==='GET')return json(await aiEditorialAbSnapshot(env,reviewer));let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}const action=String(payload?.action||'');if(action==='start'){const existing=await supabase(env,"ai_editorial_ab_runs?status=in.(collecting,reviewing)&select=id&limit=1");if(!existing?.length){const config=localAiConfig(env),rows=await supabase(env,'ai_editorial_ab_runs',{method:'POST',prefer:'return=representation',body:{name:`40작품 개인 취향 블라인드 A/B · ${new Date().toISOString().slice(0,10)}`,model:config.model||'unconfigured',target_work_count:AI_EDITORIAL_AB_SAMPLE.length,min_reviews_per_work:1,created_by:reviewer.id}}),run=rows[0],usedControls=new Set,items=AI_EDITORIAL_AB_SAMPLE.map(work=>{const normalized=normalizeWork(work),analysis=analyzeTaste(normalized,'',5);return{run_id:run.id,work_id:normalized.id,title:normalized.title,media_type:normalized.media_type,work_json:normalized,control_text:uniqueEditorialAbControl(normalized,analysis,usedControls),candidate_first:Boolean(stableHash(`${run.id}:${normalized.id}`)%2)}});await supabase(env,'ai_editorial_ab_items',{method:'POST',prefer:'return=minimal',body:items})}return json(await aiEditorialAbSnapshot(env,reviewer),201)}if(action==='generate'){const runs=await supabase(env,"ai_editorial_ab_runs?status=in.(collecting,reviewing)&select=*&order=created_at.desc&limit=1"),run=runs?.[0];if(!run)return json({error:'먼저 A/B 검수를 시작해 주세요.'},409);if(run.created_by!==reviewer.id)return json({error:'이 개인 검수는 시작한 사람만 계속할 수 있습니다.'},403);const pending=await supabase(env,`ai_editorial_ab_items?run_id=eq.${run.id}&candidate_outcome=eq.pending&select=*&order=id.asc&limit=5`);for(const item of pending||[]){const candidate=await localAiCandidate(normalizeWork(item.work_json),env,reviewer.id),accepted=Boolean(candidate?.intro);await supabase(env,`ai_editorial_ab_items?id=eq.${item.id}`,{method:'PATCH',prefer:'return=minimal',body:{candidate_text:candidate?.intro||null,candidate_outcome:candidate?.outcome||'unavailable',machine_pass:accepted,generated_at:new Date().toISOString()}})}if((pending||[]).length)await supabase(env,`ai_editorial_ab_runs?id=eq.${run.id}`,{method:'PATCH',prefer:'return=minimal',body:{status:'reviewing',updated_at:new Date().toISOString()}});return json(await aiEditorialAbSnapshot(env,reviewer))}if(action==='review'){const itemId=Number(payload.itemId),preferenceSide=String(payload.preference),scoreA=Number(payload.scoreA),scoreB=Number(payload.scoreB),booleanFields=['qualityPassA','qualityPassB','spoilerA','spoilerB'];if(!itemId||!['A','B','tie'].includes(preferenceSide)||![1,2,3].includes(scoreA)||![1,2,3].includes(scoreB)||booleanFields.some(field=>typeof payload[field]!=='boolean'))return json({error:'A/B 품질·스포일러 판정과 1~3점 점수를 모두 확인해 주세요.'},400);const rows=await supabase(env,`ai_editorial_ab_items?id=eq.${itemId}&select=*&limit=1`),item=rows?.[0];if(!item?.candidate_text)return json({error:'AI 후보가 생성된 작품만 검수할 수 있습니다.'},409);const runRows=await supabase(env,`ai_editorial_ab_runs?id=eq.${item.run_id}&select=created_by&limit=1`);if(runRows?.[0]?.created_by!==reviewer.id)return json({error:'이 개인 검수는 시작한 사람만 평가할 수 있습니다.'},403);const candidateFirst=Boolean(item.candidate_first),candidateChosen=preferenceSide==='tie'?'tie':(preferenceSide==='A')===candidateFirst?'candidate':'control',candidateQualityPass=candidateFirst?payload.qualityPassA:payload.qualityPassB,controlQualityPass=candidateFirst?payload.qualityPassB:payload.qualityPassA,candidateSpoiler=candidateFirst?payload.spoilerA:payload.spoilerB,controlSpoiler=candidateFirst?payload.spoilerB:payload.spoilerA,candidateScore=candidateFirst?scoreA:scoreB,controlScore=candidateFirst?scoreB:scoreA;await supabase(env,'ai_editorial_ab_reviews?on_conflict=item_id,reviewer_id',{method:'POST',prefer:'resolution=merge-duplicates,return=minimal',body:{item_id:itemId,reviewer_id:reviewer.id,quality_pass:candidateQualityPass,spoiler:candidateSpoiler,control_quality_pass:controlQualityPass,candidate_quality_pass:candidateQualityPass,control_spoiler:controlSpoiler,candidate_spoiler:candidateSpoiler,preference:candidateChosen,control_score:controlScore,candidate_score:candidateScore,note:String(payload.note||'').trim().slice(0,1000)||null,updated_at:new Date().toISOString()}});const snapshot=await aiEditorialAbSnapshot(env,reviewer);if(snapshot.metrics.promotable&&snapshot.run.status!=='promoted'){await supabase(env,`ai_editorial_ab_runs?id=eq.${snapshot.run.id}`,{method:'PATCH',prefer:'return=minimal',body:{status:'promoted',promoted_at:new Date().toISOString(),updated_at:new Date().toISOString()}});AI_EDITORIAL_PROMOTION_CACHE.delete(env.SUPABASE_URL);return json(await aiEditorialAbSnapshot(env,reviewer))}return json(snapshot)}return json({error:'지원하지 않는 A/B 작업입니다.'},400)}
async function aiEditorialAbGuarded(request,env){
  if(request.method!=='POST')return aiEditorialAb(request,env);
  let preview;
  try{preview=await request.clone().json()}catch{return aiEditorialAb(request,env)}
  if(String(preview?.action||'')!=='generate')return aiEditorialAb(request,env);
  if(!await currentUser(request))return json({error:'로그인이 필요합니다.'},401);
  const reviewer=metadataReviewer(request,env);
  if(!reviewer)return json({error:'검수 권한이 없습니다.'},403);
  if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);
  const runs=await supabase(env,"ai_editorial_ab_runs?select=*&order=created_at.desc&limit=1"),run=runs?.[0];
  if(!run)return json({error:'먼저 A/B 검수를 시작해 주세요.'},409);
  if(run.created_by!==reviewer.id)return json({error:'이 개인 검수는 시작한 사람만 계속할 수 있습니다.'},403);
  if(legacyEditorialCohort(run))return json({error:'v5 회차입니다. v6 후보는 다음 회차에서 생성할 수 있습니다.'},409);
  const config=localAiConfig(env);
  if(!config.enabled)return json({error:'무료 AI 모델이 연결되지 않았습니다. 운영 설정을 먼저 확인해 주세요.',reason:config.reason},409);
  let candidates=await supabase(env,`ai_editorial_ab_items?run_id=eq.${run.id}&select=*&order=id.asc`);const retryable=new Set(['pending','unavailable','provider_error','timeout','usage_limited','invalid_json','duplicate_control','quality_gate_rejected']),isRetryable=item=>!item.candidate_text&&(retryable.has(item.candidate_outcome)||String(item.candidate_outcome||'').startsWith('config_')||String(item.candidate_outcome||'').startsWith('provider_'));const nextBatch = rows => rows.filter(isRetryable).sort((a,b)=>String(a.generated_at||'').localeCompare(String(b.generated_at||''))).slice(0,5);let pending=nextBatch(candidates||[]),appended=[];
  if(pending.length<5 && !fixedEditorialCohort(run)){appended=await appendAiEditorialAbItems(env,run,candidates||[],5-pending.length);candidates=[...(candidates||[]),...appended];pending=nextBatch(candidates||[])}
  const results=await Promise.all(pending.map(async item=>{
    const source=item.work_json||{};
    const work=normalizeWork({...source,mediaType:source.mediaType||source.media_type||item.media_type,
      year:source.year??source.release_year,originalTitle:source.originalTitle||source.original_title});
    const candidate=await localAiCandidate(work,env,reviewer.id,item.control_text,16000);
    const reviewText=candidate?.intro||null;
    const outcome=reviewText?'accepted':candidate?.outcome==='tags_only'?'quality_gate_rejected':candidate?.outcome||'unavailable';
    await supabase(env,`ai_editorial_ab_items?id=eq.${item.id}&candidate_text=is.null`,{method:'PATCH',prefer:'return=minimal',body:{candidate_text:reviewText,candidate_outcome:outcome,machine_pass:Boolean(reviewText),generated_at:new Date().toISOString()}});
    const quota=candidate?.usage;
    return {outcome,retryAt:outcome==='usage_limited'?(quota.daily||quota.hourly)?.resetAt:null};
  }));
  if(pending.length)await supabase(env,`ai_editorial_ab_runs?id=eq.${run.id}`,{method:'PATCH',prefer:'return=minimal',body:{...(run.status==='promoted'?{}:{status:'reviewing'}),model:config.model,updated_at:new Date().toISOString()}});
  const snapshot=await aiEditorialAbSnapshot(env,reviewer);
  const outcomes=Object.create(null);
  for(const {outcome} of results)outcomes[outcome]=(outcomes[outcome]||0)+1;
  const accepted=outcomes.accepted||0;
  const retryAt=results.map(result=>result.retryAt).filter(Boolean).sort().at(-1)||null;
  return json({...snapshot,lastGeneration:{attempted:pending.length,appended:appended.length,accepted,
    failed:results.length-accepted,outcomes,retryAt,exhausted:pending.length===0}});
}
async function localAiStatus(request,env){if(!await currentUser(request))return json({error:'로그인이 필요합니다.'},401);if(!metadataReviewer(request,env))return json({error:'검수 권한이 없습니다.'},403);const config=localAiConfig(env),usageLimits=localAiUsagePolicy(env),defaultEnabled=await aiEditorialDefaultEnabled(env);return json({enabled:config.enabled,defaultEnabled,configured:config.configured,model:config.model,reason:config.reason,promptVersion:EDITORIAL_PROMPT_VERSION,personalCalibration:{baselineReviews:120,v6Reviews:40,v7Reviews:40,excludedContaminatedReviews:21,approvedThreeStarLines:APPROVED_THREE_STAR_KEYS.size+WORK_REFERENCES.filter(item=>item.reviewStatus==='approved-3').length,preferenceOwner:'single-reviewer',rules:['verified-creative-works-only','canonical-work-deduplication','metadata-grounded-anchor','work-specific-anchor','natural-scene-and-causality','three-candidate-rerank','essence-not-synopsis','plain-language','factual-only','spoiler-free','minimal-copyedit']},guardrails:{zeroCostOnly:true,meteredProvidersBlocked:true,personalDataSent:false,publicMetadataOnly:true,deterministicFallback:true,timeoutMs:8000,qualityGate:config.qualityGate,promotionGate:{sampleSize:40,minReviewsPerWork:1,minReviewers:1,personalCalibration:true,minPassRate:.8,maxSpoilers:0,minPreferenceUplift:.05},usageLimits:{dailyService:usageLimits.daily,hourlyPerUser:usageLimits.hourly}},fallbackEngine:config.fallbackEngine})}
async function persistCatalogWorks(env,items){if(!dbReady(env)||!items?.length)return 0;const unique=new Map;for(const candidate of items.slice(0,80)){if(candidate.searchOnly||!isCatalogWork(candidate))continue;const work=normalizeWork(candidate);if(!work.id||!work.title||unique.has(work.id))continue;const analysis=analyzeTaste(work,'',5),editorialIntro=curatedEditorial(work),catalogStatus=work.source==='Taste Constellation'?'curated':'candidate';unique.set(work.id,{...work,editorial_intro:editorialIntro,catalog_status:catalogStatus,taste_analysis:analysis,taste_vector:tasteVector(analysis.tags)})}const payload=[...unique.values()];if(!payload.length)return 0;try{return Number(await supabase(env,'rpc/upsert_work_catalog',{method:'POST',body:{p_works:payload}}))||payload.length}catch(error){console.error('Work catalog indexing unavailable',error);return 0}}
async function catalogMatches(env,analysis,excluded,mode){if(!dbReady(env)||!validTasteAnalysis(analysis))return[];try{const rows=await supabase(env,'rpc/match_work_catalog',{method:'POST',body:{p_query:vectorLiteral(weightedVectorValues(analysis.tags,mode)),p_excluded:[...excluded].slice(0,1000),p_limit:48}});return(rows||[]).map(row=>({...toClientWork(row),_catalogAnalysis:row.taste_analysis||null,_catalogSimilarity:Number(row.similarity)||0}))}catch(error){console.error('pgvector catalog matching unavailable',error);return[]}}
function stripCatalogMeta(work){const{_catalogSimilarity,_catalogAnalysis,analysis,...client}=work;return client}
const EDITORIAL_PAIRS=[
 [['고독','자아정체성'],'사람에게 다가갈수록 가시가 서로를 찌르는 순간까지 관계를 밀어붙인 작품.'],
 [['계급과 불평등','공간과 경계'],'위로 올라가고 싶은 욕망을 하나의 공간 구조로 압축한 작품.'],
 [['인간과 비인간','사랑과 친밀감'],'몸이 없는 관계 앞에서 사랑이 무엇으로 남는지 묻는 작품.'],
 [['기억','상실'],'잃어버린 것을 붙잡으려는 마음을 기억이 스스로를 배반하는 순간까지 밀어붙인 작품.'],
 [['성장','가족'],'어른이 된다는 일을 가족에게서 멀어지는 법으로 다시 묻는 작품.'],
 [['기술과 미래','자아정체성'],'몸과 이름을 모두 바꿀 수 있는 세상에서 끝내 바뀌지 않는 나를 찾는 작품.'],
 [['종말과 재난','고독'],'한 사람의 고독을 세계가 끝나는 풍경만큼 크게 확대한 작품.'],
 [['권력과 통제','정의와 죄책감'],'정의를 지키려는 선택이 또 다른 폭력이 되는 지점까지 권력의 논리를 추적한 작품.'],
 [['꿈과 현실','기억'],'기억이 만든 현실을 꿈이 침범하는 순간까지 밀어붙인 작품.'],
 [['사랑과 친밀감','상실'],'사랑이 끝난 뒤에도 관계가 사람 안에서 어떻게 계속되는지 바라보는 작품.'],
 [['존재와 죽음','운명과 선택'],'끝을 피할 수 없는 존재에게도 선택은 남는지 묻는 작품.'],
 [['자연과 인간','기술과 미래'],'진보라는 이름이 자연과 인간 사이에 남긴 균열을 끝까지 바라보는 작품.']
];
const EDITORIAL_PHRASES={'고독':'혼자 남는 두려움','자아정체성':'나는 누구인가라는 질문','기억':'사라진 기억','상실':'떠난 뒤에도 남는 마음','성장':'어른이 되어가는 일','가족':'가족이라는 가장 가까운 거리','사랑과 친밀감':'사랑받고 싶은 마음','인간과 비인간':'인간과 비인간의 경계','계급과 불평등':'위로 올라가려는 욕망','권력과 통제':'타인을 통제하려는 힘','존재와 죽음':'살아 있다는 질문','연결의 실패':'서로에게 닿지 못하는 마음','종말과 재난':'세계가 끝나는 풍경','미지와 우주':'인간보다 큰 미지','기술과 미래':'기술이 바꾸는 인간','꿈과 현실':'꿈과 현실의 얇은 경계','신체와 변형':'몸이 낯설어지는 순간','도시적 고독':'사람들 사이에서 깊어지는 고독','공간과 경계':'안과 밖을 가르는 경계','운명과 선택':'피할 수 없는 운명 앞의 선택','정의와 죄책감':'옳은 선택 뒤에 남는 죄책감','자연과 인간':'자연과 인간 사이의 긴장','멜랑콜리':'사라진 것의 온도','불안과 공포':'설명할 수 없는 불안','유머와 아이러니':'웃음 뒤에 숨은 모순'};
const CURATED_EDITORIAL=new Map(Object.entries({
 'ANIME:신세기에반게리온':'고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품.',
 'BOOK:인간실격':'웃는 얼굴을 가면으로 쓴 사람이 그 가면에 질식해 가는 작품.',
 'BOOK:유년기의끝':'인류의 졸업식이 곧 인류의 장례식이 되는 작품.',
 'BOOK:클라라와태양':'태양을 믿는 기계의 눈으로 인간의 사랑이 얼마나 계산적이고 간절한지 비추는 작품.',
 'BOOK:사랑의기술':'사랑을 번개처럼 기다리는 대신 근육처럼 단련하라고 말하는 작품.',
 'FILM:her':'목소리와 사랑에 빠진 남자를 통해 외로움이 운영체제까지 사람으로 만드는 작품.',
 'FILM:멜랑콜리아':'세상이 끝나는 날에야 마음의 날씨와 우주의 날씨가 같아지는 작품.',
 'FILM:컨택트':'외계의 언어를 배우는 일이 미래의 상실까지 사랑하는 법이 되는 작품.',
 'FILM:arrival':'외계의 언어를 배우는 일이 미래의 상실까지 사랑하는 법이 되는 작품.',
 'FILM:기생충':'반지하와 대저택 사이의 계단에 한 사회의 욕망을 올려놓은 작품.',
 'ANIME:serialexperimentslain':'인터넷에 접속할수록 내가 누구인지 로그아웃되는 작품.',
 'ANIME:공각기동대':'몸을 갈아 끼울 수 있는 시대에 영혼만은 어디에 사는지 추적하는 작품.',
 'ANIME:천사의알':'깨지면 믿음도 사라질 것 같은 알 하나로 폐허 전체를 숨 쉬게 하는 작품.',
 'ANIME:건버스터':'우주를 구한 몇 분이 지구의 수천 년이 되는, 성장의 값을 시간으로 치르는 작품.',
 'BOOK:나를보내지마':'빌려 쓴 인생에서도 사랑만큼은 자기 것이 될 수 있는지 묻는 작품.',
 'BOOK:어둠의왼손':'성별이 계절처럼 바뀌는 별에서 고정된 편견이 더 낯선 생물이 되는 작품.',
 'BOOK:빌러비드':'묻어 둔 과거가 문을 두드리며 돌아와 가족의 밥상에 앉는 작품.',
 'FILM:이터널선샤인':'사랑을 지우는 수술대 위에서 헤어진 마음이 다시 도망치기 시작하는 작품.',
 'FILM:2001스페이스오디세이':'원숭이가 던진 뼈를 우주선까지 날려 인간의 진화를 한 번의 점프로 보여주는 작품.',
 'FILM:2001aspaceodyssey':'원숭이가 던진 뼈를 우주선까지 날려 인간의 진화를 한 번의 점프로 보여주는 작품.',
 'FILM:화양연화':'좁은 복도에서 스친 두 사람이 평생 건너지 못한 문턱을 바라보는 작품.',
 'ANIME:퍼펙트블루':'스타의 얼굴을 여러 거울에 깨뜨려 진짜 내가 어느 조각인지 묻는 작품.',
 'ANIME:perfectblue':'스타의 얼굴을 여러 거울에 깨뜨려 진짜 내가 어느 조각인지 묻는 작품.',
 'ANIME:파프리카':'꿈의 문이 고장 나자 잠든 욕망들이 한낮의 거리로 쏟아지는 작품.'
 ,'ANIME:카우보이비밥':'끝난 과거를 우주선 화물칸에 싣고 다니는 어른들이, 놓아주는 법을 배우지 못해 떠도는 작품.'
 ,'ANIME:천공의성라퓨타':'하늘에 떠 있는 낙원을 찾아 올라갈수록, 문명이 왜 땅으로 돌아와야 하는지 묻는 작품.'
 ,'ANIME:마법소녀마도카마기카':'소원을 이루는 계약서의 뒷면에 절망의 이자가 적혀 있는 작품.'
 ,'ANIME:모브사이코100':'세계를 뒤집을 힘보다 자기 감정을 말하는 힘이 더 어려운 소년의 작품.'
 ,'ANIME:데스노트':'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.'
 ,'ANIME:진격의거인':'벽 밖의 적을 쫓던 소년이 자유라는 말 안에 더 큰 벽을 발견하는 작품.'
 ,'FILM:소셜네트워크':'세상을 연결한 버튼 하나가 가장 가까운 친구를 끊어 내는 과정을 보여주는 작품.'
 ,'FILM:대부':'가족을 지키려던 아들이 가족이라는 이름의 제국에 왕으로 갇히는 작품.'
 ,'FILM:드라이브마이카':'타인의 대사를 빌려야만 자기 슬픔을 말할 수 있는 사람들의 작품.'
 ,'FILM:버닝':'보이지 않는 비닐하우스처럼 청춘의 분노가 어디서 타는지 끝내 보여주지 않는 작품.'
 ,'FILM:솔라리스':'우주 정거장이 과학자의 죄책감을 가장 사랑했던 사람으로 되살리는 작품.'
 ,'FILM:스토커':'소원을 이룬다는 방 앞에서 누구도 자기 진짜 소원을 말하지 못하는 작품.'
 ,'FILM:애프터썬':'낡은 캠코더 속 휴가가 딸이 뒤늦게 읽는 아버지의 구조 신호가 되는 작품.'
 ,'MANGA:아키라':'도시 하나를 날릴 힘을 사춘기 소년의 열등감에 쥐여 준 작품.'
 ,'MANGA:20세기소년':'아이들의 비밀기지가 어른들의 종말 예언서로 돌아오는 작품.'
 ,'MANGA:배가본드':'가장 강한 검객을 꿈꾸던 청년이 칼끝에서 자기 약함을 배우는 작품.'
 ,'MANGA:빈란드사가':'복수만 배운 소년이 칼이 필요 없는 땅을 상상하기까지의 작품.'
 ,'MANGA:슬램덩크':'사랑 때문에 잡은 농구공이 한 불량학생의 세계를 팀의 크기로 넓히는 작품.'
 ,'BOOK:1984':'사람의 생각까지 감시하는 나라에서 사랑이 마지막 비밀번호가 되는 작품.'
 ,'BOOK:노인과바다':'빈 배로 돌아와도 패배하지 않을 수 있다는 것을 바다 위에서 증명하는 작품.'
 ,'BOOK:눈먼자들의도시':'모두가 눈을 잃자 비로소 사회가 무엇을 보고도 외면했는지 드러나는 작품.'
 ,'BOOK:로드':'세상이 재가 된 뒤에도 아버지와 아들이 불씨 하나를 사람답게 지키는 작품.'
 ,'BOOK:멋진신세계':'고통을 없앤 사회가 자유까지 마취해 버리는 작품.'
 ,'BOOK:변신':'벌레가 된 아들보다 출근하지 못하는 아들을 더 두려워하는 가족의 작품.'
 ,'BOOK:솔라리스':'외계 바다가 인간의 기억을 읽고 가장 그리운 사람의 몸으로 돌려주는 작품.'
 ,'BOOK:시녀이야기':'여성의 몸을 국가 재산으로 만든 세계에서 기억이 반란이 되는 작품.'
 ,'BOOK:참을수없는존재의가벼움':'한 번뿐인 삶의 가벼움이 사랑하는 사람에게 가장 무거운 짐이 되는 작품.'
 ,'MANGA:잘자푼푼':'낙서 같은 새의 얼굴로 그려진 소년이 너무 사실적인 절망을 통과하는 작품.'
 ,'ANIME:장송의프리렌':'영웅의 모험이 끝난 뒤에야 인간의 짧은 시간을 배우기 시작하는 엘프의 작품.'
 ,'FILM:트리오브라이프':'한 가족의 기억을 우주의 탄생과 나란히 놓아 작은 상실을 별만큼 크게 만드는 작품.'
 ,'BOOK:파리대왕':'어른 없는 섬에서 문명이 얼마나 얇은 껍질인지 벗겨 보이는 작품.'
 ,'FILM:패스트라이브즈':'만나지 못한 시간들이 두 사람 사이에 또 하나의 생처럼 앉아 있는 작품.'
 ,'BOOK:프랑켄슈타인':'생명을 만든 사람이 아버지가 되는 책임만은 버리고 도망치는 작품.'
 ,'MANGA:플루토':'로봇의 죽음 앞에서 인간보다 선명한 슬픔과 증오를 발견하는 작품.'
 ,'ANIME:하이바네연맹':'벽 안의 작은 마을에서 죄책감에도 날개가 돋을 수 있는지 묻는 작품.'
 ,'FILM:현기증':'사랑한 사람을 되찾으려는 남자가 한 여자를 기억의 복제품으로 만드는 작품.'
 ,'MANGA:nana':'같은 이름으로 만난 두 여자가 사랑과 꿈의 다른 열차를 함께 타는 작품.'
}));
const APPROVED_THREE_STAR_KEYS=new Set([
 'ANIME:신세기에반게리온','ANIME:카우보이비밥','ANIME:공각기동대','ANIME:퍼펙트블루','ANIME:천공의성라퓨타','ANIME:serialexperimentslain','ANIME:마법소녀마도카마기카','ANIME:모브사이코100','ANIME:데스노트','ANIME:진격의거인',
 'FILM:화양연화','FILM:소셜네트워크','FILM:대부','FILM:드라이브마이카','FILM:멜랑콜리아','FILM:버닝','FILM:솔라리스','FILM:스토커','FILM:애프터썬',
 'MANGA:아키라','MANGA:20세기소년','MANGA:배가본드','MANGA:빈란드사가','MANGA:슬램덩크',
 'BOOK:1984','BOOK:나를보내지마','BOOK:노인과바다','BOOK:눈먼자들의도시','BOOK:로드','BOOK:멋진신세계','BOOK:변신','BOOK:사랑의기술','BOOK:솔라리스','BOOK:시녀이야기','BOOK:인간실격','BOOK:참을수없는존재의가벼움'
 ,'MANGA:잘자푼푼','ANIME:장송의프리렌','ANIME:천사의알','FILM:트리오브라이프','BOOK:파리대왕','ANIME:파프리카','FILM:패스트라이브즈','BOOK:프랑켄슈타인','MANGA:플루토','ANIME:하이바네연맹','FILM:현기증','MANGA:nana'
]);
function editedWork(work,includeCatalog=false){
  const mediaType=correctedEditorialMedium(work)||work.media_type||work.mediaType||work.type;
  const year=Number(work.release_year||work.year);
  const names=[work.title,work.original_title,work.originalTitle].filter(Boolean).map(referenceKey);
  const matches=WORK_REFERENCES.filter(item=>(item.edited||includeCatalog) && item.editorialIntro && item.mediaType===mediaType &&
    [item.title,...(item.aliases||[])].some(name=>names.includes(referenceKey(name))) &&
    (item.year===year || (!year&&item.id===work.id) || ((!year || mediaType==='BOOK' || mediaType==='MANGA') &&
      referenceKey(item.creator)===referenceKey(work.creator))));
  return matches.find(item=>item.id===work.id)||(matches.length===1?matches[0]:null);
}
function approvedEditorialExamples(work){
  const own=editedWork(work);
  const examples=WORK_REFERENCES.filter(item=>item.reviewStatus==='approved-3' && item.mediaType===work.media_type &&
    item!==own && referenceKey(work.title)!==referenceKey(item.title));
  const start=stableHash(work.id+work.title)%Math.max(1,examples.length);
  const selected=Array.from({length:Math.min(2,examples.length)},(_,i)=>{
    const example=examples[(start+i)%examples.length];
    return example.approvedEditorialIntro||example.editorialIntro;
  });
  const previous=[...CURATED_EDITORIAL].filter(([key,line])=>APPROVED_THREE_STAR_KEYS.has(key) &&
    key.startsWith(work.media_type+':') && key!==work.media_type+':'+searchKey(work.title) &&
    line.length<=55 && !EDITORIAL_WEAK_ENDING.test(line));
  if(previous.length)selected.push(previous[start%previous.length][1]);
  return selected;
}
function editorialEdition(work){
  const edition=EDITORIAL_EDITIONS.get(work.id);
  return edition&&(edition.year||0)===Number(work.release_year||work.year||0)&&
    referenceKey(edition.title)===referenceKey(work.title)?edition:null;
}
function correctedEditorialMedium(work){
  const edition=editorialEdition(work);
  if(edition&&edition.mediaType!==edition.targetMediaType)return edition.targetMediaType;
  const year=Number(work.release_year||work.year);
  const key=referenceKey(work.title);
  return WORK_REFERENCES.find(item=>item.providerMediaType&&item.id===work.id&&
    item.year===year&&referenceKey(item.title)===key)?.mediaType||null;
}
function applyEditorialMedium(work){
  const mediaType=correctedEditorialMedium(work);
  return mediaType?{...work,mediaType}:work;
}
function curatedEditorial(work){
  const edition=editorialEdition(work);
  if(edition&&[edition.mediaType,edition.targetMediaType].includes(work.media_type||work.mediaType)){
    return edition.text;
  }
  const edited=editedWork(work);
  if(edited)return edited.editorialIntro;
  const reviewed=editedWork(work,true);
  const mediaType=String(work.media_type||work.mediaType||work.type||'').toUpperCase();
  for(const title of [work.title,work.original_title,work.originalTitle]){
    const found=CURATED_EDITORIAL.get(`${mediaType}:${searchKey(title)}`);
    if(!found)continue;
    if(reviewed||!WORK_REFERENCES.some(item=>item.mediaType===mediaType&&
      [item.title,...(item.aliases||[])].some(name=>referenceKey(name)===referenceKey(title))))return found;
  }
  return reviewed?.editorialIntro||null;
}
async function storedEditorial(work,env){
  if(!dbReady(env))return null;
  const params=new URLSearchParams({id:`eq.${work.id}`,select:'title,original_title,media_type,release_year,editorial_intro,catalog_status',
    catalog_status:'in.(verified,curated)',limit:'1'});
  try{
    const [row]=await supabase(env,`works?${params}`)||[];
    if(!row||!['verified','curated'].includes(row.catalog_status)||row.media_type!==work.media_type||
      row.release_year!==work.release_year)return null;
    const titles=[work.title,work.original_title].filter(Boolean).map(referenceKey);
    if(![row.title,row.original_title].filter(Boolean).some(title=>titles.includes(referenceKey(title))))return null;
    const text=row.editorial_intro?.trim();
    return text&&!isGenericEditorial(text)?text:null;
  }catch{return null;}
}
function koreanParticle(value,withBatchim,withoutBatchim){const last=[...String(value||'').trim()].at(-1),code=last?.charCodeAt(0)||0;return code>=0xAC00&&code<=0xD7A3?(code-0xAC00)%28?withBatchim:withoutBatchim:withoutBatchim}
function editorialLine(work,analysis){const curated=curatedEditorial(work);if(curated)return curated;const tags=(analysis?.tags||[]).map(item=>item.tag),set=new Set(tags);for(const[pair,line]of EDITORIAL_PAIRS)if(pair.every(tag=>set.has(tag)))return line;const a=EDITORIAL_PHRASES[tags[0]]||'마음속에 숨겨 둔 질문',b=EDITORIAL_PHRASES[tags[1]]||'무너지는 세계',aObject=`${a}${koreanParticle(a,'을','를')}`,aAnd=`${a}${koreanParticle(a,'과','와')}`,bObject=`${b}${koreanParticle(b,'을','를')}`,templates=[`${aObject} ${b}가 모습을 드러내는 순간까지 따라가는 작품.`,`${aAnd} ${bObject} 한 장면 안에서 충돌시키는 작품.`,`${aObject} 손에 쥔 채 ${b} 앞에서 마지막 선택을 기다리는 작품.`];return templates[stableHash(`${work.id}:${work.title}`)%templates.length]}
async function editorialIntro(request,env){let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}const work=normalizeWork(payload?.work||payload||{});if(!work.id||!work.title)return json({error:'소개할 작품 정보가 올바르지 않습니다.'},400);const analysis=analyzeTaste(work,'',5),curated=curatedEditorial(work)||await storedEditorial(work,env),controlText=curated||editorialLine(work,analysis);if(curated)return json({text:curated,controlText,tags:analysis.tags.slice(0,3).map(item=>item.tag),engine:'curated-editorial-v2',cost:'free'});const promoted=await aiEditorialDefaultEnabled(env);if(!promoted)return json({text:null,controlText,tags:analysis.tags.slice(0,3).map(item=>item.tag),engine:'metadata-editorial-v2',cost:'free',guardrails:{personalDataSent:false,qualityChecked:true,fallback:true,aiOutcome:'ab_gate_pending'}});const candidate=await localAiCandidate(work,env,localAiActor(request),controlText);return json({text:candidate?.intro||null,controlText,tags:(candidate?.tags?.length?candidate.tags:analysis.tags).slice(0,3).map(item=>item.tag),engine:candidate?.intro?'local-ai-editorial-v8':'metadata-editorial-v2',cost:candidate?.intro?'free-local':'free',guardrails:{personalDataSent:false,qualityChecked:true,fallback:!candidate?.intro,aiOutcome:candidate?.outcome||'not_attempted',promptVersion:EDITORIAL_PROMPT_VERSION,usageLimit:candidate?.usage||null}})}
