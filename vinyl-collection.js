/* Private listening-room crate. Plain HTML controls remain the source of truth
   for pointer, touch, keyboard and reduced-motion visitors. */
(()=>{
'use strict';
const ui=window.ArchiveVinylUI,lib=window.ArchiveMusicLibrary,id=s=>document.getElementById(s);
const host=id('crate'),notice=id('crate-notice'),tools=id('crate-tools'),toggle=id('crate-arrange'),queue=id('crate-queue');
const el=(tag,c,txt)=>{const a=document.createElement(tag);if(c)a.className=c;if(txt!==undefined)a.textContent=txt;return a};
const button=(txt,fn,cls='control')=>{const b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
const anchor=(txt,href,c='control')=>{const a=el('a',c,txt);a.href=href;return a};
const p2=n=>String(n).padStart(2,'0'),labels={want:'Хочу послушать',listening:'Слушаю'};
let owner='',state='loading',rev=0,all=[],order=[],arrange=false,busy=false,gen=0,ctrl=null,drag=null,ghost=null,mesh=null,dragRAF=0,px=0,py=0;
let clickGuard=0,thTab=[],thRAF=0,observer=null,stamp='';
const seenThumb=new Map();
const visualKey=id=>lib.byId(id);
function msg(txt=''){notice.textContent=txt;notice.hidden=!txt}
function speak(txt){id('crate-live').textContent=txt}
function focusRecord(k,dir){const s=host.querySelector('[data-id="'+k+'"]');if(!s)return;const b=dir?s.querySelector('[data-move="'+dir+'"]:not(:disabled)'):null;(b||s.querySelector('.crate-open'))?.focus({preventScroll:true})}
function makeCover(x){const c=el('span','crate-cover');c.style.setProperty('--ink',x.fg);c.style.setProperty('--stock',x.bg);const picture=lib.art(x,false);lib.decorate(picture,x);c.append(picture,el('b','',x.title));return c}
function model(x,artwork){return {id:x.id,artist:x.artist,title:x.title,year:x.year,color:lib.foil(x),artwork:artwork?.naturalWidth?artwork:undefined}}
function wakeThumb(){
 if(thRAF||!thTab.length||document.hidden)return;
 thRAF=requestAnimationFrame(()=>{
  thRAF=0;
  let slot;
  while(thTab.length){const a=thTab.shift();if(a.isConnected&&!a.querySelector('canvas')){slot=a;break}}
  if(slot){const x=visualKey(slot.dataset.coverId),img=slot.querySelector('img.mu-catalog-cover'),render=window.ArchiveVinylMesh?.thumbnail;
   if(x&&render){if(img&&!img.complete){
    img.addEventListener('load',()=>{if(slot.isConnected){thTab.push(slot);wakeThumb()}},{once:true});
    img.addEventListener('error',()=>{if(slot.isConnected){thTab.push(slot);wakeThumb()}},{once:true});wakeThumb();return;
   }
   const photoKey=x.id+(img?.naturalWidth?':photo':'');let cache=seenThumb.get(photoKey);
    try{if(!cache){cache=render(model(x,img),{width:242,height:199,yaw:-20,pitch:9,roll:-5,pull:.27});if(cache){if(seenThumb.size>=64)seenThumb.delete(seenThumb.keys().next().value);seenThumb.set(photoKey,cache)}}
     if(cache){const s=document.createElement('canvas');s.width=cache.width;s.height=cache.height;s.getContext('2d').drawImage(cache,0,0);s.setAttribute('aria-hidden','true');slot.append(s)}
    }catch{/* CSS sleeve remains fully functional when GPU memory is unavailable. */}
   }
  }
  wakeThumb();
 });
}
function stopThumb(){observer?.disconnect();observer=null;thTab=[];cancelAnimationFrame(thRAF);thRAF=0}
function thumbnails(){
 stopThumb();const cards=host.querySelectorAll('.crate-groove');if(!window.ArchiveVinylMesh?.thumbnail)return;
 if(!('IntersectionObserver' in window)){thTab=[...cards];wakeThumb();return}
 observer=new IntersectionObserver(entries=>{for(const t of entries)if(t.isIntersecting){observer?.unobserve(t.target);thTab.push(t.target)}wakeThumb()},{rootMargin:'45px'});cards.forEach(c=>observer.observe(c));
}
function action(txt,fn,cls){return typeof fn==='string'?anchor(txt,fn,cls):button(txt,fn,cls)}
function bay(code,title,copy,actions,demo=false){
 const wrap=el('section','crate-state'),btns=el('div','crate-state-actions');
 wrap.append(el('small','',code),el('h3','',title),el('p','',copy),btns);
 for(const a of actions)btns.append(action(...a));
 if(demo){const open=button('Осмотреть образец в 3D',()=>ui.inspect(visualKey('pastel-blues'),open));btns.append(open)}return wrap;
}
function slot(entry,n){
 const x=visualKey(entry.albumId),li=el('li','crate-slot'),op=button('',e=>{
   if(performance.now()<clickGuard){e.preventDefault();return}
   if(owner!==ui.token())return load();
   ui.inspect(x,op,entry);
  },'crate-open');
 li.dataset.id=x.id;op.setAttribute('aria-label','Осмотреть '+x.artist+' · '+x.title+', '+(entry.score==null?'без оценки':ui.num(entry.score)+' из 110'));
 const art=el('span','crate-groove');art.setAttribute('aria-hidden','true');art.dataset.coverId=x.id;art.append(makeCover(x));
 const meta=el('span','crate-meta');meta.append(el('strong','crate-name',x.title),el('span','crate-artist',x.artist),el('span','crate-score',entry.score==null?'Без оценки':ui.num(entry.score)+' / 110'));
 op.append(el('span','crate-index','LP / '+p2(n+1)),art,meta);li.append(op);
 op.addEventListener('pointerdown',e=>down(e,entry,op));op.addEventListener('pointermove',motion);op.addEventListener('pointerup',e=>up(e,true));op.addEventListener('pointercancel',e=>up(e,false));op.addEventListener('lostpointercapture',e=>{if(e.target===op)up(e,false)});
 op.addEventListener('keydown',e=>{if(arrange&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();shift(x.id,n+(e.key==='ArrowLeft'?-1:1))}});
 if(arrange){
  const moves=el('span','crate-shift');
  for(const [key,d,txt,desc] of [['earlier',-1,'←','раньше'],['later',1,'→','позже']]){const move=button(txt,()=>shift(x.id,n+d,key),'crate-move');move.dataset.move=key;move.disabled=busy||n+d<0||n+d>=order.length;move.setAttribute('aria-label','Передвинуть '+x.title+' '+desc);moves.append(move)}
  li.append(moves);
 }
 return li;
}
function draw(k='',dir=''){
 stopThumb();const listened=state==='ready'&&order.length>0;
 tools.hidden=!listened;toggle.disabled=busy||order.length<2;toggle.setAttribute('aria-pressed',String(arrange));toggle.textContent=arrange?'Готово':'Расставить';
 id('crate-hint').textContent=arrange?'Перетаскивай конверты или используй стрелки. Каждая перестановка сохраняется.':'Нажми на конверт для осмотра. Потяни в сторону, чтобы передвинуть.';
 id('crate-counter').textContent=state==='ready'?p2(order.length)+' LP':'';
 host.classList.toggle('arranging',arrange);host.setAttribute('aria-busy',String(state==='loading'||busy));
 if(listened){const grid=el('ol','crate-grid');grid.setAttribute('aria-label','Прослушанные альбомы в твоём порядке');
  const records=new Map(all.map(e=>[e.albumId,e]));order.forEach((v,n)=>grid.append(slot(records.get(v),n)));host.replaceChildren(grid);thumbnails();if(k)focusRecord(k,dir)}
 else if(state==='guest')host.replaceChildren(bay('Закрытый фонд','Чья это стойка?','Войди через киноархив, чтобы увидеть свои пластинки, затем вернись сюда.',[['Войти в архив','cinema.html?from=archive','control primary'],['Каталог альбомов','music.html#album-index','control']],true));
 else if(state==='error')host.replaceChildren(bay('Фонд недоступен','Стойка не загрузилась.','Проверь соединение и попробуй снова. Твои отметки не удалены.',[['Повторить',()=>load(),'control primary']]));
 else if(state==='ready')host.replaceChildren(bay('Свободное место','Пока ни одного конверта.','Открой альбом в фонотеке и выбери «Прослушано». Оценка необязательна.',[['Выбрать альбом','music.html#album-index','control primary']],true));
 else host.replaceChildren(bay('Личный фонд','Открываем стойку…','',[]));
 const pending=state==='ready'?all.filter(e=>!!labels[e.status]):[],list=queue.querySelector('ul');list.replaceChildren();queue.hidden=!pending.length;
 for(const e of pending){const x=visualKey(e.albumId),l=el('li');const a=anchor('','music.html#album='+x.id,'');a.append(el('span','',x.artist+' · '+x.title),el('small','',labels[e.status]));l.append(a);list.append(l)}
}
function apply(d){rev=d.revision;all=d.entries;order=all.filter(e=>e.status==='listened').sort((a,b)=>a.position-b.position).map(e=>e.albumId);state='ready';stamp=JSON.stringify(d);if(order.length<2)arrange=false}
function reset(){ui.close();endDrag();stopThumb();seenThumb.clear();rev=0;all=[];order=[];arrange=false;busy=false;stamp='';msg('')}
async function load({message='',soft=false}={}){
 const next=ui.token(),changed=next!==owner;const generation=++gen;ctrl?.abort();ctrl=new AbortController();
 if(changed||!soft){reset();owner=next;state=owner?'loading':'guest';draw();msg(message)}else if(!next){return}
 if(!owner)return;
 try{const d=await ui.request('',undefined,ctrl.signal);if(generation!==gen||owner!==ui.token())return;
  if(!soft||stamp!==JSON.stringify(d)){apply(d);busy=false;draw()}if(message)msg(message);
 }catch(e){if(generation!==gen)return;
  if(e.status===401){reset();state='guest';draw()}
  else if(soft&&state==='ready'){msg('Связь прервалась. Показана последняя загруженная расстановка.')}
  else{reset();state='error';draw()}
 }
}
toggle.addEventListener('click',()=>{if(busy)return;arrange=!arrange;draw();toggle.focus({preventScroll:true})});
async function shift(k,dest,dir=''){
 if(busy||state!=='ready'||!order.includes(k)||!Number.isInteger(dest)||dest<0||dest>=order.length)return;
 if(owner!==ui.token())return load();
 const from=order.indexOf(k);if(dest===from)return;ctrl?.abort();ctrl=new AbortController();const original=order.slice(),generation=++gen;
 const desired=order.slice();desired.splice(from,1);desired.splice(dest,0,k);order=desired;busy=true;msg('Сохраняем расстановку…');draw(k,dir);
 try{const d=await ui.request('/order',{revision:rev,ids:desired},ctrl.signal);
  if(generation!==gen||owner!==ui.token())return;apply(d);busy=false;draw(k,dir);msg('Порядок сохранён.');speak('Позиция '+(order.indexOf(k)+1)+' из '+order.length+'.');
 }catch(e){if(generation!==gen)return;
  if(e.status===409){await load({message:'Порядок изменился в другой вкладке. Загружена свежая версия. При необходимости повтори перенос.'});return}
  if(e.status===401){reset();state='guest';draw();return}
  order=original;busy=false;draw(k,dir);msg('Не удалось подтвердить перестановку. Проверь соединение и попробуй снова.');
 }
}
function down(e,entry,b){
 if(busy||drag||e.button!==0||order.length<2||owner!==ui.token())return;
 drag={pid:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,entry,b,src:order.indexOf(entry.albumId),dest:order.indexOf(entry.albumId),live:false};
 // Capture once the gesture becomes an actual lift. Plain clicks still activate the native button.
}
function beginDrag(e){
 const d=drag;d.live=true;d.b.setPointerCapture(e.pointerId);d.b.closest('.crate-slot').dataset.lift='true';const x=visualKey(d.entry.albumId);
 ghost=el('div','crate-flight');ghost.setAttribute('aria-hidden','true');document.body.append(ghost);ghost.append(makeCover(x));let m=null;
 try{m=window.ArchiveVinylMesh?.mount(ghost,{...model(x,d.b.querySelector('img.mu-catalog-cover')),onFallback:()=>{mesh=null;if(ghost&&!ghost.querySelector('.crate-cover'))ghost.append(makeCover(x))}})}catch{}
 mesh=m;if(mesh){ghost.querySelector('.crate-cover')?.remove();mesh.pose({yaw:-18,pitch:10,roll:-5,pull:.28})}
}
function moveGhost(){dragRAF=0;if(!drag?.live||!ghost)return;const w=ghost.offsetWidth||150;ghost.style.transform='translate3d('+Math.round(px-w*.5)+'px,'+Math.round(py-w*.64)+'px,0)';
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches,dx=still?0:px-drag.lastX,dy=still?0:py-drag.lastY;mesh?.pose({yaw:-17+Math.max(-20,Math.min(20,dx*.32)),pitch:9+Math.max(-12,Math.min(12,dy*.28)),roll:Math.max(-11,Math.min(11,dx*.15)),pull:.28});drag.lastX=px;drag.lastY=py;
}
function motion(e){
 if(!drag||e.pointerId!==drag.pid)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.live){if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;if(e.pointerType==='touch'&&!arrange&&Math.abs(dy)>Math.abs(dx)*.95){endDrag();return}beginDrag(e)}
 px=e.clientX;py=e.clientY;if(!dragRAF)dragRAF=requestAnimationFrame(moveGhost);
 const hit=document.elementFromPoint(px,py)?.closest('.crate-slot');
 if(hit&&host.contains(hit)){const dest=order.indexOf(hit.dataset.id);if(dest>=0&&dest!==drag.dest){host.querySelector('[data-over]')?.removeAttribute('data-over');drag.dest=dest;if(dest!==drag.src){hit.dataset.over='true';hit.dataset.side=dest>drag.src?'after':'before'}}}
 if(e.cancelable)e.preventDefault();
}
function endDrag(){const d=drag;drag=null;if(d){try{if(d.b.hasPointerCapture(d.pid))d.b.releasePointerCapture(d.pid)}catch{}d.b.closest('.crate-slot')?.removeAttribute('data-lift')}
 host.querySelector('[data-over]')?.removeAttribute('data-over');cancelAnimationFrame(dragRAF);dragRAF=0;mesh?.dispose();mesh=null;ghost?.remove();ghost=null}
function up(e,commit){if(!drag||e.pointerId!==drag.pid)return;const d=drag;endDrag();if(d.live){clickGuard=performance.now()+450;if(commit&&d.dest!==d.src)shift(d.entry.albumId,d.dest)}}
window.addEventListener('pointerup',e=>up(e,true));window.addEventListener('pointercancel',e=>up(e,false));window.addEventListener('blur',endDrag);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){endDrag();clickGuard=performance.now()+350}});
window.addEventListener('storage',e=>{if(!e.key||e.key==='rated_token')load()});
window.addEventListener('pagehide',()=>{gen++;ctrl?.abort();reset();owner='';state='loading';draw()});
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){endDrag();return}wakeThumb();if(owner!==ui.token())load();else if(!busy&&!drag&&!document.getElementById('vinyl-viewer'))load({soft:true})});load();
})();
