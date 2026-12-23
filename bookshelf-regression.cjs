'use strict';
// Usage: MONGOD_BIN=/path/to/mongod node bookshelf-regression.cjs
// Starts its own loopback-only mongod with an empty temporary database. No .env file,
// production URI, JWT, account or running service is used. Node 20+ (built-in fetch).
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {randomBytes} = require('node:crypto');
const {mkdtemp, mkdir, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {once} = require('node:events');
const {setTimeout:sleep} = require('node:timers/promises');
const {MongoClient,ObjectId} = require('mongoose').mongo;
async function port() {
  const s = net.createServer(); s.listen(0,'127.0.0.1'); await once(s,'listening');
  const p = s.address().port; await new Promise(resolve => s.close(resolve)); return p;
}
(async () => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'archive-shelf-isolated-'));
  const children=[]; let db; let groups=0;
  const check = s => {groups++; console.log(`  ✓ ${s}`);};
  function start(bin,args,env) {
    const child = spawn(bin,args,{cwd:tmp, env, stdio:['ignore','pipe','pipe']});
    const record = {child, log:'', error:null};
    for (const stream of [child.stdout,child.stderr]) stream.on('data',d => record.log=(record.log+d.toString()).slice(-8000));
    child.on('error',e=>{record.error=e}); children.push(record); return record;
  }
  async function ready(record, fn) {
    let last;
    for (let i=0; i<100; i++) {
      if(record.error) throw record.error;
      if(record.child.exitCode!==null) throw Error(`${record.child.exitCode}: ${record.log}`);
      try { await fn(); return; } catch(e) { last=e; await sleep(120); }
    }
    throw last;
  }
  try {
    const mPort=await port(), dbPath=path.join(tmp,'db'); await mkdir(dbPath);
    const mongoEnv = {PATH:process.env.PATH};
    const m=start(process.env.MONGOD_BIN || 'mongod',['--dbpath',dbPath,'--port',String(mPort),'--bind_ip','127.0.0.1','--nounixsocket','--quiet'],mongoEnv);
    const uri=`mongodb://127.0.0.1:${mPort}/bookshelf_regression`;
    await ready(m, async()=> {const c=new MongoClient(uri,{serverSelectionTimeoutMS:300});try {await c.connect();await c.db().command({ping:1});db=c;}catch(e){await c.close();throw e;}});
    const sPort=await port(), base=`http://127.0.0.1:${sPort}`;
    const s=start(process.execPath,[path.join(__dirname,'server.js')],{PATH:process.env.PATH,NODE_PATH:process.env.NODE_PATH||'',NODE_ENV:'test',MONGODB_URI:uri,PORT:String(sPort),JWT_SECRET:randomBytes(48).toString('hex')});
    await ready(s, async()=>{const r=await fetch(base+'/api/bookshelf');assert.equal(r.status,401);});
    async function http(method,route,token,body,status=200) {
      const headers = token ? {Authorization:`Bearer ${token}`} : {};
      if(body!==undefined)headers['Content-Type']='application/json';
      const res=await fetch(base+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
      const data=await res.json();assert.equal(res.status,status,method+' '+route+' '+JSON.stringify(data).slice(0,200));
      if(route.startsWith('/api/bookshelf')){assert.match(res.headers.get('cache-control')||'',/private, no-store/);assert.match(res.headers.get('vary')||'',/authorization/i);}
      return data;
    }
    const get=token=>http('GET','/api/bookshelf',token), put=(token,id,body,status)=>http('PUT','/api/bookshelf/'+id,token,body,status);
    const create=(name)=>http('POST','/api/auth/register',null,{username:name,email:`${name}@example.invalid`,password:'isolated-test-passphrase',sealAccepted:true});
    const alice=await create('shelf-alice'), bob=await create('shelf-bob'), A=alice.token, B=bob.token;
    const review=(id,score)=>({mediaType:'book',exhibitId:id,criteria:Array.from({length:11},()=>({score})),comment:'Local test',sealAccepted:true});
    await http('GET','/api/bookshelf',null,undefined,401);await put(null,'L001',{status:'read'},401);
    await put(null,'order',{revision:0,ids:[]},401);await http('GET','/api/bookshelf','invalid',undefined,401);
    assert.deepEqual(await get(A),{entries:[],revision:0});check('свежий аккаунт; три закрытых маршрута; no-store и Vary в том числе для 401');
    const signed=await http('POST','/api/reviews',A,review('L001',0));
    await http('POST','/api/reviews',B,review('L001',9));
    assert.deepEqual(await get(A),{entries:[],revision:0});check('существующая оценка сама по себе не помечает книгу прочитанной');
    let result=await put(A,'L001',{status:'read',title:'ignored',author:'ignored',revision:0});
    const first=result.entries[0];assert.equal(result.revision,1);assert.equal(first.score,0);assert.equal(first.title,'Моби Дик, или Белый Кит');assert.equal(first.author,'Герман Мелвилл');assert.equal(first.position,0);assert.ok(Date.parse(first.readAt));
    assert.deepEqual(Object.keys(first).sort(),['bookId','title','author','status','position','readAt','score'].sort());
    assert.deepEqual(await put(A,'L001',{status:'read'}),result);assert.deepEqual(await get(A),result);
    check('каталожные название/автор, отдельная личная оценка ноль, стабильные readAt/ревизия при повторе');
    result=await put(A,'L002',{status:'reading',revision:1});assert.equal(result.entries[1].position,-1);assert.equal(result.entries[1].readAt,null);assert.equal(result.entries[1].score,null);
    result=await put(A,'L002',{status:'read',revision:2});assert.equal(result.entries[1].position,1);assert.equal(result.entries[1].score,null);
    result=await put(A,'L003',{status:'want'});assert.equal(result.entries[2].status,'want');
    await put(A,'Ulocal',{status:'read'},400);await put(A,'L999',{status:'read'},404);
    await put(A,'Umine-1',{status:'read',title:'Мой личный сборник',author:'М.'});
    let state=await get(A);assert.equal(state.entries.length,4);assert.deepEqual(state.entries.filter(e=>e.status==='read').map(e=>e.bookId),['L001','L002','Umine-1']);
    assert.deepEqual(await get(B),{entries:[],revision:0});
    const pub=await http('GET','/api/profile/shelf-alice',null);assert.ok(!JSON.stringify(pub).includes('Мой личный сборник'));
    assert.ok(!JSON.stringify(await http('GET','/api/reviews/book/L001',null)).includes('Мой личный сборник'));
    check('независимые read/want/reading, личная книга, отсутствие её в чужой полке, публичном профиле и рецензиях');
    await put(A,'L004',{status:'read',note:'из личной тетради'},400);await put(A,'L004',{status:'read',score:110},400);
    await put(A,'Uaaa',{status:'read',title:'x'.repeat(161)},400);await put(A,'Uaaa',{status:'read',title:'x',author:'x'.repeat(121)},400);
    await put(A,'L004',{status:'rubbish'},400);await put(A,'L004',{status:'read',revision:-1},400);
    await put(A,'order',{revision:state.revision,ids:['L001','L001','Umine-1']},400);await put(A,'order',{revision:state.revision,ids:['L001','L002']},400);await put(A,'order',{ids:[]},400);
    assert.deepEqual(await get(A),state);check('валидация длины/набора полей, ревизии и полного списка; ошибочные записи не меняют библиотеку');
    const ids=['Umine-1','L002','L001'];state=await put(A,'order',{ids,revision:state.revision});
    assert.deepEqual(state.entries.filter(e=>e.status==='read').map(e=>[e.bookId,e.position]),ids.map((x,i)=>[x,i]));
    assert.deepEqual(await get(A),state);assert.deepEqual(await put(A,'order',{ids,revision:state.revision}),state);
    const conflict=await put(A,'order',{ids:ids.toReversed(),revision:0},409);assert.equal(conflict.revision,state.revision);
    assert.equal((await put(A,'L003',{status:'none',revision:0},409)).revision,state.revision);check('перестановка, сохранение после загрузки, идемпотентность и конфликт устаревшей версии');
    const concurrent=await Promise.all(['L004','L005'].map(async id=>{const r=await fetch(base+'/api/bookshelf/'+id,{method:'PUT',headers:{Authorization:'Bearer '+A,'Content-Type':'application/json'},body:JSON.stringify({status:'read',revision:state.revision})});return r.status}));
    assert.deepEqual(concurrent.toSorted(),[200,409]);
    await Promise.all(['L006','L007','L008'].map(id=>put(B,id,{status:'read'})));
    const bState=await get(B);assert.deepEqual(bState.entries.map(e=>e.bookId).toSorted(),['L006','L007','L008']);assert.equal(bState.revision,3);
    check('состязание двух вкладок при одной ревизии и три одновременных изменения новой библиотеки без потерь');
    await http('PUT','/api/reviews/'+signed._id,A,review('L001',10));assert.equal((await get(A)).entries.find(e=>e.bookId==='L001').score,110);
    await put(A,'L001',{status:'none'});assert.equal((await get(A)).entries.find(e=>e.bookId==='L001'),undefined);
    assert.equal((await http('GET','/api/profile/reviews?type=book',A)).find(r=>r.exhibitId==='L001').totalScore,110);
    await put(A,'L001',{status:'read'});await http('DELETE','/api/reviews/'+signed._id,A);assert.equal((await get(A)).entries.find(e=>e.bookId==='L001').score,null);
    result=await put(B,'L001',{status:'read'});assert.equal(result.entries.find(e=>e.bookId==='L001').score,99);
    check('текущая оценка после правки/удаления, отзыв не удаляется вместе с отметкой, отсутствует перенос оценки между аккаунтами');
    const col=db.db().collection(require('mongoose').pluralize()('PersonalBookshelf'));
    await col.updateOne({_id:new ObjectId(bob.user.id)},{$set:{entries:Array.from({length:1000},(_,i)=>({bookId:'Ucap'+i,status:'want',title:'Книга '+i})),revision:10}});
    await put(B,'L001',{status:'read',revision:10},400);
    result=await put(B,'Ucap10',{status:'none',revision:10});assert.equal(result.entries.length,999);assert.equal(result.revision,11);
    check('лимит 1000 книг, существующие записи можно убрать при заполненной библиотеке');
    console.log(`PASS: ${groups} isolated HTTP scenario groups, MongoDB ${((await db.db().admin().serverInfo()).version)}, production untouched.`);
  } finally {
    if(db)await db.close();
    for(const {child} of children.reverse()){if(child.pid && child.exitCode===null && child.signalCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit;}}
    await rm(tmp,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
