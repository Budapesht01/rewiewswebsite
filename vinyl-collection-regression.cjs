'use strict';
// Usage: MONGOD_BIN=/path/to/mongod node vinyl-collection-regression.cjs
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
  const tmp = await mkdtemp(path.join(tmpdir(), 'archive-vinyl-isolated-'));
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
    const uri=`mongodb://127.0.0.1:${mPort}/vinyl_regression`;
    await ready(m, async()=> {const c=new MongoClient(uri,{serverSelectionTimeoutMS:300});try {await c.connect();await c.db().command({ping:1});db=c;}catch(e){await c.close();throw e;}});
    const sPort=await port(), base=`http://127.0.0.1:${sPort}`;
    const s=start(process.execPath,[path.join(__dirname,'server.js')],{PATH:process.env.PATH,NODE_PATH:process.env.NODE_PATH||'',NODE_ENV:'test',MONGODB_URI:uri,PORT:String(sPort),JWT_SECRET:randomBytes(48).toString('hex')});
    await ready(s, async()=>{const r=await fetch(base+'/api/vinyl-collection');assert.equal(r.status,401);});
    async function http(method,route,token,body,status=200) {
      const headers = token ? {Authorization:`Bearer ${token}`} : {};
      if(body!==undefined)headers['Content-Type']='application/json';
      const res=await fetch(base+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
      const data=await res.json();assert.equal(res.status,status,method+' '+route+' '+JSON.stringify(data).slice(0,200));
      if(route.startsWith('/api/vinyl-collection')){assert.match(res.headers.get('cache-control')||'',/private, no-store/);assert.match(res.headers.get('vary')||'',/authorization/i);}
      return data;
    }
    const api='/api/vinyl-collection', get=t=>http('GET',api,t), put=(t,id,b,s)=>http('PUT',api+'/'+id,t,b,s);
    const create=name=>http('POST','/api/auth/register',null,{username:name,email:name+'@example.invalid',password:'isolated-test-passphrase',sealAccepted:true});
    const alice=await create('vinyl-alice'), bob=await create('vinyl-bob'), A=alice.token, B=bob.token;
    const review=(id,score)=>({mediaType:'music',exhibitId:id,criteria:Array.from({length:11},()=>({score})),comment:'Local test',sealAccepted:true});
    await http('GET',api,null,undefined,401);await put(null,'donuts',{status:'listened',revision:0},401);await put(null,'order',{ids:[],revision:0},401);
    await http('GET',api,'invalid',undefined,401);assert.deepEqual(await get(A),{entries:[],revision:0});
    check('fresh and existing accounts, private/no-store/Vary on all protected endpoints');
    const signed=await http('POST','/api/reviews',A,review('donuts',0)); await http('POST','/api/reviews',B,review('donuts',9));
    assert.deepEqual(await get(A),{entries:[],revision:0});check('signed rating alone changes neither mark nor collection revision');
    let t=await put(A,'donuts',{status:'listened',revision:0});assert.equal(t.revision,1);const original=t.entries[0];
    assert.deepEqual(Object.keys(original).sort(),['albumId','artist','listenedAt','position','score','status','title'].sort());
    assert.equal(original.artist,'J Dilla');assert.equal(original.title,'Donuts');assert.equal(original.position,0);assert.equal(original.score,0);
    assert.ok(Number.isFinite(Date.parse(original.listenedAt)));assert.deepEqual(await put(A,'donuts',{status:'listened',revision:1}),t);
    assert.deepEqual(await get(A),t);check('canonical credits and actual zero score; idempotent mark preserves listenedAt');
    t=await put(A,'black-sands',{status:'want',revision:1}); assert.equal(t.entries[1].position,-1);assert.equal(t.entries[1].listenedAt,null);
    t=await put(A,'black-sands',{status:'listening',revision:2});assert.equal(t.entries[1].status,'listening');assert.equal(t.entries[1].score,null);
    t=await put(A,'black-sands',{status:'listened',revision:3});assert.equal(t.entries[1].position,1);
    t=await put(A,'esja',{status:'want',revision:4});assert.equal(t.entries[2].status,'want');
    const ordered=['black-sands','donuts'];t=await put(A,'order',{ids:ordered,revision:5});
    assert.deepEqual(t.entries.map(e=>[e.albumId,e.position]),[['black-sands',0],['donuts',1],['esja',-1]]);
    assert.equal(t.entries[1].listenedAt,original.listenedAt);assert.deepEqual(await put(A,'order',{ids:ordered,revision:6}),t);
    const session2=await http('POST','/api/auth/login',null,{email:'vinyl-alice@example.invalid',password:'isolated-test-passphrase'});
    assert.deepEqual(await get(session2.token),t);assert.deepEqual(await get(B),{entries:[],revision:0});check('all four statuses, order/timestamp preserved across login, separate accounts');
    assert.equal((await put(A,'order',{ids:ordered,revision:1},409)).revision,6);
    assert.equal((await put(A,'esja',{status:'none',revision:0},409)).revision,6);
    await put(A,'esja',{status:'none'},400);await put(A,'esja',{status:'none',revision:-1},400);
    await put(A,'esja',{status:'invalid',revision:6},400);await put(A,'esja',{status:'listened',revision:6,score:110},400);
    await put(A,'unknown',{status:'listened',revision:6},404);
    for(const ids of [[...ordered,'esja'],[ordered[0]],['donuts','donuts'],[...Array(11).fill('crush')]])await put(A,'order',{revision:6,ids},400);
    assert.deepEqual(await get(A),t);check('strict fields, stale writes and partial / duplicate / oversized order do not alter data');
    const mark=(albumId,revision,status='listened')=>fetch(base+api+'/'+albumId,{method:'PUT',headers:{Authorization:'Bearer '+A,'Content-Type':'application/json'},body:JSON.stringify({revision,status})});
    const concurrent=await Promise.all(['crush','shadow-work'].map(id=>mark(id,6)));assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
    const conflictBody=await concurrent.find(r=>r.status===409).json();assert.equal(conflictBody.revision,7);
    check('one revision, two devices: exactly one commit, loser receives current revision');
    await http('PUT','/api/reviews/'+signed._id,A,review('donuts',10));assert.equal((await get(A)).entries.find(e=>e.albumId==='donuts').score,110);
    await put(A,'donuts',{status:'none',revision:7});assert.equal((await http('GET','/api/profile/reviews?type=music',A)).find(r=>r.exhibitId==='donuts').totalScore,110);
    t=await put(A,'donuts',{status:'listened',revision:8});assert.ok(t.entries.find(e=>e.albumId==='donuts').listenedAt>original.listenedAt);
    await http('DELETE','/api/reviews/'+signed._id,A);assert.equal((await get(A)).entries.find(e=>e.albumId==='donuts').score,null);
    t=await put(B,'donuts',{status:'listened',revision:0});assert.equal(t.entries[0].score,99);check('editing/deleting reviews refreshes live score, removal preserves review, zero vs unrated');
    const pub=await http('GET','/api/profile/vinyl-alice',null);assert.ok(!JSON.stringify(pub).includes('vinylCollection')&&!JSON.stringify(pub).includes('black-sands'));
    assert.ok(!JSON.stringify(await http('GET','/api/auth/me',A)).includes('vinylCollection'));
    const userDoc=await db.db().collection('users').findOne({_id:new ObjectId(alice.user.id)},{projection:{vinylCollection:1}});
    assert.deepEqual(userDoc.vinylCollection.entries.map(e=>Object.keys(e).sort().join(',')).filter(s=>s!=='albumId,listenedAt,status'),[]);
    check('no private collection leak to profiles; database has only mark/order/time, no scores/artwork/copies');
    const publicTitles=require('./vinyl-collection.cjs').musicTitles;
    assert.equal(publicTitles.size,10);
    for(const [albumId,title] of publicTitles){const before=await get(B);const out=await put(B,albumId,{revision:before.revision,status:'listened'});assert.equal(out.entries.find(e=>e.albumId===albumId).title,title);}
    assert.equal((await get(B)).entries.length,10);
    for(const albumId of publicTitles.keys()){const before=await get(B);await put(B,albumId,{revision:before.revision,status:'none'});}
    assert.deepEqual((await get(B)).entries,[]);check('entire 10-album music catalogue can be collected and removed');
    await db.db().collection('users').deleteOne({_id:new ObjectId(alice.user.id)});
    await http('GET',api,A,undefined,401);await put(A,'esja',{revision:9,status:'listened'},401);
    assert.equal(await db.db().collection('users').countDocuments({_id:new ObjectId(alice.user.id)}),0);check('deleting owner removes embedded collection; old token does not restore it');
    console.log(`PASS: ${groups} isolated HTTP scenario groups, MongoDB ${((await db.db().admin().serverInfo()).version)}, production untouched.`);
  } finally {
    if(db)await db.close();
    for(const {child} of children.reverse()){if(child.pid && child.exitCode===null && child.signalCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit;}}
    await rm(tmp,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
