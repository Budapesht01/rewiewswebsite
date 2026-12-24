'use strict';
// Run with Node 20+ and a local mongod: MONGOD_BIN=... node discovery-regression.cjs.
// Each integration pass starts its own loopback server and isolated Mongo, never production.
// When preloaded explicitly by the test child, replace ONLY this process's provider transport.
const assert=require('node:assert/strict');
const validCover='https://cdn-images.dzcdn.net/images/cover/468bab5326f2790c34900d51d3430439/250x250-000000-80-0-0.jpg';
const album=(i)=>({id:i,title:'Alba '+i,artist:{id:5,name:'Mira'},cover_medium:validCover,release_date:'1997-04-04',type:'album'});
const track=(i)=>({id:i,title:'Song '+i,artist:{name:'Mira'},album:album(99),duration:305,type:'track',preview:'NOT-FETCHED',track_token:'DO-NOT-EXPOSE'});
const book=(i)=>({key:'/works/OL'+i+'W',title:'Том '+i,author_name:['Книжник'],first_publish_year:2007,cover_i:123456});
async function fixture(url,init){
 const u=new URL(url),q=u.searchParams.get('q')||'';assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,undefined);assert.equal(init.headers.Cookie,undefined);
 let json;
 if(u.origin==='https://openlibrary.org'&&u.pathname==='/search.json'){
  const id=q.match(/^key:"\/works\/OL([1-9]\d*)W"$/)?.[1];
  const start=(Number(u.searchParams.get('page')||1)-1)*24;
  if(q==='"offline"')return new Response('temporarily down',{status:503});
  json=id?{numFound:id==='999'?0:1,docs:id==='999'?[]:[book(Number(id))]}:{numFound:10000,docs:Array.from({length:24},(_,i)=>book(1+start+i))};
 }else if(u.origin==='https://api.deezer.com'&&/^\/editorial\/\d+\/selection$/.test(u.pathname)){
  json={data:[{...album(37),genre_id:152},{...album(39),genre_id:129}]};
 }else if(u.origin==='https://api.deezer.com'&&/^\/artist\/\d+\/albums$/.test(u.pathname)){
  json={data:[album(12345)]};
 }else if(u.origin==='https://api.deezer.com'&&/^\/album\/\d+\/tracks$/.test(u.pathname)){
  json={data:[track(12346)]};
 }else if(u.origin==='https://api.deezer.com'&&/^\/(?:chart\/\d+\/(?:tracks|albums)|search\/(?:album|track))$/.test(u.pathname)){
  if(q==='offline')return new Response('',{status:429});
  const base=1+Number(u.searchParams.get('index')||0),n=Number(u.searchParams.get('limit'));
  json={data:Array.from({length:u.pathname.includes('/chart/')?23:n},(_,i)=>/tracks?$/.test(u.pathname)?track(base+i):album(base+i)),next:'IGNORED',total:n};
 }else if(u.origin==='https://api.deezer.com'&&/^\/(?:album|track)\/[1-9]\d*$/.test(u.pathname)){
  const [kind,n]=u.pathname.slice(1).split('/');json=n==='999'?{error:{code:800}}:(kind==='track'?track:album)(Number(n));
 } else throw Error('Forbidden provider route in test');
 return Response.json(json);
}
if(require.main!==module){
 globalThis.fetch=fixture; // ONLY if test preloaded in its isolated child; no product import uses this file.
}else{
 run().catch(e=>{console.error(e);process.exitCode=1;});
}
async function run(){
 const {createCatalog}=require('./discovery-catalog.cjs');
 let calls=[];const provider=createCatalog({request:(url,opts)=>{calls.push(url);return fixture(url,opts)},spacing:{music:0,books:0}});
 const chart=await provider.list('music',{genre:'rock',kind:'album'});assert.equal(chart.items.length,24);assert.equal(chart.hasMore,true);assert.equal(chart.items[0].genre,'Рок');assert.equal(chart.items[0].coverUrl,validCover);
 const hits=await provider.list('music',{q:'Radiohead',kind:'track',page:'2'});assert.equal(hits.items[0].id,'dz-t-25');assert(!JSON.stringify(hits).match(/NOT-FETCHED|DO-NOT-EXPOSE|preview|track_token/));assert(calls.at(-1).includes('index=24'));
 const copy=await provider.list('music',{q:'Radiohead',kind:'track',page:'2'});assert.equal(calls.length,3);assert.deepEqual(copy,hits);
 const more=await provider.list('music',{genre:'rock',kind:'album',page:'2'});assert.equal(more.pageLabel,'Дискография · Mira');assert.equal(more.items[0].id,'dz-a-12345');assert.equal(more.hasMore,false);
 const last=await provider.list('music',{genre:'rock',kind:'track',page:'2'});assert.equal(last.hasMore,true);assert.match(last.pageLabel,/Треки альбома/);assert.equal(last.items[0].id,'dz-t-12346');
 await provider.list('books',{genre:'sci-fi',q:'978-0-7432-7356-5'});assert.equal(new URL(calls.at(-1)).searchParams.get('isbn'),'9780743273565');assert.equal(new URL(calls.at(-1)).searchParams.get('subject'),'science fiction');
 assert.equal((await provider.get('books','OL177W')).author,'Книжник');assert.equal((await provider.get('music','dz-t-177')).albumTitle,'Alba 99');
 const old=calls.length;await Promise.all([provider.list('books',{q:'Пушкин'}),provider.list('books',{q:'Пушкин'}),provider.list('books',{q:'Пушкин'})]);assert.equal(calls.length,old+1);
 for(const params of [{page:'-2'},{q:'a'.repeat(161)},{genre:'bad'},{q:['a']},{any:'url'},{page:'1001'}])
  await assert.rejects(provider.list('books',params),e=>e.code===400);
 await assert.rejects(provider.list('books',{q:'9780743273561'}),e=>e.code===400);
 await assert.rejects(provider.get('music','dz-a-999'),e=>e.code===404);await assert.rejects(provider.get('books','OL999W'),e=>e.code===404);
 await assert.rejects(provider.list('books',{q:'offline'}),e=>e.code===503);await assert.rejects(provider.list('music',{q:'offline',kind:'track'}),e=>e.code===429);
 const dirty=createCatalog({request:async()=>Response.json({data:[{...album(9),cover_medium:'https://example.invalid/anything',preview:'hidden'}]})});
 assert.equal((await dirty.list('music',{})).items[0].coverUrl,null);
 const oversized=createCatalog({request:async()=>new Response(' '.repeat(1300001),{headers:{'content-type':'application/json'}})});
 await assert.rejects(oversized.list('books',{}),e=>e.code===503);
 console.log('PASS provider: genre pages, pagination, metadata filtering, safe cover, ISBN, details, cache/dedup, invalid params, typed errors, size cap.');
 const {spawn}=require('node:child_process'),{randomBytes}=require('node:crypto'),{mkdtemp,mkdir,rm}=require('node:fs/promises'),{tmpdir}=require('node:os'),path=require('node:path'),net=require('node:net'),{once}=require('node:events'),{setTimeout:sleep}=require('node:timers/promises'),{MongoClient}=require('mongoose').mongo;
 async function port(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
 const dir=await mkdtemp(path.join(tmpdir(),'archive-catalog-regression-')),children=[];
 const launch=(binary,args,env)=>{const c=spawn(binary,args,{cwd:dir,env,stdio:['ignore','pipe','pipe']});children.push(c);c.log='';for(const s of [c.stdout,c.stderr])s.on('data',d=>c.log=(c.log+d.toString()).slice(-4000));c.on('error',e=>c.err=e);return c;};
 async function ready(c,fn){let last;for(let i=0;i<80;i++){if(c.err||c.exitCode!==null)throw c.err||Error(c.log);try{return await fn();}catch(e){last=e;await sleep(130);}}throw last;}
 try{
  const dbport=await port(),dbdir=path.join(dir,'mongo');await mkdir(dbdir);const uri='mongodb://127.0.0.1:'+dbport+'/discovery_test';
  const mg=launch(process.env.MONGOD_BIN||'mongod',['--dbpath',dbdir,'--port',String(dbport),'--bind_ip','127.0.0.1','--nounixsocket','--quiet'],{PATH:process.env.PATH});
  await ready(mg,async()=>{const c=new MongoClient(uri,{serverSelectionTimeoutMS:200});try{await c.connect();await c.db().command({ping:1});}finally{await c.close();}});
  const appport=await port(),base='http://127.0.0.1:'+appport;
  const env={PATH:process.env.PATH,NODE_PATH:process.env.NODE_PATH||'',NODE_ENV:'test',MONGODB_URI:uri,PORT:String(appport),JWT_SECRET:randomBytes(32).toString('hex')};
  const server=()=>launch(process.execPath,['-r',__filename,path.join(__dirname,'server.js')],env);let s=server();
  await ready(s,async()=>assert.equal((await fetch(base+'/api/bookshelf')).status,401));
  const call=async(method,url,token,body,status=200)=>{
   const r=await fetch(base+url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   const data=await r.json();assert.equal(r.status,status,url+' '+JSON.stringify(data).slice(0,200));
   if(/^\/api\/(vinyl-collection|bookshelf)/.test(url))assert.match(r.headers.get('cache-control'),/no-store/);
   return data;
  };
  const make=async(n)=>(await call('POST','/api/auth/register',null,{username:n,email:n+'@example.invalid',password:'isolated-test-passphrase',sealAccepted:true})).token;
  const [a,b]=await Promise.all([make('cata-a'),make('cata-b')]);
  const m=await call('GET','/api/catalog/music?q=Mira&kind=track'),v=m.items[0],bk=(await call('GET','/api/catalog/books?q=Книжник')).items[0];
  const review=(mediaType,item)=>call('POST','/api/reviews',a,{mediaType,exhibitId:item.id,criteria:Array.from({length:11},()=>({score:8})),comment:'QA',sealAccepted:true});
  await review('music',v);await review('book',bk);
  const markL=(token,id,revision,status='listened')=>call('PUT','/api/vinyl-collection/'+id,token,{revision,status});
  const markB=(token,id,revision,status='read')=>call('PUT','/api/bookshelf/'+id,token,{revision,status,title:'NOT TRUSTED',author:'NOT TRUSTED'});
  const vinyl=(await markL(a,v.id,0)).entries[0],bookShelf=(await markB(a,bk.id,0)).entries[0];
  assert.equal(vinyl.artist,'Mira');assert.equal(vinyl.score,88);assert.equal(vinyl.coverUrl,validCover);
  assert.equal(bookShelf.title,bk.title);assert.equal(bookShelf.score,88);assert.equal(bookShelf.coverId,123456);
  await markL(a,'donuts',1);await markB(a,'L001',1);
  assert.deepEqual((await call('PUT','/api/vinyl-collection/order',a,{revision:2,ids:['donuts',v.id]})).entries.map(x=>x.albumId),['donuts',v.id]);
  assert.deepEqual((await call('PUT','/api/bookshelf/order',a,{revision:2,ids:['L001',bk.id]})).entries.map(x=>x.bookId),['L001',bk.id]);
  assert.equal((await call('GET','/api/vinyl-collection',b)).entries.length,0);assert.equal((await call('GET','/api/bookshelf',b)).entries.length,0);
  assert.equal((await call('GET','/api/reviews/music/'+v.id,b))[0].isOwn,false);assert.equal((await call('GET','/api/reviews/book/'+bk.id,b))[0].isOwn,false);
  const exited=once(s,'exit');s.kill('SIGTERM');await exited;s=server();await ready(s,async()=>assert.equal((await fetch(base+'/api/bookshelf')).status,401));
  assert.equal((await call('GET','/api/profile/reviews?type=music',a))[0].title,v.title);
  assert.equal((await call('GET','/api/profile/reviews?type=book',a))[0].title,bk.title);
  assert.equal((await call('GET','/api/vinyl-collection',a)).entries[1].artist,'Mira');
  assert.equal((await call('GET','/api/bookshelf',a)).entries[1].author,'Книжник');
  await markL(a,v.id,3,'none');await markB(a,bk.id,3,'none');
  assert.equal((await call('GET','/api/reviews/book/'+bk.id,a)).length,1);assert.equal((await call('GET','/api/reviews/music/'+v.id,a)).length,1);
  await call('PUT','/api/vinyl-collection/dz-t-999',a,{revision:4,status:'listened'},404);
  await call('PUT','/api/bookshelf/OL999W',a,{revision:4,status:'read'},404);
  console.log('PASS isolated Mongo HTTP: both providers, dynamic album/track/work IDs, signature review, 88/110, shelves, 2-account privacy, reorder with legacy, restart, review preservation, invalid IDs.');
 }finally{for(const child of children.reverse()){if(child.pid&&child.exitCode===null&&child.signalCode===null){const x=once(child,'exit');child.kill('SIGTERM');await x;}}await rm(dir,{recursive:true,force:true});}
}
