/* A public bibliographic index. The user's profile/token/notes never go to
   the catalogue. Fetch genre results only when that drawer is opened. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const el=(tag,cls='',txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const valid=id=>/^OL[1-9]\d{0,13}W$/.test(id||'');
 const defaults=[['all','Все жанры'],['fiction','Художественная проза'],['fantasy','Фэнтези'],['sci-fi','Фантастика'],['mystery','Детективы'],['romance','Любовные романы'],['horror','Ужасы'],['history','История'],['biography','Биографии'],['poetry','Поэзия'],['adventure','Приключения'],['nonfiction','Нон-фикшн'],['children','Для детей']];
 const romans=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
 function item(raw,genre=''){
   if(!raw||!valid(raw.id)||typeof raw.title!=='string'||!raw.title.trim())return null;
   const author=typeof raw.author==='string'?raw.author.trim().slice(0,200):'';
   return {id:raw.id,title:raw.title.trim().slice(0,350),author:author||'Автор не указан',rawAuthor:author,year:Number.isInteger(Number(raw.year))&&Number(raw.year)>0?Number(raw.year):null,genre:genre||'Мировой каталог',themes:'',i:14,catalog:true,coverId:Number.isSafeInteger(raw.coverId)&&raw.coverId>0?raw.coverId:null,copy:'Библиографическая карточка произведения из Open Library. У разных изданий могут отличаться перевод, обложка и оформление переплёта.',source:'https://openlibrary.org/works/'+raw.id};
 }
 function workCover(book){return {provider:'openlibrary-work',key:book.id,coverId:book.coverId,title:book.title,source:'https://openlibrary.org/works/'+book.id,showCover:true};}
 async function api(path,signal){
   const response=await fetch('/api/catalog/books'+path,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});
   if(!response.ok){const e=Error('catalogue');e.status=response.status;throw e;}return response.json();
 }
 async function deadline(path,ctl){const t=setTimeout(()=>ctl.abort(),16000);try{return await api(path,ctl.signal)}finally{clearTimeout(t)}}
 const pageOf=(q,genre,page,ctl)=>deadline('?'+new URLSearchParams({q,genre,page:String(page)}),ctl);
 function mount({show,localSearch,localReset,localMatches,isShelf}){
   const root=$('book-discovery'),online=$('book-online'),grid=$('book-online-grid'),status=$('book-catalog-status'),q=$('query');
   const known=new Map(),drawers=new Map(),cache=new Map();
   let mode='home',genre='all',page=0,search='',ctrl=null,seq=0,timer=0,seen=new Set(),genres=defaults,openId='',drawerCtrl=null,drawerSeq=0,moreGenres=false,origin=null;
   const matches=$('book-curated-matches'),hitList=$('book-curated-hits');
   function paintMatches(term,g){
     const rows=term&&g==='all'?localMatches(term):[];
     matches.hidden=!rows.length;hitList.replaceChildren();
     for(const b of rows){const a=el('button','cinema-btn',b.title+' · '+b.author+' ↗');a.type='button';a.dataset.bookId=b.id;a.onclick=()=>show(b);hitList.append(a)}
   }
   const label=id=>genres.find(g=>g[0]===id)?.[1]||'Все жанры';
   function remember(b){if(!b)return null;known.delete(b.id);known.set(b.id,b);if(known.size>420)known.delete(known.keys().next().value);return b}
   function card(b){
     const n=el('button','book');n.type='button';n.dataset.bookId=b.id;n.setAttribute('aria-label','Открыть: '+b.title);
     const cover=el('span','book-poster cinema-frame');cover.setAttribute('aria-hidden','true');
     archiveEditionCover.art(cover,b.id,b.title,true,workCover(b));
     const cap=el('span','book-caption'),foot=el('span','book-bot');
     foot.append(el('span','',b.year?String(b.year):'Open Library'),el('span','','↗'));
     cap.append(el('strong','book-title',b.title),el('span','book-author',b.author),foot);n.append(cover,cap);n.onclick=()=>show(b);
     return n;
   }
   function parsed(data,g){if(!data||!Array.isArray(data.items)||typeof data.hasMore!=='boolean')throw Error('format');
     return {rows:data.items.map(raw=>remember(item(raw,g==='all'?'':label(g)))).filter(Boolean),more:data.hasMore};}
   function msg(e){if(e?.status===429)return 'Каталог получает слишком много запросов. Подожди немного и повтори.';
     if(e?.status===400)return 'Каталог не принял запрос. Проверь название или ISBN.';
     return 'Не удалось получить ответ от книжного каталога. Попробуй ещё раз. Подборка архива и твоя полка остаются доступны.';}
   async function load(append=false){
     const id=++seq,p=append?page+1:1,ctl=new AbortController();ctrl?.abort();ctrl=ctl;
     const previous=append?grid.children.length:0;
     if(!append){seen.clear();grid.replaceChildren();page=0}
     $('book-catalog-more').hidden=true;$('book-catalog-retry').hidden=true;grid.setAttribute('aria-busy','true');
     status.textContent=append?'Открываем следующую страницу…':'Ищем в мировом каталоге…';
     try{
       const d=parsed(await pageOf(search,genre,p,ctl),genre);if(id!==seq||mode!=='results')return;
       for(const b of d.rows){if(!seen.has(b.id)){seen.add(b.id);grid.append(card(b))}}
       page=p;const n=seen.size;
       status.textContent=n?'Книг в выдаче: '+n+(d.more?' · Есть продолжение.':' · Конец выдачи.'):'Книги не найдены. Проверь написание, поищи на языке оригинала или выбери другой жанр.';
       $('book-catalog-more').hidden=!d.more;
       if(append&&grid.children.length>previous)grid.children[previous].focus({preventScroll:true});
     }catch(e){if(id!==seq||mode!=='results')return;status.textContent=msg(e);$('book-catalog-retry').hidden=false;$('book-catalog-retry').onclick=()=>load(append)}
     finally{if(id===seq){grid.removeAttribute('aria-busy');ctrl=null}}
   }
   function urlFor(text,g){const url=new URL(location.href);url.searchParams.delete('book');url.searchParams.set('fond','books');if(text)url.searchParams.set('q',text);else url.searchParams.delete('q');if(g!=='all')url.searchParams.set('genre',g);else url.searchParams.delete('genre');url.hash='catalog';return url;}
   function catalog(text,g='all',action='push',source=null){
     clearTimeout(timer);if(isShelf())return;
     const prev=mode;const normalized=String(text||'').trim().slice(0,160);
     if(prev==='results'&&normalized===search&&g===genre&&action!=='restore'&&ctrl&&grid.hasAttribute('aria-busy'))return;
     if(prev!=='results'){origin=source||document.activeElement;drawerSeq++;drawerCtrl?.abort();drawerCtrl=null}
     search=normalized;genre=genres.some(x=>x[0]===g)?g:'all';mode='results';
     if(action==='restore'||action==='push'&&source!==q)q.value=search;
     $('book-remote-genre').value=genre;const h=$('book-online-heading');h.textContent=search?'Поиск: '+search:genre==='all'?'Все книги':label(genre);
     root.hidden=true;online.hidden=false;$('book-local').hidden=true;paintMatches(search,genre);
     if(action!=='restore'){const url=urlFor(search,genre);try{(prev==='results'?history.replaceState:history.pushState).call(history,{bookWorld:true},'',url)}catch{}}
     if(action==='push'&&source!==q){h.focus({preventScroll:true});online.scrollIntoView({block:'start',behavior:'instant'})}
     void load();
   }
   function home({focus=false,update=true}={}){
     clearTimeout(timer);const was=mode==='results';++seq;ctrl?.abort();ctrl=null;mode='home';search='';genre='all';page=0;q.value='';q.setCustomValidity('');online.hidden=true;root.hidden=isShelf();$('book-local').hidden=false;grid.replaceChildren();seen.clear();
     localReset();if(update){const u=new URL(location.href);if(u.searchParams.get('fond')==='books'){u.searchParams.delete('fond');u.searchParams.delete('q');u.searchParams.delete('genre');try{history.replaceState(null,'',u)}catch{}}}
     if(was&&openId&&!isShelf()){const id=openId;const d=drawers.get(id);if(d&&!d.loaded)void openGenre(id,true);}
     if(focus){const target=origin?.isConnected&&!origin.closest('[hidden]')?origin:$('book-all-world');target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',behavior:'instant'})}
   }
   function fromUrl(){
     if(isShelf())return;const u=new URL(location.href);
     if(u.hash.startsWith('#book=')||u.searchParams.get('book'))return;
     if(u.searchParams.get('fond')==='books'){
       const qq=u.searchParams.get('q')||'',gg=u.searchParams.get('genre')||'all';
       if(mode!=='results'||search!==qq||genre!==gg)catalog(qq,gg,'restore');
     }else if(mode==='results')home({focus:true,update:false});
   }
   async function openGenre(id,force=false){
     const d=drawers.get(id);if(!d)return;
     const close=()=>{++drawerSeq;drawerCtrl?.abort();drawerCtrl=null;if(openId){const old=drawers.get(openId);old.header.setAttribute('aria-expanded','false');old.panel.hidden=true}openId='';};
     if(openId===id&&!force){close();return}close();openId=id;
     const run=++drawerSeq;d.header.setAttribute('aria-expanded','true');d.panel.hidden=false;
     if(d.loaded)return;d.feedback.textContent='Открываем полку…';d.retry.hidden=true;
     const c=new AbortController();drawerCtrl=c;
     try{
       let data=cache.get(id);if(!data){data=parsed(await pageOf('',id,1,c),id);if(run!==drawerSeq)return;cache.set(id,data);}
       if(run!==drawerSeq)return;d.loaded=true;
       d.strip.replaceChildren(...data.rows.slice(0,8).map(card));d.feedback.textContent=data.rows.length?'Книги на этой полке · '+Math.min(8,data.rows.length):'Сейчас по этому жанру нет записей.';
     }catch(e){if(run!==drawerSeq)return;d.feedback.textContent=msg(e);d.retry.hidden=false}
     finally{if(run===drawerSeq)drawerCtrl=null}
   }
   function setup(){
     const wrap=$('book-genres');const sel=$('book-remote-genre');wrap.replaceChildren();sel.replaceChildren();drawers.clear();
     genres.forEach(([id,name],i)=>{
       const opt=el('option','',name);opt.value=id;sel.append(opt);if(id==='all')return;
       const section=el('article','folio-unit'),header=el('button','folio-gate'),panel=el('div','folio-panel');
       section.hidden=i>6&&!moreGenres;header.type='button';header.dataset.genre=id;header.dataset.openLabel='−  '+name+' · закрыть полку';
       header.setAttribute('aria-expanded','false');header.setAttribute('aria-label',name+' · жанровая полка');panel.id='folio-panel-'+id;header.setAttribute('aria-controls',panel.id);
       const left=el('span','folio-left'),right=el('span','folio-right');left.setAttribute('aria-hidden','true');right.setAttribute('aria-hidden','true');
       left.append(el('small','','EX LIBRIS'),el('b','',romans[i-1]||String(i)));right.append(el('small','','ОТКРЫТЬ   ↗'),el('b','',name));header.append(left,right);
       const feedback=el('p','folio-feedback'),retry=el('button','cinema-btn','Повторить'),all=el('button','cinema-btn','Все книги жанра →'),strip=el('div','folio-strip'),actions=el('div','folio-actions');
       feedback.setAttribute('role','status');strip.setAttribute('aria-label','Книги: '+name);
       retry.type=all.type='button';retry.hidden=true;retry.onclick=()=>openGenre(id,true);all.dataset.allGenre=id;all.onclick=()=>catalog('',id,'push',all);
       actions.append(all,retry);panel.hidden=true;panel.append(feedback,strip,actions);section.append(header,panel);wrap.append(section);
       drawers.set(id,{header,panel,feedback,strip,retry,loaded:false,section});header.onclick=()=>openGenre(id);
     });
     sel.value=genre;
   }
   setup();
   // Keys and labels are intentionally constant: the same atlas works offline.
   const more=$('book-genre-toggle');more.onclick=()=>{moreGenres=!moreGenres;const extra=[...drawers.values()].slice(6);if(!moreGenres&&extra.some(x=>x.header.dataset.genre===openId)){void openGenre(openId)}for(const d of extra)d.section.hidden=!moreGenres;more.setAttribute('aria-expanded',String(moreGenres));more.textContent=moreGenres?'Свернуть указатель ↑':'Ещё жанры ↓';if(moreGenres)extra[0]?.header.focus({preventScroll:true})};
   $('book-all-world').onclick=e=>catalog('','all','push',e.currentTarget);
   $('book-catalog-more').onclick=()=>load(true);
   $('book-remote-genre').onchange=e=>catalog(q.value,e.target.value,'push',e.currentTarget);
   $('book-catalog-return').onclick=()=>{if(history.state?.bookWorld)history.back();else home({focus:true})};
   const submit=()=>{
     clearTimeout(timer);if(isShelf()){localSearch();return}
     if(q.value.trim().length===1){q.setCustomValidity('Введи как минимум два символа.');q.reportValidity();return}
     q.setCustomValidity('');catalog(q.value,mode==='results'?genre:'all','push',q);
   };
   $('book-search-form').onsubmit=e=>{e.preventDefault();submit()};
   q.oninput=()=>{q.setCustomValidity('');clearTimeout(timer);if(isShelf()){localSearch();return}
     // Cancel stale requests immediately; a slow old result cannot replace the new query.
     ++seq;ctrl?.abort();ctrl=null;
     const text=q.value.trim();
     if(!text){home();return}
     if(text.length<2){status.textContent='Введи как минимум два символа.';if(mode==='results'){grid.replaceChildren();grid.removeAttribute('aria-busy');$('book-catalog-more').hidden=true;$('book-catalog-retry').hidden=true}return}
     timer=setTimeout(()=>catalog(text,mode==='results'?genre:'all','input',q),450);
   };
   window.addEventListener('popstate',fromUrl);
   return {
     fromUrl,known:id=>known.get(id)||null,
     onShelf(v){home();root.hidden=v;online.hidden=true;$('book-source-note').hidden=v;$('book-curated-title').hidden=v;$('book-search-label').textContent=v?'Поиск по моему формуляру':'Название, автор или ISBN';q.placeholder=v?'Название или автор':'Например, «Дюна» или Ursula Le Guin';},
     async resolve(id){const cached=known.get(id);if(cached)return cached;if(!valid(id))return null;const ctl=new AbortController();return remember(item((await deadline('/'+id,ctl)).item));}
   };
 }
 window.archiveBookCatalog=Object.freeze({mount,item,valid,workCover});
})();
