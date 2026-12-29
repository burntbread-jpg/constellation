import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const nav=fs.readFileSync(new URL('../src/client/navigation.js',import.meta.url),'utf8');
const prod=fs.readFileSync(new URL('../dist/client/app.js',import.meta.url),'utf8');
const policy=nav.slice(nav.indexOf('const homeEditions='),nav.indexOf('async function restoreWorkLocation'));
assert.ok(prod.includes(policy),'shipping client uses this opening policy');
const catalog=JSON.parse(fs.readFileSync(new URL('../dist/client/search-catalog.json',import.meta.url)));
const full=JSON.parse(fs.readFileSync(new URL('../dist/client/work-reference.json',import.meta.url)));
const excluded=new Set(JSON.parse(fs.readFileSync(new URL('../src/server/catalog-exclusions.json',import.meta.url))).map(r=>r.id));
const key=w=>[w.mediaType,w.year,w.title].join('|');
function fixture(hidden=[],saved=[]){
 const c=vm.createContext({cardMedia:w=>w.mediaType||w.type,cardKey:t=>t,hiddenTitles:new Set(hidden),alreadyArchived:w=>saved.includes(w.title)});
 return vm.runInContext(policy+';({keys:[...homeEditions],choose:chooseHomeEdition})',c);
}
test('real CO workers provide a checked first card and 3 different candidates for every approved, public poster edition',async()=>{
 const {keys}=fixture();assert.equal(new Set(keys).size,19);
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try{
 for(const k of keys){const rows=catalog.filter(w=>key(w)===k);assert.equal(rows.length,1,k);
 const [w]=rows;const confirmed=full.filter(r=>key(r)===k&&r.posterUrl===w.posterUrl&&r.creator===w.creator);
 assert.ok(confirmed.some(r=>!r.directOnly&&!r.searchOnly&&!r.adult&&r.catalogStatus!=='quarantined'&&!excluded.has(r.id)&&!excluded.has(r.providerId)),k);
 const t=v=>String(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const word=[w.title,w.originalTitle].filter(Boolean).map(t).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];
 const id=w.title==='신세기 에반게리온'?'evangelion':w.id||['catalog',w.mediaType.toLowerCase(),word,['BOOK','MANGA'].includes(w.mediaType)?'series':w.year].join(':');
 const res=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'x-taste-check':'1','cf-connecting-ip':'home-'+keys.indexOf(k),'content-type':'application/json'},body:JSON.stringify({work:{...w,id},mode:'deep',scope:'featured',recent:[],shown:[],exposed:[],previousReasons:[],priorModes:[]})}),{});
 assert.equal(res.status,200,k);const {items}=await res.json();assert.equal(items.length,3,k);assert.equal(new Set(items.map(x=>x.id)).size,3,k);assert.equal(items[0].reasonEvidence?.status,'source-checked',k);
 }}finally{globalThis.fetch=original}
});
test('balanced draws; restore prior edition before random; avoid repeat, hidden, saved and ineligible editions',()=>{
 const {choose,keys}=fixture();const dist={};let x=20261229;const next=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/2**32);
 for(let i=0;i<10000;i++){const w=choose(catalog,null,null,null,next);dist[w.mediaType]=(dist[w.mediaType]||0)+1}
 assert.deepEqual(Object.keys(dist).sort(),['ANIME','BOOK','FILM','MANGA']);for(const n of Object.values(dist))assert.ok(n>2200&&n<2800);
 for(const k of keys){assert.equal(key(choose(catalog,k,null,null)),k);assert.equal(key(choose(catalog,null,k,null)),k);for(let i=0;i<20;i++)assert.notEqual(key(choose(catalog,null,null,k,next)),k)}
 const [a,b]=keys;assert.equal(key(choose(catalog,a,b,null)),a);
 assert.notEqual(key(fixture([a.split('|')[2]]).choose(catalog,a,a,null)),a);
 const only=catalog.filter(w=>keys.includes(key(w))).slice(0,1);assert.ok(only.length);
 for(const attr of ['adult','directOnly','searchOnly'])assert.equal(choose(only.map(w=>({...w,[attr]:true})),null,null,null),null);
 assert.equal(choose(only.map(w=>({...w,catalogStatus:'quarantined'})),null,null,null),null);
 const saved=fixture([],keys.slice(0,-1).map(k=>k.split('|')[2]));assert.equal(key(saved.choose(catalog,null,null,null)),keys.at(-1));
});
