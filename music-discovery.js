/* Side A: live metadata index. Side B: genre gates and their playable-looking (silent) record bins. */
(() => {
'use strict';
const genres=[['all','Все жанры'],['pop','Поп'],['rock','Рок'],['rap','Хип-хоп'],['electronic','Электроника'],['jazz','Джаз'],['classical','Классика'],['alternative','Альтернатива'],['folk','Фолк'],['metal','Метал'],['soul','Соул и R&B'],['reggae','Регги'],['blues','Блюз'],['latin','Латино']];
const localGenre={'Электроника':'electronic','Джаз и соул':'jazz','Фортепиано':'classical','Хип-хоп':'rap','Рок':'rock'};
const el=(tag,c,txt)=>{const a=document.createElement(tag);if(c)a.className=c;if(txt!==undefined)a.textContent=txt;return a};
const label=k=>genres.find(g=>g[0]===k)?.[1]||'Все жанры',kindName=k=>k==='track'?'Треки':k==='album'?'Альбомы':'Альбомы и треки';
const get=id=>document.getElementById(id);
const base='/api/catalog/music';
async function query(path,signal){
 const reply=await fetch(path,{credentials:'omit',headers:{Accept:'application/json'},redirect:'error',signal});
 if(!reply.ok)throw Object.assign(Error('catalog'),{status:reply.status});return reply.json();
}
async function page({q='',genre='all',kind='album',page=1},signal){
 if(kind==='all'){
  const results=await Promise.allSettled([pageRequest('album'),pageRequest('track')]);
  if(results.every(v=>v.status==='rejected'))throw Error('catalog');
  const [a,t]=results.map(v=>v.status==='fulfilled'?v.value:{items:[],hasMore:false});
  const items=[];for(let i=0;i<Math.max(a.items.length,t.items.length);i++){if(a.items[i])items.push(a.items[i]);if(t.items[i])items.push(t.items[i])}
  return {items,hasMore:a.hasMore||t.hasMore,partial:results[0].status==='rejected'?'альбомы':results[1].status==='rejected'?'треки':'',pageLabel:[...new Set([a.pageLabel,t.pageLabel].filter(Boolean))].join(' · ')};

 }return pageRequest(kind);
 async function pageRequest(k){const doc=await query(base+'?'+new URLSearchParams({q,genre,kind:k,page:String(page)}),signal);
 if(!doc||!Array.isArray(doc.items)||typeof doc.hasMore!=='boolean')throw Error('format');
 const items=[];for(const row of doc.items){const x=window.ArchiveMusicLibrary.register(row);if(x)items.push(x)}
 if(doc.items.length&&!items.length)throw Error('format');return {items,hasMore:doc.hasMore,pageLabel:typeof doc.pageLabel==='string'?doc.pageLabel.trim().slice(0,200):''};}
}
function deadline(){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),16000);return {sig:ctrl.signal,clear:()=>clearTimeout(timer),abort:()=>{clearTimeout(timer);ctrl.abort()}}}
async function lookup(id,signal){
 if(!window.ArchiveMusicLibrary.isExternal(id))return null;
 const doc=await query(base+'/'+encodeURIComponent(id),signal);
 return doc?.item?.id===id?window.ArchiveMusicLibrary.register(doc.item):null;
}
function mount({library,albumTile,fold}){
 const search=get('search'),genre=get('genre'),kind=get('music-kind'),order=get('order'),grid=get('titles'),count=get('count'),more=get('more-music'),service=get('mu-service'),form=get('mu-query-form');
 const index=get('music-index'),rooms=get('music-genres'),indexMode=get('music-search-mode'),roomMode=get('music-rooms'),shelf=get('mu-gates'),artOpt=get('mu-art-opt');
 let tileMap=new Map(),loaded=new Map(),partial='',pageLabel='',seq=0,job=null,timer=0,current=1,full=[],seeds=[],hasMore=false,busy=false,failed=0,mode='index',roomSeq=0,roomJob=null,activeGate=null;
 const key=x=>library.canonical(x).id;
 const stash=()=>{try{localStorage.setItem('ta.music.covers',artOpt.checked?'on':'off')}catch{}};
 try{artOpt.checked=localStorage.getItem('ta.music.covers')!=='off'}catch{}
 const want=()=>search.value.trim();
 function sortRows(arr){
  if(order.value==='recent')return arr.sort((a,b)=>(b.year||0)-(a.year||0));
  if(order.value==='early')return arr.sort((a,b)=>(a.year||9999)-(b.year||9999));
  if(order.value==='alpha')return arr.sort((a,b)=>a.title.localeCompare(b.title,'ru',{sensitivity:'base'}));return arr;
 }
 function local(){
  const s=fold(want()),g=genre.value;
  return kind.value==='track'?[]:library.data.filter(x=>(g==='all'||localGenre[x.genre]===g)&&(!s||fold([x.artist,x.title,x.track,x.genre,x.year].join(' ')).includes(s)));
 }
 function pool(){
  const seen=new Set(),out=[];
  // If a catalogue result is the same release as a signed archival exhibit, keep its existing identity.
  const curated=new Map(seeds.map(x=>[key(x),x]));
  for(const entry of [...seeds,...full]){const x=curated.get(key(entry))||library.canonical(entry);if(!seen.has(key(x))){seen.add(key(x));out.push(x)}}return sortRows(out);
 }
 function paint(){
  const rows=pool();get('mu-mode').textContent=(genre.value==='all'?(want()?'ПОИСК · DEEZER':'АРХИВ + ЧАРТ DEEZER'):(pageLabel||'Каталог жанра · '+label(genre.value)).toLocaleUpperCase('ru'))+' / '+kindName(kind.value).toUpperCase();
  const present=new Map(),list=rows.map(x=>{let entry=tileMap.get(x.id);if(!entry||entry.coverUrl!==x.coverUrl||entry.title!==x.title)entry={node:albumTile(x),coverUrl:x.coverUrl,title:x.title};present.set(x.id,entry);return entry.node});tileMap=present;
  // Preserve focus and decoded lazy images across pages. Reorder only nodes that actually moved.
  let cursor=grid.firstElementChild;for(const item of list){if(cursor===item){cursor=cursor.nextElementSibling}else grid.insertBefore(item,cursor)}
  while(cursor){const next=cursor.nextElementSibling;cursor.remove();cursor=next}
  grid.setAttribute('aria-busy',String(busy));more.hidden=!hasMore||!!failed;more.disabled=busy;more.textContent=busy?'Загружаем…':'Показать ещё ↓';
  count.textContent=busy?'Ищем в каталоге…':failed?('Показано: '+rows.length):('Показано: '+rows.length+(hasMore?' · есть ещё':''));
  get('empty-catalog').hidden=!!rows.length||busy||!!failed;service.hidden=!failed;
  get('mu-service-text').textContent=partial?'Часть результатов показана. Не удалось загрузить '+partial+'.':failed===1?(rows.length?'Внешний каталог не ответил. На полке показаны доступные записи.':'Внешний каталог не ответил. Попробуй ещё раз.'):'Следующую страницу не удалось загрузить. Уже найденные записи сохранены.';
 }
 async function run(n,stamp=seq){
  if(stamp!==seq)return;
  job?.abort();const req=job=deadline();busy=true;failed=0;paint();const state={q:want(),genre:genre.value,kind:kind.value,page:n};
  try{const r=await page(state,req.sig);if(stamp!==seq||job!==req)return;
   loaded.set(n,r.items);full=[...loaded.values()].flat();current=n;hasMore=r.hasMore;pageLabel=r.pageLabel||'';partial=r.partial||'';if(partial)failed=n;
  }catch{if(stamp!==seq||job!==req)return;failed=n}
  finally{req.clear();if(stamp===seq&&job===req){job=null;busy=false;paint()}}
 }
 function change(delay=0){
  ++seq;job?.abort();job=null;clearTimeout(timer);full=[];loaded=new Map();partial='';pageLabel='';seeds=local();current=1;hasMore=false;failed=0;busy=true;paint();
  const now=seq;if(delay)timer=setTimeout(()=>run(1,now),delay);else run(1,now);
 }
 function collectCriteria(){return new URLSearchParams({catalog:'music',q:want(),genre:genre.value,kind:kind.value})}
 function saveCriteria(){// replace, don't make one history entry per character.
  if(location.hash.startsWith('#album='))return;
  history.replaceState({...history.state,musicIndex:true},'', '#'+collectCriteria());
 }
 function setMode(next){
  mode=next;index.hidden=next!=='index';rooms.hidden=next!=='rooms';indexMode.setAttribute('aria-pressed',String(next==='index'));roomMode.setAttribute('aria-pressed',String(next==='rooms'));
 }
 function focusTitle(){get('mu-index-title').focus({preventScroll:true});get('album-index').scrollIntoView({block:'start',behavior:'instant'})}
 function navigateRooms(push=true){
  setMode('rooms');if(push&&location.hash!=='#music-genres')history.pushState({musicRooms:true},'','#music-genres');
 }
 function navigateIndex(g,from){
  setMode('index');if(g){search.value='';genre.value=g;kind.value='album';order.value='shelf'}
  if(from)history.pushState({musicIndex:true},'','#'+collectCriteria());change();if(from)focusTitle();
 }
 function closeGate(){
  ++roomSeq;roomJob?.abort();roomJob=null;
  if(activeGate){const {button,wrap,reel}=activeGate;button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Открыть жанр: '+activeGate.title);wrap.classList.remove('opened');reel.hidden=true;reel.replaceChildren();activeGate=null}
 }
 function syncRoute(initial=false){
  const hash=location.hash;if(hash==='#music-genres'){navigateRooms(false);return}
  if(hash.startsWith('#album='))return;
  const par=new URLSearchParams(hash.slice(1));
  if(par.get('catalog')==='music'){const q=(par.get('q')||'').slice(0,160),g=genres.some(([k])=>k===par.get('genre'))?par.get('genre'):'all',k=['album','track'].includes(par.get('kind'))?par.get('kind'):'all';
   const differs=want()!==q||genre.value!==(q?'all':g)||kind.value!==k;setMode('index');search.value=q;genre.value=q?'all':g;kind.value=k;if(differs||initial)change();return}
  if(hash==='#album-index'){setMode('index');if(initial||!full.length&&!job&&!failed)change();return}
  if(initial||!full.length&&!job&&!failed)change();
 }
 for(const [k,v] of genres.slice(1)){const o=el('option','',v);o.value=k;genre.append(o)}
 const gates=[];
 genres.slice(1).forEach(([g,title],i)=>{
  const wrap=el('article','mu-genre'),button=el('button','mu-gate'),reel=el('div','mu-window'),left=el('span','mu-door mu-door-a'),right=el('span','mu-door mu-door-b');
  const code=String(i+1).padStart(2,'0');button.type='button';button.dataset.genre=g;button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','mu-reel-'+g);button.setAttribute('aria-label','Открыть жанр: '+title);
  left.append(el('small','','MU / '+code),el('b','','ЖАНР'));right.append(el('strong','',title),el('small','','ОТКРЫТЬ ↗'));button.append(left,right);
  reel.id='mu-reel-'+g;reel.hidden=true;wrap.append(button,reel);shelf.append(wrap);const gate={wrap,button,reel,g,title,code};gates.push(gate);
  button.addEventListener('click',()=>{if(activeGate===gate){closeGate();return}openGate(gate)});
 });
 async function openGate(gate){
  closeGate();activeGate=gate;const {wrap,button,reel,g,title,code}=gate;const stamp=roomSeq;
  wrap.classList.add('opened');button.setAttribute('aria-expanded','true');button.setAttribute('aria-label','Свернуть жанр: '+title);reel.hidden=false;
  const bar=el('div','mu-reel-bar'),all=el('button','mu-see-all','В зал →');all.type='button';all.dataset.genre=g;all.setAttribute('aria-label','Каталог жанра: '+title);all.onclick=()=>navigateIndex(g,true);
  bar.append(el('span','',code+' / '+title),all);const status=el('p','mu-reel-status','Открываем подборку…');status.setAttribute('role','status');
  const track=el('div','mu-reel');track.setAttribute('aria-label','Записи жанра '+title);reel.replaceChildren(bar,status,track);
  const req=roomJob=deadline();
  try{const r=await page({genre:g},req.sig);if(stamp!==roomSeq||activeGate!==gate)return;
   for(const x of r.items.slice(0,7))track.append(albumTile(library.canonical(x)));status.textContent=r.items.length?'':'В жанровой выдаче пока нет записей.';status.hidden=!!r.items.length;
  }catch{if(stamp!==roomSeq||activeGate!==gate)return;status.textContent='Не удалось открыть подборку. ';const retry=el('button','mu-inline','Повторить');retry.type='button';retry.onclick=()=>openGate(gate);status.append(retry)}
  finally{req.clear();if(roomJob===req)roomJob=null}
 }
 form.addEventListener('submit',e=>{e.preventDefault();saveCriteria();change()});
 search.addEventListener('input',()=>{genre.value='all';saveCriteria();change(380)});
 genre.addEventListener('change',()=>{search.value='';saveCriteria();change()});
 kind.addEventListener('change',()=>{saveCriteria();change()});order.addEventListener('change',paint);
 get('catalog-retry').onclick=()=>run(failed||1);more.onclick=()=>{if(!busy&&hasMore)run(current+1)};
 get('clear').onclick=()=>{search.value='';genre.value='all';kind.value='all';order.value='shelf';saveCriteria();change();search.focus()};
 indexMode.onclick=()=>navigateIndex(null,true);roomMode.onclick=()=>navigateRooms(true);
 artOpt.addEventListener('change',()=>{stash();tileMap.clear();paint();document.dispatchEvent(new Event('music-covers-change'));if(activeGate)openGate(activeGate)});
 window.addEventListener('hashchange',()=>syncRoute());window.addEventListener('popstate',()=>syncRoute());
 document.querySelectorAll('a[href="#music-genres"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();navigateRooms(true);focusTitle()}));
 syncRoute(true);if(location.hash==='#music-genres'||location.hash.startsWith('#album=')){seeds=local();paint()}
 return {redraw:paint};
}
window.ArchiveMusicDiscovery=Object.freeze({mount,lookup,deadline,genres});
})();
