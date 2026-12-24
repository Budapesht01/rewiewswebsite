/* Single catalogue and validated, opt-in, image-only storefront lookup. No audio or previews. */
(()=>{
'use strict';
const data = [
 ['kiasmos','Kiasmos','Kiasmos',2014,'Электроника','Looped','Заметь момент, когда повторяющийся рисунок перестаёт казаться повтором. Какой совсем маленький звук сменил настроение?','https://www.erasedtapes.com/releases/eratp062-kiasmos-kiasmos','#bcb7a5','#33372f',0],
 ['pastel-blues','Nina Simone','Pastel Blues',1965,'Джаз и соул','Sinnerman','Следи не только за голосом, но и за промежутками между фразами. В какой из пауз напряжение ощущается сильнее всего?','https://www.ninasimone.com/albums/pastel-blues/','#bba8a0','#462e32',1],
 ['in-rainbows','Radiohead','In Rainbows',2007,'Рок','Nude','Попробуй слушать бас как отдельную мелодию. Изменится ли картина, если во втором прослушивании вернуть внимание к голосу?','https://radiohead.bandcamp.com/album/in-rainbows','#c0b4a1','#3d3635',2],
 ['donuts','J Dilla','Donuts',2006,'Хип-хоп','Time: The Donut of the Heart','Не ставь паузу после первого короткого фрагмента. Запиши переход, на котором соседние кусочки вдруг сложились для тебя в одну сцену.','https://www.stonesthrow.com/store/donuts/','#c3aa82','#423b32',3],
 ['esja','Hania Rani','Esja',2019,'Фортепиано','Glass','Удержи внимание на хвосте последней ноты фразы. Послушай, как долго пространство комнаты остаётся участником мелодии.','https://haniarani.bandcamp.com/album/esja','#acaeab','#303a40',4],
 ['black-sands','Bonobo','Black Sands',2010,'Электроника','Kiara','Выбери один короткий звук и попробуй не потерять его в следующих слоях. В какой момент он начинает восприниматься иначе?','https://ninjatune.net/release/bonobo/black-sands','#bab5a1','#3f4030',5],
 ['shadow-work','Mammal Hands','Shadow Work',2017,'Джаз и соул','Boreal Forest','Поймай общий пульс трёх инструментов, а затем мысленно убери один из них. Как меняется ощущение движения?','https://mammalhands.bandcamp.com/album/shadow-work','#a8aba2','#353c35',6],
 ['crush','Floating Points','Crush',2019,'Электроника','LesAlpx','Не ищи сразу мелодию. Отметь, какой звук кажется близким, а какой будто доносится из другого помещения.','https://ninjatune.net/release/floating-points/crush','#aba8be','#383444',7],
 ['every-day','The Cinematic Orchestra','Every Day',2002,'Джаз и соул','All That You Give','Представь сцену фильма для первых тактов. Если закрыть глаза до следующей смены фразы, останется ли эта сцена той же?','https://ninjatune.net/release/the-cinematic-orchestra/every-day','#bbaea0','#423a33',8],
 ['art-automation','Portico Quartet','Art in the Age of Automation',2017,'Джаз и соул','Endless','Прислушайся к границе между ритмом и фоном. Отметь точку, где то, что казалось декорацией, начинает вести музыку.','https://porticoquartet.bandcamp.com/album/art-in-the-age-of-automation','#a2b3ad','#273f3e',9]
].map(([id,artist,title,year,genre,track,prompt,source,fg,bg,n]) => ({id,artist,title,year,genre,track,prompt,source,fg,bg,n}));
// IDs verified against iTunes Search API: same artist, release title, year, and US storefront.
const editions=Object.freeze({
 'kiasmos':1451077320,'pastel-blues':1445668394,'in-rainbows':1109714933,'donuts':108233171,
 'esja':1578451491,'black-sands':416292276,'shadow-work':1577505862,'crush':1475361065,
 'every-day':416338893,'art-automation':1578464848
});
const ITUNES_LOOKUP='https://itunes.apple.com/lookup';
const BADGE_SRC='music-itunes-store-badge.png'; // Apple Identity Guidelines, approved "Get it on" badge.
const MAX_ART_BYTES=196608;
const remote=new Map(),isExternal=id=>typeof id==='string'&&/^dz-[at]-[1-9]\d{0,14}$/.test(id);
const byId=id=>data.find(x=>x.id===id)||remote.get(id);
const short=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function coverAddress(raw){
 if(!raw)return '';try{const u=new URL(raw);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.search)return '';
  if((u.hostname.endsWith('.dzcdn.net')&&/^[a-z0-9.-]+$/.test(u.hostname)&&/^\/images\/cover\/[a-f0-9]+\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(u.pathname))
    ||(u.hostname==='api.deezer.com'&&/^\/album\/\d+\/image$/.test(u.pathname)))return u.href;
 }catch{}return '';
}
function register(v){
 const id=v?.id??v?.albumId;
 if(!isExternal(id)||!short(v?.title,300)||!short(v?.artist,200))return null;
 const kind=id[3]==='t'?'track':'album';
 if(v.kind&&v.kind!==kind)return null;
 const h=[...id].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,7);
 const n=h%10,prev=remote.get(id),title=short(v.title,300),artist=short(v.artist,200);
 const year=/^\d{4}$/.test(String(v.year||''))?Number(v.year):null;
 const x={id,external:true,kind,title,artist,genre:short(v.genre,100)||prev?.genre||'',year:year||prev?.year||null,
  albumTitle:short(v.albumTitle,300)||prev?.albumTitle||'',coverUrl:coverAddress(v.coverUrl)||prev?.coverUrl||'',
  source:'https://www.deezer.com/'+kind+'/'+id.slice(5),track:kind==='track'?title:'Заметка о прослушивании',
  prompt:'Что осталось в памяти после первого прослушивания? Сохрани этот момент в своём журнале.',fg:data[n].fg,bg:data[n].bg,n};
 remote.set(id,x);return x;
}
const pad=n=>String(n).padStart(2,'0'), code=x=>x.external?(x.kind==='track'?'TR / ':'LP / ')+x.id.slice(5):'MU / '+String(x.n+1).padStart(3,'0');
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const fold=s=>String(s).trim().toLocaleLowerCase('ru').replace(/ё/g,'е');
const svgNS='http://www.w3.org/2000/svg';
function art(x,badge=true){
 const box=node('span','cover'),svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 240 192');svg.setAttribute('preserveAspectRatio','xMidYMid slice');svg.setAttribute('aria-hidden','true');
 function add(tag,attrs){const a=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,String(v));svg.append(a);return a}
 const line=(x1,y1,x2,y2,stroke,w=1)=>add('line',{x1,y1,x2,y2,stroke,'stroke-width':w});
 const circ=(cx,cy,r,stroke,w=1,fill='none')=>add('circle',{cx,cy,r,stroke,'stroke-width':w,fill});
 const path=(d,stroke,w=1,fill='none')=>add('path',{d,stroke,'stroke-width':w,fill});
 const rect=(x,y,width,height,fill)=>add('rect',{x,y,width,height,fill});
 rect(0,0,240,192,x.bg);const c=x.fg;
 if(x.external){for(let k=0;k<6;k++)circ(120,96,26+k*12,c,.8)}else switch(x.n){
 case 0:for(let k=0;k<23;k++){const a=35+k*3.4;add('ellipse',{cx:120,cy:97,rx:a,ry:27+k*2,stroke:c,'stroke-width':.85,fill:'none',transform:'rotate(-28 120 97)'})}break;
 case 1:for(let k=0;k<25;k++)path('M '+(-50+k*11)+' 202 Q '+(162+k*1.6)+' 86 '+(39+k*7)+' -9',c,k%5===0?2.1:.7);break;
 case 2:for(let k=0;k<24;k++){path('M -8 '+(144-k*2.7)+' L '+(44+k)+' '+(75-k*1.3)+' L '+(101+k*1.6)+' '+(125+k*.5)+' L '+(142+k*.7)+' '+(42+k*2.6)+' L 248 '+(102-k),c,1.15)}break;
 case 3:for(let r=0;r<4;r++)for(let j=0;j<5;j++){const v=8+((r*3+j*5)%9);circ(26+j*48,25+r*48,v,c,r%2?1.4:2.4);circ(26+j*48,25+r*48,v-4,c,.8)}break;
 case 4:for(let k=0;k<24;k++){const px=18+k*9;rect(px,24+Math.sin(k*.26)*20,3.8,130-Math.cos(k*.24)*21,c)}break;
 case 5:for(let i=0;i<36;i++){const j=i*4;path('M -4 '+(59+j)+' Q 54 '+(23+j)+' 106 '+(66+j*.62)+' T 245 '+(37+j*.8),c,1)}break;
 case 6:for(let i=0;i<54;i++){const y=178-(i%11)*4;line(-30+i*5.6,y,85+i*3,11+(i%7)*4,c,i%4?1:2.3)}break;
 case 7:for(let i=0;i<24;i++){let p='M -3 '+(12+i*7);for(let t=0;t<=248;t+=5){const v=12+i*7 + Math.sin(t*.09+i*.65)*23*Math.exp(-((t-139)*(t-139))/1500);p+=' L '+t+' '+v}path(p,c,1)}break;
 case 8:for(let i=0;i<22;i++)circ(60+i*2.6,88,7+i*4.1,c,1);rect(162,0,5,192,c);break;
 case 9:for(let i=0;i<18;i++){for(let j=0;j<12;j++){let v=1+2.7*(1+Math.sin(i*.65+j*.38));circ(6+i*14,3+j*17,v,c,0,c)}}break;
 }
 svg.setAttribute('focusable','false');box.append(svg);if(badge)box.append(node('span','card-idx',code(x)));return box;
}
function matchEdition(doc,x,id) {
 const entries=Array.isArray(doc?.results)?doc.results:[];
 const item=entries.find(m=>m?.collectionId===id && m.wrapperType==='collection' && m.collectionType==='Album'
  && m.country==='USA' && Number.isFinite(m.collectionPrice) && m.collectionPrice>0
  && typeof m.artistName==='string' && fold(m.artistName)===fold(x.artist)
  && typeof m.collectionName==='string' && fold(m.collectionName)===fold(x.title)
  && typeof m.releaseDate==='string' && m.releaseDate.slice(0,4)===String(x.year));
 if(!item||typeof item.artworkUrl100!=='string'||typeof item.collectionViewUrl!=='string')throw Error('edition');
 const art=new URL(item.artworkUrl100),listing=new URL(item.collectionViewUrl);
 if(art.origin!=='https://is1-ssl.mzstatic.com'||art.username||art.password||art.search||art.hash||
   !/^\/image\/thumb\/Music\d+\/(?:[A-Za-z0-9._~-]+\/){2,12}100x100bb\.jpg$/.test(art.pathname))throw Error('artwork');
 if(listing.origin!=='https://music.apple.com'||listing.username||listing.password||
   !new RegExp('^/us/album/[a-z0-9-]+/'+id+'$').test(listing.pathname))throw Error('listing');
 // Deliberately keep only the validated album pathname. No partner tag or API-supplied query.
 return {image:art.href,store:'https://geo.music.apple.com'+listing.pathname+'?app=itunes&ls=1'};
}
async function coverBlob(response) {
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg' ||
   Number(response.headers.get('content-length'))>MAX_ART_BYTES || !response.body)throw Error('artwork');
 const reader=response.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
  if(total>MAX_ART_BYTES){await reader.cancel();throw Error('artwork')}parts.push(value)}}finally{reader.releaseLock()}
 if(!total)throw Error('artwork');return new Blob(parts,{type:'image/jpeg'});
}
// Cache only validated public lookup metadata for this page session, never any cover bytes.
const verified=new Map();
async function loadPublicCover(x,signal){
 if(!x.coverUrl)throw Error('artwork');
 const r=await fetch(x.coverUrl,{mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
 const kind=(r.headers.get('content-type')||'').split(';')[0].trim();
 if(!r.ok||!r.body||!['image/jpeg','image/webp','image/png'].includes(kind)||Number(r.headers.get('content-length'))>2000000)throw Error('artwork');
 const reader=r.body.getReader(),pieces=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('artwork')}pieces.push(value)}}finally{reader.releaseLock()}
 if(!size||signal.aborted)throw Error('artwork');
 const img=node('img','itunes-cover'),go=node('a','mu-source-badge','Deezer ↗'),url=URL.createObjectURL(new Blob(pieces,{type:kind}));
 const revoke=()=>URL.revokeObjectURL(url);signal.addEventListener('abort',revoke,{once:true});
 try{img.width=250;img.height=250;img.alt='Обложка «'+(x.albumTitle||x.title)+'»';img.src=url;await img.decode();
 if(signal.aborted)throw Error('artwork');go.href=x.source;go.target='_blank';go.rel='noopener noreferrer';return {img,go}
 }catch(e){revoke();signal.removeEventListener('abort',revoke);throw e}
}
async function loadStoreEdition(x,signal){
 if(x.external)return loadPublicCover(x,signal);
 const id=editions[x.id];if(!Number.isSafeInteger(id))throw Error('edition');
 const external={credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal};
 let edition=verified.get(id);
 if(!edition||Date.now()-edition.stamp>600000){
  const lookup=new URL(ITUNES_LOOKUP);lookup.searchParams.set('id',id);lookup.searchParams.set('country','us');lookup.searchParams.set('entity','album');
  const res=await fetch(lookup,external);if(!res.ok)throw Error('lookup');
  edition={...matchEdition(await res.json(),x,id),stamp:Date.now()};verified.set(id,edition);
 }
 const blob=await coverBlob(await fetch(edition.image,external));
 if(signal.aborted)throw Error('aborted');
 const url=URL.createObjectURL(blob),img=node('img','itunes-cover'),badge=node('img');
 const release=()=>URL.revokeObjectURL(url);
 signal.addEventListener('abort',release,{once:true});
 try {
  img.width=100;img.height=100;img.alt='Обложка издания «'+x.title+'»';img.src=url;
  badge.width=131;badge.height=38;badge.alt='Открыть издание в iTunes Store';badge.src=BADGE_SRC;
  await Promise.all([img.decode(),badge.decode()]);
  if(signal.aborted)throw Error('aborted');
  const go=node('a','itunes-badge');go.href=edition.store;go.rel='noopener noreferrer';go.target='_blank';go.append(badge);
  return {img,go};
 }catch(e){release();signal.removeEventListener('abort',release);throw e}
}
// Image-only Deezer catalogue records. All ten artist / title pairs matched the public metadata on 2026-12-24.
const records=[["Pastel Blues", 80676782, "61090513a8b756be9d25bd2d1bbab432"], ["In Rainbows", 14880659, "a175af9b7d329bc678cb4d26fc13d6de"], ["Donuts", 54294542, "20dca341e5524df8e34036fa076bf42f"], ["Black Sands", 935909, "2d7466fa488d38bc56ac9da0bdbc0082"], ["Shadow Work", 246083882, "f29a526fcdebfe4b40cb17a3363df345"], ["Crush", 112709642, "ce5c846ef4e3b73616feb21cc5243c35"], ["Art in the Age of Automation", 247483922, "af3dc19d307c6d489ef5d886107d6808"], ["Kiasmos", 85958832, "ffe51156e68495e7464438beb077e2fc"], ["Esja", 247470922, "6d141159ea8f89633022789d54f00414"], ["Every Day", 936166, "54321e817dec0b9a2fec82251feda9de"]];
const equivalents=new Map();
for(const [title,id,hash] of records){const x=data.find(a=>a.title===title);if(!x)continue;
 x.coverUrl='https://cdn-images.dzcdn.net/images/cover/'+hash+'/250x250-000000-80-0-0.jpg';
 x.coverProvider='Deezer';x.coverSource='https://www.deezer.com/album/'+id;equivalents.set('dz-a-'+id,x)}
const canonical=x=>equivalents.get(x.id)||x;
function coversOn(){try{return localStorage.getItem('ta.music.covers')!=='off'}catch{return true}}
function coverImage(x,lazy=true){
 if(!coversOn()||!x.coverUrl)return null;
 const img=new Image();img.className='mu-catalog-cover';img.alt='Обложка «'+(x.albumTitle||x.title)+'»';
 img.loading=lazy?'lazy':'eager';img.decoding='async';img.referrerPolicy='no-referrer';img.crossOrigin='anonymous';img.width=250;img.height=250;
 img.src=x.coverUrl;return img;
}
function decorate(box,x,opts={}){
 const img=coverImage(x,opts.lazy!==false);
 const placeholder=()=>{if(!box.querySelector('.mu-note-art'))box.append(node('span','mu-note-art','АРХИВНАЯ ГРАФИКА'))};
 if(!img){placeholder();return null}
 box.append(img);img.addEventListener('error',()=>{img.remove();placeholder()},{once:true});return img;
}
// Individual catalogue inks, not guesses at the colours of original pressings.
const foils=['#b8b188','#d5a28a','#95bba1','#e1b06a','#a4b7ca','#a6b27b','#d5b79e','#ba9bcc','#d7ad71','#8bb7ad'];
const foil=x=>foils[x.n]||x.fg;
window.ArchiveMusicLibrary=Object.freeze({data,editions,byId,register,isExternal,canonical,decorate,coverImage,coversOn,code,art,foil,loadStoreEdition});
})();
