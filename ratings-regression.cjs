'use strict';
// Run with node ratings-regression.cjs after installing the project's dependencies.
// Exercises the real HTTP app and Mongoose schemas with an isolated, in-memory review store.
// No production database, account token, or remote request is used.
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { archiveSeal } = require('./museum-signing.cjs');
const localOwners = ['000000000000000000000001', '000000000000000000000002'];
process.env.PORT = '0';
process.env.JWT_SECRET = 'local-ratings-fixture-not-a-production-key';
mongoose.connect = async () => {};
const makeServer = http.createServer;
let listener;
http.createServer = (...args) => (listener = makeServer(...args));
try { require('./server.js'); } finally { http.createServer = makeServer; }
const Review = mongoose.model('Review');
const docs = [];
let saves = 0;
const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => String(doc[k]) === String(v));
Review.init = async () => {};
Review.find = filter => ({ sort: async () => docs.filter(d => matches(d, filter)) });
Review.findOne = async filter => docs.find(d => matches(d, filter));
Review.findOneAndDelete = async filter => {
  const idx = docs.findIndex(d => matches(d, filter));
  return idx === -1 ? null : docs.splice(idx, 1)[0];
};
function fixture(data) {
  const doc = new Review(data);
  doc.save = async () => { await doc.validate(); saves++; return doc; };
  docs.push(doc);
  return doc;
}
Review.create = async data => {
  const doc = fixture(data);
  await doc.validate();
  return doc;
};
const tokens = localOwners.map(id => jwt.sign({id, username:'Локальный куратор'}, process.env.JWT_SECRET));
const data = {
  music: {
    id:'kiasmos', otherId:'pastel-blues',
    keys:'composition craft sound arrangement rhythm timbre atmosphere character echo resonance impression'.split(' '),
    old:['Звук', 'Исполнение', 'Цельность альбома']
  },
  book: {
    id:'L001', otherId:'L002',
    keys:'language structure depth voice development detail rhythm atmosphere originality impact impression'.split(' '),
    old:['Язык', 'Композиция', 'Послевкусие']
  }
};
const weights = [1.3,1.3,1.2,1.1,1.1,1,1,1,1,1,0];
const criteria = values => values.map(score => ({score}));
async function run(){
  if(!listener.listening) await new Promise(resolve => listener.once('listening',resolve));
  const origin = 'http://127.0.0.1:' + listener.address().port;
  const call = async (url, method = 'GET', body, token) => {
    const res = await fetch(origin+url,{method,headers:{'Content-Type':'application/json',...(token ? {Authorization:'Bearer '+token}: {})},body:body === undefined ? undefined : JSON.stringify(body)});
    return { status:res.status, body:await res.json(), cache:res.headers.get('cache-control') };
  };
  for (const [type, spec] of Object.entries(data)) {
    const current = (await call('/api/criteria/'+type)).body;
    assert.deepEqual(current.map(c=>c.key),spec.keys);
    assert.deepEqual(current.map(c=>c.multiplier),weights);
    assert.deepEqual(current.filter(c=>c.independent).map(c=>c.name),['Общее впечатление']);
    assert.equal(new Set(current.map(c=>c.name)).size,11);
    assert.ok(spec.old.every(name=>current.some(c=>c.name === name)));
    const legacy = fixture({userId:localOwners[0],username:'Первый автор',exhibitId:spec.id,mediaType:type,
      createdAt:new Date('2025-01-02T03:04:05.000Z'),comment:'Запись из архива.',
      criteria:spec.old.map((name,i)=>({name,multiplier:[40,35,25][i],score:[10,8,4][i]})),
      totalScore:85.8, signatureData:archiveSeal(localOwners[0])});
    const oldList = '/api/reviews/'+type+'/'+spec.id;
    const oldEndpoint = '/api/reviews/'+legacy._id;
    const oldResult = (await call(oldList)).body[0];
    assert.equal(oldResult.totalScore,85.8);
    assert.equal(oldResult.signatureData,legacy.signatureData);
    assert.equal(oldResult.createdAt,'2025-01-02T03:04:05.000Z');
    assert.equal(oldResult.isOwn,false);
    assert.deepEqual(oldResult.criteria,spec.old.map((name,i)=>({name,multiplier:[40,35,25][i],score:[10,8,4][i]})));
    assert.equal((await call('/api/profile/reviews?type='+type, 'GET', undefined, tokens[0])).body[0].isOwn,true);
    const fresh = {mediaType:type,exhibitId:spec.otherId,criteria:criteria([10,8,4,0,9,1,0.5,2,7,10,5]),comment:'  Новый отзыв  ',sealAccepted:true};
    const saveCountBefore = saves;
    let stale = await call(oldEndpoint,'PUT',{...fresh,criteria:criteria([10,8,4])},tokens[0]);
    assert.equal(stale.status,400); assert.match(stale.body.error,/Обновите страницу/);
    stale = await call('/api/reviews','POST',{...fresh,criteria:criteria([10,8,4])},tokens[0]);
    assert.equal(stale.status,400); assert.match(stale.body.error,/Обновите страницу/);
    for(const bad of [{sealAccepted:false}, {criteria:fresh.criteria.slice(0,10)}, {criteria:[...fresh.criteria.slice(0,10),{score:0.25}]}]){
      assert.equal((await call('/api/reviews','POST',{...fresh,...bad},tokens[0])).status,400);
      assert.equal((await call(oldEndpoint,'PUT',{...fresh,...bad},tokens[0])).status,400);
    }
    assert.equal((await call(oldEndpoint,'PUT',fresh,tokens[1])).status,404);
    assert.deepEqual((await call(oldList)).body[0],oldResult);
    assert.equal(saves,saveCountBefore);
    assert.equal((await call('/api/reviews','POST',fresh)).status,401);
    const posted = await call('/api/reviews','POST',fresh,tokens[0]);
    assert.equal(posted.status,200);
    assert.equal(posted.body.totalScore,58.6); // 13+10.4+4.8+0+9.9+1+0.5+2+7+10.
    assert.equal(posted.body.comment,'Новый отзыв');
    assert.equal(posted.body.signatureData,archiveSeal(localOwners[0]));
    assert.deepEqual(posted.body.criteria,current.map((c,i)=>({name:c.name,multiplier:c.multiplier,score:fresh.criteria[i].score})));
    const list = '/api/reviews/'+type+'/'+spec.otherId;
    const get = await call(list,'GET',undefined,tokens[0]);
    assert.equal(get.cache,'private, no-store');assert.equal(get.body[0].isOwn,true);
    assert.deepEqual(get.body[0],posted.body);
    assert.equal((await call('/api/reviews','POST',fresh,tokens[0])).status,409);
    const endpoint = '/api/reviews/'+posted.body._id;
    const revised = {...fresh,criteria:[...fresh.criteria.slice(0,10),{score:10}]};
    const independent = await call(endpoint,'PUT',revised,tokens[0]);
    assert.equal(independent.body.totalScore,posted.body.totalScore);
    assert.equal(independent.body.criteria[10].score,10);
    // Client names and weights have no authority over the official rating.
    const allTen = {...fresh,criteria:Array.from({length:11},()=>({score:10,multiplier:0,name:'Черновик'}))};
    const upgraded = (await call(oldEndpoint,'PUT',allTen,tokens[0])).body;
    assert.equal(upgraded._id,oldResult._id); assert.equal(upgraded.signatureData,oldResult.signatureData);
    assert.equal(upgraded.createdAt,oldResult.createdAt); assert.equal(upgraded.totalScore,110);
    assert.deepEqual(upgraded.criteria.map(c=>c.name),current.map(c=>c.name));
    assert.deepEqual((await call(oldList,'GET',undefined,tokens[0])).body[0],upgraded);
    const zero = await call(endpoint,'PUT',{...fresh,criteria:criteria([...Array(10).fill(0),10])},tokens[0]);
    assert.equal(zero.body.totalScore,0);
    assert.equal((await call(endpoint,'DELETE',undefined,tokens[0])).status,200);
    assert.deepEqual((await call(list)).body,[]);
    console.log('PASS '+type+': full rubric, signed CRUD, independent score, immutable legacy read and explicit upgrade');
  }
  for(const type of ['movie','tv','game']){
    const c = (await call('/api/criteria/'+type)).body;
    assert.equal(c.length,11);assert.equal(c.at(-1).independent,true);
    const r=await call('/api/reviews','POST',{mediaType:type,tmdbId:71,criteria:criteria(Array(11).fill(8)),sealAccepted:true},tokens[0]);
    assert.equal(r.status,200);assert.equal(r.body.totalScore,88);
  }
  console.log('PASS movie, TV, game: existing eleven-row forms and totals unchanged');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{listener.closeAllConnections();listener.close();});
