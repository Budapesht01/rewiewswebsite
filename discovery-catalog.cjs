'use strict';
// Museum discovery, not a crawler. Only public, user-requested bibliographic or
// discographic metadata is read. No user IDs, cookies or headers reach the providers.
// https://openlibrary.org/dev/docs/api/search ; https://developers.deezer.com/api
// Node 18+ WHATWG fetch; the decoder caps decompressed bytes while streaming.
const transport = (...args)=>globalThis.fetch(...args);
const {isISBN}=require('./book-editions.cjs');
const rows=24, maxPage=1000;
const BOOK={
 all:['Все',''],fiction:['Художественная','fiction'],fantasy:['Фэнтези','fantasy'], 'sci-fi':['Фантастика','science fiction'],
 mystery:['Детектив','mystery'],romance:['Романтика','romance'],horror:['Ужасы','horror'],history:['История','history'],
 biography:['Биографии','biography'],poetry:['Поэзия','poetry'],adventure:['Приключения','adventure'],nonfiction:['Нон-фикшн','nonfiction'],children:['Детское','children\'s literature']
};
const MUSIC={
 all:['Все',0],pop:['Поп',132],rock:['Рок',152],rap:['Хип-хоп',116],electronic:['Электроника',106],jazz:['Джаз',129],
 classical:['Классика',98],alternative:['Альтернатива',85],folk:['Фолк',466],metal:['Метал',464],
 soul:['Соул и фанк',169],reggae:['Регги',144],blues:['Блюз',153],latin:['Латино',197]
};
const genres=type=>Object.entries(type==='books'?BOOK:MUSIC).map(([id,[label]])=>({id,label}));
const bookId=id=>typeof id==='string' && /^OL[1-9]\d{0,13}W$/.test(id);
const musicId=id=>typeof id==='string' && /^dz-[at]-[1-9]\d{0,14}$/.test(id);
const clean=(s,len)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,len):'';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const safeYear=y=>Number.isInteger(y)&&y>=1&&y<=3000?y:null;
const fail=(code,message)=>Object.assign(new Error(message),{client:true,code,status:code});
const missing=()=>fail(404,'Запись не найдена в каталоге.');
const busy=()=>fail(429,'Каталог занят. Попробуйте чуть позже.');
const offline=()=>fail(503,'Внешний каталог временно не отвечает. Повторите поиск позже.');
const pathOrigin={books:'https://openlibrary.org',music:'https://api.deezer.com'};
const olFields='key,title,author_name,first_publish_year,cover_i';
function olRecord(v){
 const id=typeof v?.key==='string'?v.key.replace(/^\/works\//,''):'';
 const title=clean(v?.title,160);
 if(!bookId(id)||!title)return null;
 return {id,kind:'book',title,author:clean((Array.isArray(v.author_name)?v.author_name:[]).slice(0,5).filter(x=>typeof x==='string').join(', '),120),
  year:safeYear(v.first_publish_year),coverId:positive(v.cover_i)?v.cover_i:null,source:pathOrigin.books+'/works/'+id};
}
// Accept artwork only in the provider's dedicated JPEG cover directory. Public
// image URLs, not upstream redirects or raw track/album objects, leave the server.
function artwork(v){
 for(const s of [v?.cover_big,v?.cover_medium,v?.cover_small]){
  if(typeof s==='string'&&s.length<320&&/^https:\/\/(?:cdn-images\.dzcdn\.net|e-cdns-images\.dzcdn\.net)\/images\/cover\/[a-f0-9]{32}\/(?:56x56|250x250|500x500|1000x1000)-[a-fA-F0-9]{6}-\d{1,3}-[0-9]-[0-9]\.jpg$/.test(s) && !s.includes('/00000000000000000000000000000000/'))return s;
 }
 return null;
}
function dzRecord(v,kind,genre='all'){
 if(!positive(v?.id)||v.id>999999999999999||v.type!==kind)return null;
 const title=clean(v.title,160),artist=clean(v.artist?.name,120);
 if(!title||!artist)return null;
 const album=kind==='album'?v:v.album, genreLabel=Object.values(MUSIC).find(([,id])=>id>0&&id===Number(album?.genre_id))?.[0]
   || (genre!=='all'?MUSIC[genre]?.[0]:'') || '';
 const year=safeYear(Number(clean(v.release_date||album?.release_date,16).slice(0,4)));
 return {id:'dz-'+(kind==='album'?'a':'t')+'-'+v.id,kind,title,artist,genre:genreLabel,
   year,albumTitle:kind==='track'?clean(album?.title,160):'',coverUrl:artwork(album),source:'https://www.deezer.com/'+kind+'/'+v.id};
}
function options(type,query={}){
 if(!Object.hasOwn(pathOrigin,type))throw missing();
 const allowed=type==='books'?['q','genre','page']:['q','genre','page','kind'];
 if(Object.keys(query).some(k=>!allowed.includes(k)||typeof query[k]!=='string'))throw fail(400,'Некорректные параметры каталога.');
 const q=clean(query.q,160),genre=query.genre||'all',kind=query.kind||'album',page=query.page===undefined?1:Number(query.page);
 if((query.q||'').length>160||!Object.hasOwn(type==='books'?BOOK:MUSIC,genre)||!Number.isInteger(page)||page<1||page>maxPage||
     (query.page!==undefined&&!/^\d{1,4}$/.test(query.page)) || (type==='music'&&!['album','track'].includes(kind)))throw fail(400,'Проверьте запрос, жанр и номер страницы.');
 if(type==='music'&&q&&genre!=='all')throw fail(400,'Текстовый поиск охватывает все жанры.');
 return {type,q,genre,kind,page};
}
function memo(capacity){
 const data=new Map();
 return {read(k){const e=data.get(k); if(e&&e.t>Date.now()){data.delete(k);data.set(k,e);return e.value}data.delete(k);return null;},
 write(k,value,life){data.delete(k);data.set(k,{value,t:Date.now()+life});if(data.size>capacity)data.delete(data.keys().next().value);return value;}};
}
function createCatalog({request=transport, spacing={books:1100,music:230},timeout=12500}={}){
 const pages=memo(320),cards=memo(2400),pending=new Map(),gates={books:{next:0,waiting:0},music:{next:0,waiting:0}};
 const fields={fields:olFields}; const ua='THE ARCHIVE/1.0 (+https://budapesht.org)';
 async function json(type,path,params){
  // Paths are local constants or include an already validated numeric target.
  const gate=gates[type]; if(gate.waiting>=4||gate.next-Date.now()>3600)throw busy();
  const delay=Math.max(0,gate.next-Date.now());gate.next=Date.now()+delay+spacing[type]; gate.waiting++;
  let timer;
  try{
   if(delay)await new Promise(r=>setTimeout(r,delay));
   const url=new URL(path,pathOrigin[type]);url.search=new URLSearchParams(params);
   const abort=new AbortController();timer=setTimeout(()=>abort.abort(),timeout);
   const r=await request(url.href,{headers:{Accept:'application/json','User-Agent':ua},redirect:'error',size:1_300_000,signal:abort.signal});
   if(r.status===429)throw busy(); if(r.status===404)throw missing(); if(!r.ok)throw offline();
   const ct=(r.headers.get('content-type')||'').split(';')[0].trim();
   const maxBytes=1_300_000;if(ct!=='application/json' && !ct.endsWith('+json') || Number(r.headers.get('content-length'))>maxBytes || !r.body)throw offline();
   const chunks=[];let length=0;
   for await (const chunk of r.body){length+=chunk.length;if(length>maxBytes){abort.abort();throw offline();}chunks.push(chunk);}
   const v=JSON.parse(Buffer.concat(chunks).toString('utf8')); if(!v||typeof v!=='object')throw offline();
   if(v.error){if(type==='music'&&Number(v.error.code)===800)throw missing(); if(Number(v.error.code)===4)throw busy();throw offline();}
   return v;
  }catch(e){if(e.client)throw e;throw offline();}finally{clearTimeout(timer);gate.waiting--;}
 }
 function once(k,fn){if(pending.has(k))return pending.get(k);const p=Promise.resolve().then(fn).finally(()=>pending.delete(k));pending.set(k,p);return p;}
 const remember=x=>cards.write(x.id,x,30*60_000);
 function olSearchText(q){
  const maybe=q.replace(/[\s\-‐‑–]/gu,'').toUpperCase();
  if(/^(?:\d{9}[\dX]|\d{13})$/.test(maybe)){if(!isISBN(maybe))throw fail(400,'Проверьте контрольную цифру ISBN.');return 'isbn:'+maybe;}
  if(!q)return '*:*';
  // Pass only user's words; advanced Solr syntax is intentionally unavailable.
  const words=q.match(/[\p{L}\p{M}\p{N}]+/gu)?.slice(0,18)||[];if(!words.length)throw fail(400,'Введите название, автора или ISBN.');
  return words.map(w=>'"'+w+'"').join(' ');
 }
 // The generic /genre/:id/artists endpoint may repeat the same regional roster
 // for unrelated genres. Build our continuation only from the actual editorial /
 // chart releases for this genre; fetch one discography or tracklist on demand.
 async function editionSet(genre){
  const k='editorial:'+genre,hit=pages.read(k);if(hit)return hit;
  return once(k,async()=>{
   const v=await json('music','/editorial/'+MUSIC[genre][1]+'/selection',{});
   if(!Array.isArray(v.data))throw offline();
   const out=v.data.slice(0,100).filter(x=>Number(x?.genre_id)===MUSIC[genre][1]).map(x=>{
    const item=dzRecord(x,'album',genre);if(!item)return null;
    return {item,albumId:x.id,artistId:positive(x.artist?.id)?x.artist.id:null};
   }).filter(Boolean);
   return pages.write(k,out,60*60_000);
  });
 }
 async function highlights(genre,kind){
  const k='chart:'+genre+':'+kind,hit=pages.read(k);if(hit)return hit;
  return once(k,async()=>{
   const v=await json('music','/chart/'+MUSIC[genre][1]+'/'+(kind==='track'?'tracks':'albums'),{limit:'100',index:'0'});
   if(!Array.isArray(v.data))throw offline();
   const out=v.data.slice(0,100).map(x=>{
    const item=dzRecord(x,kind,genre);if(!item)return null;
    return {item,artistId:positive(x.artist?.id)?x.artist.id:null,albumId:kind==='album'?x.id:x.album?.id};
   }).filter(Boolean);
   return pages.write(k,out,15*60_000);
  });
 }
 async function list(type,query){
  const o=options(type,query),{q,kind,genre,page}=o,k=JSON.stringify(o),old=pages.read(k);
  if(old)return old;
  return once(k,async()=>{
   let items,hasMore,pageLabel=q?'Поиск по каталогу':'';
   if(type==='books'){
    const p={...fields,q:olSearchText(q),page:String(page),limit:String(rows),lang:'ru'};
    if(p.q.startsWith('isbn:')){p.isbn=p.q.slice(5);delete p.q;}
    if(genre!=='all')p.subject=BOOK[genre][1];if(!q)p.sort='readinglog';
    const v=await json(type,'/search.json',p); if(!Array.isArray(v.docs))throw offline();
    items=v.docs.slice(0,rows).map(olRecord).filter(Boolean);const total=v.numFound??v.num_found;
    hasMore=Number.isSafeInteger(total)?page*rows<total:v.docs.length>=rows;
   }else if(!q&&genre!=='all'){
    // The regional track-chart endpoint sometimes returns the same hits for
    // unrelated genres. Derive genre track lists from classified albums instead.
    const [chart,editions]=await Promise.all([highlights(genre,'album'),editionSet(genre)]);
    const head=[...new Map([...chart,...editions].map(x=>[x.item.id,x.item])).values()];
    if(kind==='track'){
     const records=[...new Map([...editions,...chart].map(x=>[x.albumId,x])).values()];
     const record=records[page-1];hasMore=page<records.length;
     if(!record){items=[];pageLabel='Подборка жанра';}
     else{
      const v=await json(type,'/album/'+record.albumId+'/tracks',{limit:String(rows)});
      if(!Array.isArray(v.data))throw offline();
      items=v.data.slice(0,rows).map(t=>dzRecord({...t,album:{title:record.item.title,cover_medium:record.item.coverUrl,genre_id:MUSIC[genre][1]}},'track')).filter(Boolean);
      pageLabel='Треки альбома · '+record.item.title;
     }
    }else{
     const count=Math.ceil(head.length/rows),slot=page-count-1;
     const artists=[...new Map([...editions,...chart].filter(x=>positive(x.artistId)&&x.item.artist)
      .map(x=>[x.artistId,{id:x.artistId,name:x.item.artist}])).values()];
     if(slot<0){items=head.slice((page-1)*rows,page*rows);hasMore=page<count||artists.length>0;pageLabel='Чарт и редакция · '+MUSIC[genre][0];}
     else if(slot<artists.length){
      const x=artists[slot];const v=await json(type,'/artist/'+x.id+'/albums',{limit:String(rows)});
      if(!Array.isArray(v.data))throw offline();
      // This page is explicitly the artist's discography. Preserve the actual
      // genre of each release; never relabel a collaboration as the parent genre.
      items=v.data.slice(0,rows).map(a=>dzRecord({...a,artist:a.artist||x},'album')).filter(Boolean);
      hasMore=slot+1<artists.length;pageLabel='Дискография · '+x.name;
     }else{items=[];hasMore=false;pageLabel='Подборка жанра';}
    }
   }else{
    const path=q?'/search/'+kind:'/chart/'+MUSIC[genre][1]+'/'+(kind==='track'?'tracks':'albums');
    // Chart total/next in the upstream API may describe only the limited response;
    // request one overlap row, but ignore all upstream continuation URLs.
    const params={limit:String(rows+1),index:String((page-1)*rows)};if(q)params.q=q;
    const v=await json(type,path,params);if(!Array.isArray(v.data))throw offline();
    items=v.data.slice(0,rows).map(x=>dzRecord(x,kind,genre)).filter(Boolean);hasMore=v.data.length>rows;
   }
   items=[...new Map(items.map(x=>[x.id,x])).values()];items.forEach(remember);
   const value={items,hasMore:hasMore&&page<maxPage,page,pageLabel:pageLabel||(type==='books'?(genre==='all'?'Каталог книг':BOOK[genre][0]):'Общий чарт Deezer'),genres:genres(type),source:type==='books'?'Open Library':'Deezer'};
   return pages.write(k,value,items.length?10*60_000:90_000);
  });
 }
 async function get(type,id){
  const isBook=type==='books';if(!Object.hasOwn(pathOrigin,type)||!(isBook?bookId(id):musicId(id)))throw missing();
  const hit=cards.read(id);if(hit)return hit;
  return once(type+':'+id,async()=>{
   let item;
   if(isBook){
    const v=await json(type,'/search.json',{...fields,q:'key:"/works/'+id+'"',limit:'1'});
    if(!Array.isArray(v.docs))throw offline();item=v.docs.map(olRecord).find(x=>x?.id===id);
   }else{
    const [,t,n]=id.split('-'),kind=t==='a'?'album':'track';
    item=dzRecord(await json(type,'/'+kind+'/'+n,{}),kind);
   }
   if(!item||item.id!==id)throw missing();return remember(item);
  });
 }
 return {get,list};
}
function installCatalog(app,provider){
 const wrap=fn=>async(req,res)=>{
  res.set('Cache-Control','private, no-store'); // do not cache someone's typed search in shared HTTP caches
  try {res.json(await fn(req));}catch(e){if(e.code===429)res.set('Retry-After','5');res.status(e.client?e.code:503).json({error:e.client?e.message:offline().message});}
 };
 for(const type of ['books','music']){
  const base='/api/catalog/'+type;
  app.get(base+'/genres',wrap(()=>({genres:genres(type)})));
  app.get(base,wrap(req=>provider.list(type,req.query)));
  app.get(base+'/:id',wrap(async req=>({item:await provider.get(type,req.params.id)})));
 }
}
module.exports={bookId,musicId,createCatalog,installCatalog,genres};
