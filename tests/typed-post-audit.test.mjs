import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync('src/server/mode-policy-v130.js','utf8');
const ctx=vm.createContext({WORK_REFERENCES:[],editionKey:w=>[w.mediaType,w.year,w.title].join('|')});
vm.runInContext(source,ctx);const trusts=vm.runInContext('v130TrustsLegacy',ctx);
const unit=(t,y,k)=>({title:t,year:y,mediaType:k});
const other=unit('다른 작품',2011,'FILM');
test('QA-E: block unsupported legacy explanations in both directions but do not merge a book with its namesake film',()=>{
 for(const w of [unit('하녀',2022,'BOOK'),unit('보물섬',2025,'TV'),unit('스토커 : 페르소나',2019,'FILM'),unit('눈먼 자들의 도시',1995,'BOOK')]){
  for(const mode of ['story','mood','idea','visual','deep','discovery']){assert.equal(trusts(w,other,mode),false);assert.equal(trusts(other,w,mode),false);}
 }
 assert.equal(trusts(unit('하녀',1960,'FILM'),other,'story'),true);
 const t=unit('진격의 거인',2013,'ANIME'),m=unit('매트릭스',1999,'FILM');
 assert.equal(trusts(t,m,'discovery'),false);assert.equal(trusts(m,t,'discovery'),false);
});
test('QA-E: the live-action 2010 edition, not its anime namesake, inherits a qualified question about an entrusted wish',()=>{
 const inventory=JSON.parse(readFileSync('quality/reports/v130-edition-facets-inventory.json')).rows;
 const w=inventory.find(w=>w.title==='시간을 달리는 소녀'&&w.year===2010&&w.mediaType==='FILM');
 assert.equal(w.fields.idea.axis,'family-wish-and-duty');assert.match(w.fields.idea.text,/어머니.*소원/);assert.match(w.fields.idea.source.url,/jfdb\.jp\/en\/title\/2290/);
 const anim=inventory.find(w=>w.title==='시간을 달리는 소녀'&&w.year===2006&&w.mediaType==='ANIME');assert.notEqual(anim.fields.idea.axis,w.fields.idea.axis);
});
