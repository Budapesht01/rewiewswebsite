'use strict';
// Open Library API: deliberate user-driven requests; no crawl, no private-shelf lookup.
// Only exact edition records carry cover/dimension data. Never forward a user token.
const crypto = require('node:crypto');
const fetch = require('node-fetch');
const {URL} = require('node:url');
const iaId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(value);
const validProvider=(p,k)=>p==='openlibrary'?olId(k):p==='internetarchive'&&iaId(k);
const olId = value => typeof value === 'string' && /^OL[0-9]{1,14}M$/.test(value);
const trim = (v, max=160) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').trim().slice(0,max) : '';
const pos = (v,max) => Number.isFinite(Number(v))&& Number(v)>0&&Number(v)<=max ? Math.round(Number(v)*10)/10 : null;
const arr = x => Array.isArray(x)?x:[];
const keyFrom = value => typeof value==='string'?value.match(/^(?:\/books\/)?(OL[0-9]+M)$/)?.[1]:null;
const isbnFrom = value => trim(value,32).replace(/[- ]/g,'').toUpperCase();
function isISBN(v){
  if(/^\d{9}[\dX]$/.test(v))return [...v].reduce((n,c,i)=>n+(c==='X'?10:+c)*(10-i),0)%11===0;
  if(/^\d{13}$/.test(v))return [...v].reduce((n,c,i)=>n+(+c)*(i%2?3:1),0)%10===0;
  return false;
}
function sign(value, secret) {
  return crypto.createHmac('sha256',secret).update('archive-edition-v1:'+value).digest('base64url');
}
function seal(edition, secret) {
  const value=Buffer.from(JSON.stringify(edition)).toString('base64url');
  return value+'.'+sign(value,secret);
}
function unseal(proof, secret) {
  if(typeof proof!=='string'||proof.length>12000)return null;
  const [value,sig,...extra]=proof.split('.');
  if(!value||!sig||extra.length)return null;
  try {
    const expected=sign(value,secret);
    if(sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;
    const e=JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
    return e&&validProvider(e.provider,e.key)&&typeof e.title==='string' ? e:null;
  }catch{return null;}
}
// Parse dimensions only when the data explicitly gives units and identifies the third
// number. If shape is ambiguous, don't imply which axis the source meant.
function dimensions(d){
  const s=trim(d,200);
  // Unordered triples are retained verbatim. Only labelled axes with explicit
  // units can drive physical geometry; otherwise the proportions are estimates.
  const out={dimensionsText:s};
  for(const [key,name] of [['heightMm','height'],['widthMm','width'],['thicknessMm','depth|thickness']]){
    const match=s.match(new RegExp('(?:^|[,; ]+)(' + name + ')\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)\\s*(mm|cm|inches|in)(?=$|[,; .])','i'));
    if(match){const factor=/^mm$/i.test(match[3])?1:/^cm$/i.test(match[3])?10:25.4, value=pos(Number(match[2])*factor,900);if(value)out[key]=value;}
  }
  return out;
}
// MARC 300 / ISBD physical descriptions express a printed monograph's height
// in cm. A lone unlabelled triple from an arbitrary dimensions field does NOT.
// Never count scanner images, inspect files, or mine numbers in plot summaries.
function pageCount(v){
  if(typeof v!=='number' && !(typeof v==='string' && /^\d{1,5}$/.test(v.trim())))return null;
  const n=Number(v);return Number.isSafeInteger(n)&&n>=1&&n<=30000?n:null;
}
function physicalRecord(record){
  const axes=dimensions(record.physical_dimensions);
  const fields=[record.pagination,record.extent,record.description?.value??record.description];
  const counts=new Set(),heights=new Map();
  for(const field of fields){
    for(const entry of (Array.isArray(field)?field:[field]).slice(0,12)){
      if(typeof entry!=='string')continue;
      for(const line of entry.slice(0,4096).split(/<br\s*\/?\s*>|[\r\n]+/i).slice(0,30)){
        const t=line.trim();if(t.length>100)continue;
        // Only a single extent. Exclude ranges, numbered volumes, preliminary
        // Roman pagination and multiple extents rather than guessing total pages.
        const m=t.match(/^(\d{1,5})\s+(?:pages?|p\.)(?:\s*:\s*(?:ill\.|illustrations?|portraits?|maps?))?(?:\s*;\s*(\d{1,2}(?:[.,]\d)?)\s*cm\.?)?\.?$/i);
        if(!m)continue;
        const n=pageCount(m[1]); if(!n)continue;
        counts.add(n);
        if(m[2]){
          const mm=pos(Number(m[2].replace(',','.'))*10,900);
          if(mm)heights.set(mm,m[2]+' cm');
        }
      }
    }
  }
  if(!axes.heightMm && heights.size===1){
    const [[mm,source]]=heights;axes.heightMm=mm;
    if(!axes.dimensionsText)axes.dimensionsText=source+' (высота по каталогу)';
  }
  const format=trim(record.physical_format,80);
  const binding=trim(record.binding,64); // Do not mistake unrelated formats (PDF) for a binding.
  return {...axes,pageCount:pageCount(record.number_of_pages)??(counts.size===1?[...counts][0]:null),
    physicalFormat:format||(/^(?:hardcover|hardback|paperback|softcover|softback|cloth|leather|board book|spiral bound)$/i.test(binding)?binding:'')};
}
function editionFrom(record,authorHint='') {
  const key=keyFrom(record?.key);
  if(!olId(key)||!trim(record.title))return null;
  const isbn=[...arr(record.isbn_13),...arr(record.isbn_10)].map(isbnFrom).find(isISBN)||'';
  const language=arr(record.languages).map(v=>trim(v?.key,30).replace('/languages/','')).filter(Boolean).join(', ');
  const coverId=arr(record.covers).find(n=>Number.isSafeInteger(n)&&n>0)||null;
  // Only fully labelled length/width data would justify using an exact geometry.
  return {provider:'openlibrary',key,title:trim(record.title),author:trim(authorHint,120),
    publisher:trim(arr(record.publishers).join(', '),160),year:trim(record.publish_date,80),
    language:trim(language,64),isbn,coverId:coverId||null,...physicalRecord(record),
    label:'Open Library · '+(isbn?'ISBN '+isbn:key),source:'https://openlibrary.org/books/'+key};
}
const fail=(status,message)=>Object.assign(new Error(message),{status,client:true});
function createOpenLibrary({request=fetch}={}) {
  let queue=0,last=Promise.resolve(),nextAt=0;
  async function get(path,params) {
    if(queue>=6)throw fail(429,'Каталог занят. Попробуй чуть позже.');
    queue++;
    const run=last.then(async()=>{
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,nextAt-Date.now())));
      nextAt=Date.now()+1050;
      const url=new URL(path,'https://openlibrary.org');if(params)url.search=new URLSearchParams(params);
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
      try {
        const init={headers:{Accept:'application/json','User-Agent':'THE ARCHIVE (https://budapesht.org)'},redirect:'manual',signal:controller.signal,size:1_500_000};
        let res=await request(url.href,init);
        if([301,302,303,307,308].includes(res.status)&&path.startsWith('/isbn/')){
          const target=new URL(res.headers.get('location')||'',url);
          if(target.origin!==url.origin||!/^\/books\/OL\d{1,14}M\.json$/.test(target.pathname)||target.search||target.hash)throw fail(503,'Некорректное перенаправление каталога.');
          res=await request(target.href,init);
        }
        if(res.status===404)return null;
        if(!res.ok)throw fail(503,'Open Library временно не отвечает.');
        return await res.json();
      }catch(e){if(e.client)throw e;throw fail(503,'Не удалось связаться с Open Library.');}
      finally{clearTimeout(timer);}
    });
    last=run.catch(()=>{});try{return await run;}finally{queue--;}
  }
  async function resolve(key,author=''){
    if(!olId(key))throw fail(400,'Некорректный номер издания.');
    const record=await get('/books/'+key+'.json');
    if(!record||keyFrom(record.key)!==key)throw fail(404,'Издание не найдено.');
    if(!author){
      const ak=arr(record.authors)[0]?.key;
      if(/^\/authors\/OL\d{1,14}A$/.test(ak||'')){
        const a=await get(ak+'.json').catch(()=>null); author=trim(a?.name,120);
      }
    }
    const e=editionFrom(record,author);if(!e)throw fail(404,'Нет подтверждённых данных издания.');
    return e;
  }
  async function search(q){
    const value=isbnFrom(q);
    if(/^(?:\d{9}[\dX]|\d{13})$/.test(value)){
      if(!isISBN(value))throw fail(400,'Проверь контрольную цифру ISBN.');
      const record=await get('/isbn/'+value+'.json');if(!record)return [];
      // ISBN resolves a particular edition, not a work. Verify returned ISBN.
      const ids=[...arr(record.isbn_13),...arr(record.isbn_10)].map(isbnFrom);
      if(!ids.includes(value))throw fail(404,'Не удалось подтвердить ISBN издания.');
      const e=editionFrom(record);if(!e)return [];
      return [{provider:'openlibrary',key:e.key,title:e.title,author:'',isbn:value,description:[e.publisher,e.year].filter(Boolean).join(' · ')}];
    }
    const body=await get('/search.json',{q,limit:'12',fields:'title,author_name,editions,editions.key,editions.title,editions.isbn,editions.publish_date,editions.publisher'});
    const found=new Map();
    for(const work of arr(body?.docs).slice(0,12))for(const e of arr(work.editions?.docs).slice(0,3)){
      const key=keyFrom(e.key);if(!olId(key)||found.has(key))continue;
      found.set(key,{provider:'openlibrary',key,title:trim(e.title||work.title),author:trim(arr(work.author_name).join(', '),120),
        isbn:arr(e.isbn).map(isbnFrom).find(isISBN)||'',description:[trim(arr(e.publisher).join(', ')),trim(e.publish_date,80)].filter(Boolean).join(' · ')});
      if(found.size>=16)break;
    }
    return [...found.values()].slice(0,16);
  }
  return {search,resolve};
}
// Resilient fallback: Internet Archive is used as bibliographic metadata only.
// No scanning/previewing access-restricted text, no content or cover copying.
function createInternetArchive({request=fetch}={}){
  const values=v=>Array.isArray(v)?v:typeof v==='string'?[v]:[];
  const join=(v,n)=>trim(values(v).join(', '),n);
  let inFlight=0;
  async function get(path,params){
    if(inFlight>=4)throw fail(429,'Каталог занят. Попробуй чуть позже.');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),16000);inFlight++;
    try{
      const url=new URL(path,'https://archive.org');if(params)url.search=params.toString();
      const r=await request(url.href,{headers:{Accept:'application/json','User-Agent':'THE ARCHIVE (https://budapesht.org)'},redirect:'error',signal:controller.signal,size:1_500_000});
      if(r.status===404)return null;
      if(!r.ok)throw fail(503,'Резервный каталог временно не отвечает.');
      return await r.json();
    }catch(e){if(e.client)throw e;throw fail(503,'Не удалось связаться с резервным каталогом.');}
    finally{inFlight--;clearTimeout(timer);}
  }
  async function search(q){
    const isbn=isbnFrom(q),isNumber=/^(?:\d{9}[\dX]|\d{13})$/.test(isbn);
    if(isNumber&&!isISBN(isbn))throw fail(400,'Проверь контрольную цифру ISBN.');
    const words=q.match(/[\p{L}\p{N}]+/gu)?.slice(0,12)||[];
    if(!isNumber&&!words.length)return [];
    const query='mediatype:texts AND '+(isNumber?'isbn:"'+isbn+'"':words.map(x=>'(title:"'+x+'" OR creator:"'+x+'")').join(' AND '));
    const params=new URLSearchParams({q:query,rows:'12',page:'1',output:'json'});
    for(const f of ['identifier','title','creator','publisher','date','isbn','language'])params.append('fl[]',f);
    const data=await get('/advancedsearch.php',params);
    return arr(data?.response?.docs).filter(v=>iaId(v.identifier)&&(!isNumber||values(v.isbn).map(isbnFrom).includes(isbn))).slice(0,12).map(v=>({provider:'internetarchive',key:v.identifier,title:join(v.title,160),
      author:join(v.creator,120),isbn:values(v.isbn).map(isbnFrom).find(isISBN)||'',description:[join(v.publisher,140),join(v.date,60).replace(/T00:00:00Z$/,'')].filter(Boolean).join(' · ')}));
  }
  async function resolve(key,author=''){
    if(!iaId(key))throw fail(400,'Некорректный архивный номер.');
    // Metadata-only endpoint excludes the file listing and any book content.
    const data=await get('/metadata/'+encodeURIComponent(key)+'/metadata');
    const m=data?.result||data?.metadata;
    if(!m||m.identifier!==key||!join(m.title,160))throw fail(404,'Архив не подтвердил издание.');
    return {provider:'internetarchive',key,title:join(m.title,160),author:join(m.creator,120)||trim(author,120),
      publisher:join(m.publisher,160),year:join(m.date,80).replace(/T00:00:00Z$/,''),language:join(m.language,64),
      isbn:values(m.isbn).map(isbnFrom).find(isISBN)||'',coverId:null,
      ...physicalRecord({...m,physical_dimensions:join(m.physical_dimensions,200)}),label:'Internet Archive · библиографическая запись',source:'https://archive.org/details/'+encodeURIComponent(key)};
  }
  return {search,resolve};
}
function createProvider(options={}){
  const ol=createOpenLibrary(options),ia=createInternetArchive(options);
  return {async search(q){
    try{const hits=await ol.search(q);if(hits.length)return hits;}
    catch(e){if(e.status===400)throw e;}
    return ia.search(q);
  }, resolve(key,author,provider='openlibrary'){return provider==='internetarchive'?ia.resolve(key,author):ol.resolve(key,author);}};
}
function installBookEditions(app,{provider=createProvider(),secret=process.env.JWT_SECRET}={}){
  if(!secret)throw Error('JWT_SECRET required');
  const route=fn=>async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    try{res.json(await fn(req.body));}
    catch(e){res.status(e.client?e.status:503).json({error:e.client?e.message:'Каталог временно недоступен.'});}
  };
  app.post('/api/book-editions/search',route(async body=>{
    const q=trim(body?.q,180);
    if(q.length<2||typeof body?.q!=='string'||body.q.length>180)throw fail(400,'Введи название, автора или ISBN (до 180 символов).');
    const hits=await provider.search(q);
    return {results:hits.map(hit=>({...hit,proof:seal(hit,secret)}))};
  }));
  app.post('/api/book-editions/resolve',route(async body=>{
    const hit=unseal(body?.proof,secret);
    if(!hit)throw fail(400,'Сначала найди издание в каталоге.');
    const e=await provider.resolve(hit.key,hit.author,hit.provider);
    return {edition:e,proof:seal({...e,resolved:true},secret)};
  }));
}
function selection(proof,showCover,secret=process.env.JWT_SECRET){
  const e=unseal(proof,secret);
  if(!e?.resolved||typeof showCover!=='boolean')return null;
  delete e.resolved;
  return {...e,showCover:showCover&&!!e.coverId};
}
module.exports={installBookEditions,selection,createProvider,createOpenLibrary,createInternetArchive,isISBN,editionFrom,seal};
