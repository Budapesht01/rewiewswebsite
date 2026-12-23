/* THE ARCHIVE · EX LIBRIS. Geometry is real CSS perspective; rendering is local.
   Private data is held only in this page's memory. No analytics, storage writes or third-party assets. */
(() => {
'use strict';
const $=id=>document.getElementById(id), rows=$('rows'), cabinet=$('cabinet'), dlg=$('dossier');
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}), dates=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const palettes=[['#633c38','#a07462','#f0d7a4'],['#374a3b','#788061','#e6dab9'],['#35404e','#6b7b87','#e9d7af'],['#b59d73','#d7bd94','#28251a'],['#715434','#a98b59','#f5e1b4'],['#403c4b','#836e7c','#e9d6bb'],['#833f31','#b47a5c','#fff0ca'],['#3d5150','#788e7e','#efe2b9'],['#6a6051','#a69b83','#fff0cf'],['#40372d','#90795a','#ead3a3']];
const emblems=[
'M2 16q5-6 10-2q3-5 8-7q0 7-5 10q-6 4-13-1zm5 3q4 3 10 0M5 10l2 3',
'M12 2l8 13-8 7-8-7zm0 2v15M5 14h14',
'M3 18q3-10 15-12q-1 13-15 12zm1-1L17 7m-6 6 1-4m-2 6 4 0M4 20l2-4',
'M4 19l8-15 8 15zm3-1 5-9 5 9m-6-4 3 0',
'M4 14q4-6 8 0t8 0M4 18q4-6 8 0t8 0M7 8h10m-5-5v7',
'M4 8l8-4 8 4-8 4zm0 1v7l8 4 8-4V9m-8 4v7',
'M3 12q9-13 18 0q-9 10-18 0zm6 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
'M4 19l8-15 8 15M4 19q8-10 16 0M8 11l4 4 4-4'
];
function sigil(i){const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','sigil');s.setAttribute('aria-hidden','true');s.setAttribute('focusable','false');p.setAttribute('d',emblems[i%emblems.length]);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');p.setAttribute('stroke-width','1');s.append(p);return s}
function jacketPlate(id,foil){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 48');svg.setAttribute('class','jacket-plate');svg.setAttribute('aria-hidden','true');const line=(d,thickness=.65,opacity=1)=>{const a=document.createElementNS(ns,'path');a.setAttribute('d',d);a.setAttribute('fill','none');a.setAttribute('stroke','currentColor');a.setAttribute('stroke-width',thickness);a.setAttribute('opacity',opacity);a.setAttribute('stroke-linecap','round');svg.append(a)};line('M3 9v29m94-29v29M8 3h83M9 44h82M6 22h7m74 0h7',.5,.7);for(let i=0;i<7;i++){const y=30+i*1.6;line('M7 '+y+'q8 -3 16 -1t17 0t17 1t18 0t18 -1',.37,.7)}if(id==='L001'){line('M15 22q6 1 11-2 8-7 22-7 16 0 25 8 4 3 10 1l8-6q1 7-6 10l5 4q-7 1-13-3-15 5-30 4-23 0-32-9Z',1.25);line('M26 23q18 8 43 2m-31-9q15-4 26 3m-12 5 7 9 3-7M41 14q-1-8-7-8m7 7q4-8 9-5',.7)}else if(foil%3===0){line('M12 30l22-21 11 13 14-15 28 24M17 29l17-16-5 10 5-3 6 6m5-4 14-12-6 13 7-5 9 9');line('M18 12a5 5 0 1 0 0 .1',.7)}else if(foil%3===1){line('M19 30q12-19 31-20t33 19M23 27q15-14 30-14t27 12M28 22l13 3 19-16 15 13M37 14l3 11 12 4 9-20m-21 14 2 2-2 2-2-2zm19-15 2 2-2 2-2-2z');line('M51 4v5m-2-3h4m31 8v5m-2-3h4',.65)}else{line('M24 33q13-19 33-26M31 25q-11-3-9-11 13 1 11 9m2-2q3-12 16-9-4 10-15 11m6-10Q33 6 39 5q8 1 7 6M51 11q4-6 12-6-2 8-12 8M45 31q9-14 24-19m-14 11q-5-5-4-10 8 3 7 8m1 0q5-7 13-6-3 7-12 8');}return svg}
function hash(id){let n=2166136261;for(const c of id){n^=c.charCodeAt(0);n=Math.imul(n,16777619)}return n>>>0}
function geometry(id){const x=hash(id),small=innerWidth<600;return {w:(small?37:45)+((x>>>9)%14),h:(small?132:166)+((x>>>14)%53),foil:x%emblems.length,palette:palettes[x%palettes.length],style:(x>>>6)%4}}
function paint(n,g){const [cloth,light,ink]=g.palette;for(const [k,v] of Object.entries({cloth,light,ink,w:g.w+'px',h:g.h+'px'}))n.style.setProperty('--'+k,v);n.dataset.cut=g.style}
const score=b=>typeof b.score==='number'&&Number.isFinite(b.score)?fmt.format(b.score):'—';
const number=n=>String(n).padStart(2,'0');
const countBooks=n=>n+' '+(n%10===1&&n%100!==11?'книга':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'книги':'книг');
const roman=n=>{if(n>39)return String(n);return ['','X','XX','XXX'][Math.floor(n/10)]+['','I','II','III','IV','V','VI','VII','VIII','IX'][n%10]};
const readToken=()=>{try{return localStorage.getItem('rated_token')||''}catch{return ''}};
let state='boot', revision=0, items=new Map(), baseline=[], order=[], mode=false, selected='', busy=false, currentToken='', epoch=0, requestController=null, drag=null, suppressClick=false, wakeTimer, focusAfterDialog='', checkSize=0, queuedLayout=0, refreshNeeded=false, errText='';
/* A book is a closed six-sided case, not a flattened picture. Only the book in
   hand is built in full; the other thousand slots can stay inexpensive spines. */
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)), mix=(a,b,t)=>a+(b-a)*t, ease=t=>1-(1-t)**3;
let flight=null, inspectDrag=null, turn=0, turnX=-8, specimenBook=null, turnFrame=0;
function solid(id,h,thickness){
  const b=items.get(id),g=geometry(id),w=Math.round(h*.675),d=Math.round(thickness);
  const el=make('div','solid-book');paint(el,g);for(const [k,v] of Object.entries({bw:w,bh:h,bd:d}))el.style.setProperty('--'+k,v+'px');
  el.setAttribute('aria-hidden','true');
  const face=(name)=>{const f=make('div','solid-face face-'+name);f.dataset.face=name;el.append(f);return f};
  const front=face('front'),back=face('back'),sp=face('spine'); face('fore');face('head');face('tail');
  const title=make('strong','solid-title',b.title),pen=document.createElement('canvas').getContext('2d');
  if(pen){pen.font='600 16px Georgia,"Times New Roman",serif';const longest=Math.max(1,...b.title.split(/\s+/).map(word=>pen.measureText(word).width));title.style.fontSize=clamp(Math.floor(160*(w*.76-4)/longest)/10,9,clamp(innerWidth*.024,12,16))+'px'}
  front.append(make('span','solid-kicker','ЧИТАТЕЛЬСКИЙ ФОНД'),jacketPlate(id,g.foil),title,make('small','solid-author',b.author||'EX LIBRIS'));
  back.append(make('span','solid-kicker','THE ARCHIVE'),sigil(g.foil),make('span','solid-stamp','EX LIBRIS'),make('small','solid-inventory','№ '+number(order.indexOf(id)+1)));
  sp.append(sigil(g.foil),make('span','solid-spine-title',b.title),make('span','solid-rating',score(b)));
  return {el,w,h,d};
}
function rotateBook(m,v){m.el.style.transform='translateZ('+v.z+'px) rotateZ('+v.rz+'deg) rotateX('+v.rx+'deg) rotateY('+v.ry+'deg) scale3d('+v.s+','+v.s+','+v.s+')'}
function shelfPose(m,r){return {x:r.left+r.width/2,y:r.top+r.height/2,z:-m.w/2,rx:0,ry:90,rz:0,s:1}}
function blend(a,b,t){const o={};for(const k of Object.keys(a))o[k]=mix(a[k],b[k],t);return o}
function drawFlight(f,p){f.pose=p;f.stage.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';rotateBook(f.model,p);const lift=clamp((p.z+f.model.w/2)/125,0,1);f.shadow.style.transform='translate3d('+p.x+'px,'+(p.y+f.model.h*.48+15*lift)+'px,0) scale('+(0.46+lift*.6)+','+(0.7+lift*.6)+')';f.shadow.style.opacity=String(.16+lift*.23)}
function clearFlight(){const f=flight;if(!f)return;flight=null;cancelAnimationFrame(f.frame);f.anchor?.classList.remove('in-hand');f.layer.remove();if(dlg.classList.contains('receiving')){dlg.classList.remove('receiving');$('specimen').classList.remove('receiving')}}
function createFlight(id,r,phase,anchor=null,parent=document.body){
  clearFlight();const layer=make('div','book-flight'),stage=make('div','flight-stage'),shadow=make('i','flight-shadow');layer.dataset.phase=phase;layer.setAttribute('aria-hidden','true');layer.inert=true;
  const model=solid(id,r.height,r.width);stage.append(model.el);layer.append(shadow,stage);parent.append(layer);
  const f={id,model,layer,stage,shadow,anchor,pose:null,frame:0};flight=f;anchor?.classList.add('in-hand');drawFlight(f,shelfPose(model,r));return f;
}
function tweenFlight(f,to,ms,done,arc=0){cancelAnimationFrame(f.frame);const start=performance.now(),from={...f.pose};function frame(now){if(flight!==f)return;const t=clamp((now-start)/ms,0,1),p=blend(from,to,ease(t));p.y-=arc*Math.sin(Math.PI*t);drawFlight(f,p);if(t<1)f.frame=requestAnimationFrame(frame);else done?.()}f.frame=requestAnimationFrame(frame)}
function cleanupTurn(){cancelAnimationFrame(turnFrame);turnFrame=0;inspectDrag=null;specimenBook=null}
function poseInHand(m,centerX,centerY,angle=28){return {x:centerX,y:centerY-13,z:47,rx:-12,ry:angle,rz:-4,s:1.04}}
function openFromSpine(id,btn){
  if(!btn||reduced.matches){displayDetail(id);return}
  const source=btn.closest('.book-slot'),r=source.getBoundingClientRect();
  const old=flight?.id===id?{...flight.pose}:null;clearFlight();
  displayDetail(id);
  const dst=$('specimen').querySelector('.turn-stage').getBoundingClientRect(),endModel=specimenBook;
  const f=createFlight(id,r,'open',source,dlg);if(old)drawFlight(f,old);
  dlg.classList.add('receiving');$('specimen').classList.add('receiving');
  const start=performance.now(),from={...f.pose},dest={x:dst.left+dst.width/2,y:dst.top+dst.height/2,z:0,rx:turnX,ry:turn,rz:-2,s:endModel.h/f.model.h};
  // Separate pulling a volume out from carrying it to the reading table.
  const hinge=poseInHand(f.model,mix(from.x,dest.x,.16),mix(from.y,dest.y,.15)-13,43);
  function openFrame(now){if(flight!==f||!dlg.open)return;const t=clamp((now-start)/460,0,1),first=t<=.44;const p=first?blend(from,hinge,ease(t/.44)):blend(hinge,dest,(t-.44)/.56 < .5?2*((t-.44)/.56)**2:1-(-2*((t-.44)/.56)+2)**2/2);if(!first)p.y-=8*Math.sin(Math.PI*(t-.44)/.56);drawFlight(f,p);if(t<1)f.frame=requestAnimationFrame(openFrame);else clearFlight()}f.frame=requestAnimationFrame(openFrame);
}
function landing(id,preferred){
  const f=flight,btn=getButton(id);if(!f||!btn||reduced.matches){clearFlight();return}
  f.anchor?.classList.remove('in-hand');f.anchor=btn.closest('.book-slot');f.anchor.classList.add('in-hand');f.layer.dataset.phase='return';
  const d=f.anchor.getBoundingClientRect(),to=shelfPose(f.model,d);if(preferred)drawFlight(f,preferred);
  tweenFlight(f,to,265,clearFlight,8);
}
function initSpecimen(id){
  cleanupTurn();const host=$('specimen');host.removeAttribute('aria-hidden');const b=items.get(id),g=geometry(id);
  const stage=make('div','turn-stage'),area=make('div','turn-area');stage.setAttribute('aria-hidden','true');area.append(stage);
  specimenBook=solid(id,innerWidth<470?148:innerWidth<681?161:218,Math.round((innerWidth<681?24:32)+(g.w%9)));
  stage.append(specimenBook.el);turn=24;turnX=-8;function apply(){if(specimenBook)rotateBook(specimenBook,{z:0,rx:turnX,ry:turn,rz:-2,s:1})}apply();
  const bar=make('div','turn-controls'),legend=make('span','turn-label','Осмотр  /  360°');bar.setAttribute('role','group');bar.setAttribute('aria-label','Осмотр переплёта');
  const step=(delta)=>{if(!specimenBook)return;clearFlight();cancelAnimationFrame(turnFrame);const initial=turn,target=turn+delta,began=performance.now();if(reduced.matches){turn=target;apply();return}function anim(t){if(!specimenBook)return;const p=clamp((t-began)/190,0,1);turn=mix(initial,target,ease(p));apply();if(p<1)turnFrame=requestAnimationFrame(anim)}turnFrame=requestAnimationFrame(anim)};
  const button=(name,dir,delta)=>{const el=make('button','turn-'+dir);el.type='button';el.setAttribute('aria-label',name);el.title=name;el.textContent=dir==='left'?'‹':'›';el.onclick=()=>step(delta);return el};
  const left=button('Повернуть влево','left',-60),right=button('Повернуть вправо','right',60);bar.append(left,legend,right);host.replaceChildren(area,bar);
  area.title='Потяни в сторону, чтобы повернуть книгу';area.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;cancelAnimationFrame(turnFrame);clearFlight();inspectDrag={p:e.pointerId,x:e.clientX,y:e.clientY,a:turn,tilt:turnX};try{area.setPointerCapture(e.pointerId)}catch{}};
  area.onpointermove=e=>{const d=inspectDrag;if(!d||d.p!==e.pointerId)return;turn=d.a+(e.clientX-d.x)*.91;turnX=clamp(d.tilt-(e.clientY-d.y)*.25,-28,24);apply()};
  area.onlostpointercapture=area.onpointercancel=area.onpointerup=()=>{inspectDrag=null};
  host.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowLeft'?-45:45)}};
}

function showNotice(msg){$('notice').textContent=msg;$('notice').hidden=!msg}
function speak(msg){$('announcer').textContent='';requestAnimationFrame(()=>{$('announcer').textContent=msg})}
function hideDialog(){if(dlg.open)dlg.close()}
function clearPrivate(){dropDrag();clearFlight();cleanupTurn();hideDialog();selected='';mode=false;busy=false;order=[];baseline=[];items.clear();revision=0;focusAfterDialog='';refreshNeeded=false;errText='';$('detailTitle').textContent='';$('detailAuthor').textContent='';$('detailNumber').textContent='';$('detailDate').textContent='';$('detailScore').textContent='';$('dialogError').textContent='';$('specimen').replaceChildren();$('openBook').removeAttribute('href');$('announcer').textContent='';showNotice('')}
async function api(suffix,options={}){const headers={Accept:'application/json',Authorization:'Bearer '+currentToken};if(options.body)headers['Content-Type']='application/json';const r=await fetch('/api/bookshelf'+suffix,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,signal:requestController.signal,cache:'no-store',credentials:'same-origin',redirect:'error'});if(!r.ok){const e=new Error('shelf');e.status=r.status;throw e}return r.json()}
function install(data){if(!data||!Array.isArray(data.entries)||!Number.isSafeInteger(data.revision))throw Error('format');const next=new Map();for(const b of data.entries){if(!b||b.status!=='read')continue;if(typeof b.bookId!=='string'||typeof b.title!=='string'||next.has(b.bookId)||!Number.isFinite(b.position))throw Error('entry');next.set(b.bookId,b)}items=next;revision=data.revision;baseline=[...items.values()].sort((a,b)=>a.position-b.position).map(b=>b.bookId);order=baseline.slice();mode=false;selected='';state='ready';refreshNeeded=false}
async function load(msg=''){const e=++epoch;requestController?.abort();requestController=new AbortController();clearPrivate();currentToken=readToken();state=currentToken?'loading':'guest';render();if(!currentToken)return;try{const data=await api('');if(e!==epoch)return;if(currentToken!==readToken())return load();install(data);render();showNotice(msg)}catch(ex){if(e!==epoch||ex.name==='AbortError')return;state=ex.status===401||ex.status===403?'guest':'error';errText=msg;render()}}
function stateBay(label,heading,description,links=[]){const box=make('div','state'),small=make('span','small-no',label),h=make('h3','',heading),p=make('p','',description);box.append(small,h,p);if(links.length){const actions=make('div','state-actions');for(const [txt,act,cl] of links){const n=make(typeof act==='string'?'a':'button',cl||'',txt);if(typeof act==='string'){n.href=act;if(act==='cinema.html?from=archive'){n.target='_blank';n.rel='noopener noreferrer';n.setAttribute('aria-label',txt+' (в новой вкладке)')}}else{n.type='button';n.onclick=act}actions.append(n)}box.append(actions)}return box}
function bookButton(id){const b=items.get(id),g=geometry(id),slot=make('div','book-slot');paint(slot,g);slot.dataset.id=id;const btn=make('button','shelf-book');btn.type='button';btn.dataset.id=id;btn.setAttribute('aria-label',b.title+' · '+(b.author||'Автор не указан')+' · '+(b.score==null?'без оценки':score(b)+' из 110'));btn.title=b.title+' · '+(b.score==null?'Без оценки':score(b)+' / 110');if(mode)btn.setAttribute('aria-pressed',String(selected===id));const vol=make('span','volume'),sp=make('span','spine');if(b.title.length>15)sp.classList.add('long-title');sp.setAttribute('aria-hidden','true');sp.append(sigil(g.foil),make('span','spine-name',b.title),make('span','spine-score',score(b)));const peek=make('span','peek-binding');peek.setAttribute('aria-hidden','true');peek.append(sigil(g.foil));vol.append(peek,make('i','edge'),sp);btn.append(vol);slot.append(btn);return slot}
function getButton(id){return Array.from(rows.querySelectorAll('.shelf-book')).find(x=>x.dataset.id===id)}
function controls(){const ready=state==='ready'&&order.length>0;$('counter').hidden=state!=='ready';$('counter').textContent=state==='ready'?countBooks(order.length):'';$('actions').hidden=!ready;$('arrange').hidden=mode||order.length<2;$('save').hidden=!mode;$('cancel').hidden=!mode;$('save').disabled=busy||!order.some((x,i)=>x!==baseline[i]);$('save').textContent=busy?'Сохраняем…':'Сохранить';$('cancel').disabled=busy;$('actionHint').textContent=mode?'Перетащи корешок или выбери книгу и нажми стрелку.':(order.length>1?'Нажми, чтобы достать. Потяни в сторону, чтобы переставить.':'Нажми на корешок, чтобы достать книгу.');cabinet.classList.toggle('reordering',mode);const pos=order.indexOf(selected);$('organizer').hidden=!mode||pos<0;$('organizerTitle').textContent=mode&&items.has(selected)?items.get(selected).title+' · '+(pos+1)+' / '+order.length:'';$('previous').disabled=busy||pos<=0;$('next').disabled=busy||pos<0||pos===order.length-1}
function layout(focus=''){if(state!=='ready'||!order.length)return;const w=cabinet.clientWidth;checkSize=w;const narrow=innerWidth<600;const padding=Math.min(62,Math.max(13,innerWidth*.038));const space=Math.max(80,w-2*padding-2);const gap=narrow?3:5;cabinet.style.setProperty('--gap',gap+'px');cabinet.style.setProperty('--bayH',narrow?'228px':'276px');const all=[[]];let taken=0;for(const id of order){const bw=geometry(id).w;if(taken&&taken+gap+bw>space){all.push([]);taken=0}all.at(-1).push(id);taken+=bw+(taken?gap:0)}const frag=document.createDocumentFragment();all.forEach((ids,i)=>{const bay=make('section','bay');bay.setAttribute('aria-label','Полка '+(i+1));const inner=make('div','interior');const idx=make('span','bay-index','ПОЛКА  /  '+roman(i+1));idx.setAttribute('aria-hidden','true');const volumes=make('div','volumes');ids.forEach(id=>volumes.append(bookButton(id)));inner.append(idx,volumes);const deck=make('div','shelf-deck'),front=make('div','shelf-front');deck.setAttribute('aria-hidden','true');front.setAttribute('aria-hidden','true');bay.append(inner,deck,front);frag.append(bay)});rows.replaceChildren(frag);if(focus)getButton(focus)?.focus({preventScroll:true})}
function render(focus=''){if(!drag&&!dlg.open)clearFlight();controls();if(state==='ready'&&order.length){layout(focus);return}let box;if(state==='guest')box=stateBay('EX LIBRIS / ВХОД','Чей это экземпляр?','Полка видна только владельцу. Войди через киноархив, затем вернись сюда.',[['Войти через киноархив','cinema.html?from=archive','primary'],['Открыть каталог','literature.html#catalog']]);else if(state==='error')box=stateBay('EX LIBRIS / НЕТ СВЯЗИ','Не удалось открыть фонд.',errText||'Проверь соединение и попробуй снова.',[['Повторить',()=>load(),'primary']]);else if(state==='ready')box=stateBay('EX LIBRIS / № 000','Место для первой книги.','В читальном зале открой книгу и отметь «Прочитано». Она встанет сюда, даже если ты ещё не поставил оценку.',[['Выбрать книгу','literature.html#catalog','primary']]);else box=stateBay('EX LIBRIS / …','Открываем фонд…','Загружаем твою расстановку.');rows.replaceChildren(box)}
function select(id){if(!items.has(id))return;selected=id;rows.querySelectorAll('.shelf-book').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));controls()}
function moveTo(id,index,buttonFocus=false){const prev=order.indexOf(id);const dst=Math.min(order.length-1,Math.max(0,index));if(prev<0||prev===dst)return;order.splice(prev,1);order.splice(dst,0,id);selected=id;showNotice('');controls();layout(buttonFocus?id:'');speak(items.get(id).title+': место '+(dst+1)+' из '+order.length+'.')}
function displayDetail(id){const b=items.get(id);if(!b)return;selected=id;focusAfterDialog=id;const g=geometry(id);$('detailTitle').textContent=b.title;$('detailAuthor').textContent=b.author||'Автор не указан';$('detailScore').textContent=b.score==null?'Без оценки':score(b)+' / 110';const time=b.readAt?new Date(b.readAt):null;$('detailDate').textContent=time&&Number.isFinite(+time)?dates.format(time):'Дата не указана';$('detailNumber').textContent='Экземпляр / '+number(order.indexOf(id)+1);$('openBook').href='literature.html?book='+encodeURIComponent(id);$('confirmUnread').hidden=true;$('unread').hidden=false;$('dialogError').hidden=true;initSpecimen(id);dlg.showModal();$('close').focus({preventScroll:true})}
$('close').addEventListener('click',hideDialog);dlg.addEventListener('click',e=>{if(e.target===dlg)hideDialog()});dlg.addEventListener('close',()=>{clearFlight();cleanupTurn();if(focusAfterDialog)getButton(focusAfterDialog)?.focus({preventScroll:true});focusAfterDialog='';if(!mode)selected=''});
$('unread').onclick=()=>{$('confirmUnread').hidden=false;$('unread').hidden=true;$('keep').focus()};$('keep').onclick=()=>{$('confirmUnread').hidden=true;$('unread').hidden=false;$('unread').focus()};
async function mutate(kind){if(busy)return;if(readToken()!==currentToken)return load();const e=epoch,id=selected;busy=true;controls();$('remove').disabled=true;$('keep').disabled=true;showNotice('');try{const data=await api(kind==='order'?'/order':'/'+encodeURIComponent(id),{method:'PUT',body:kind==='order'?{ids:order.slice(),revision}:{status:'none',revision}});if(e!==epoch)return;if(currentToken!==readToken())return load();if(kind==='remove')hideDialog();install(data);busy=false;render();showNotice(kind==='order'?'Расстановка сохранена.':'Книга убрана с полки. Отзыв и оценка не изменились.');if(kind==='order')$('arrange').focus({preventScroll:true});else $('cabinet-title').focus({preventScroll:true})}catch(ex){if(e!==epoch||ex.name==='AbortError')return;busy=false;if(ex.status===409){await load('Полка изменилась в другом окне. Загружена актуальная расстановка.');return}if(ex.status===401||ex.status===403){clearPrivate();state='guest';render();return}const msg='Изменения не подтверждены. Проверь соединение и попробуй ещё раз.';if(kind==='remove'&&dlg.open){$('dialogError').textContent=msg;$('dialogError').hidden=false}else showNotice(msg);controls()}finally{$('remove').disabled=false;$('keep').disabled=false}}
$('remove').onclick=()=>mutate('remove');$('arrange').onclick=()=>{if(state!=='ready'||order.length<2)return;mode=true;selected=order[0];showNotice('');render(selected);speak('Режим расстановки. Стрелками перемещай выбранную книгу, затем сохрани порядок.')};$('cancel').onclick=()=>{if(busy)return;dropDrag();order=baseline.slice();mode=false;selected='';render();showNotice('Расстановка отменена.');$('arrange').focus();if(refreshNeeded)load('Расстановка обновлена.')};$('save').onclick=()=>mutate('order');$('previous').onclick=()=>moveTo(selected,order.indexOf(selected)-1);$('next').onclick=()=>moveTo(selected,order.indexOf(selected)+1);
rows.addEventListener('click',e=>{const btn=e.target.closest('.shelf-book');if(!btn||busy)return;if(suppressClick){suppressClick=false;return}mode?select(btn.dataset.id):openFromSpine(btn.dataset.id,btn)});
rows.addEventListener('keydown',e=>{const btn=e.target.closest('.shelf-book');if(!btn||!mode||busy)return;const id=btn.dataset.id;if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();select(id);const idx=order.indexOf(id);moveTo(id,e.key==='Home'?0:e.key==='End'?order.length-1:idx+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1),true)}else if(e.key==='Escape')$('cancel').click()});
function dropDrag(keepFlight=false){if(!drag)return;const d=drag;drag=null;clearTimeout(d.hold);cancelAnimationFrame(d.frame);d.target?.classList.remove('drop-before','drop-after');cabinet.classList.remove('dragging');try{d.btn.releasePointerCapture(d.pointer)}catch{}if(!keepFlight)clearFlight()}
function chooseTarget(x,y){const bays=[...rows.querySelectorAll('.interior')];if(!bays.length)return null;let best=null,dist=Infinity;for(const bay of bays){const r=bay.getBoundingClientRect();const d=y<r.top?r.top-y:y>r.bottom?y-r.bottom:0;if(d<dist){dist=d;best=bay}}const slots=[...best.querySelectorAll('.book-slot')];let chosen=slots.at(-1),after=true;for(const s of slots){const r=s.getBoundingClientRect();if(x<r.left+r.width*.5){chosen=s;after=false;break}}return {slot:chosen,after}}
function lift(d){if(d!==drag||flight||!items.has(d.id))return;const f=createFlight(d.id,d.r,'lift',d.slot);d.born=performance.now();d.lastFrame=d.born;d.follow={...f.pose};d.vx=d.vy=0;d.lastX=d.x;d.lastY=d.y;d.lastMove=d.born;d.frame=requestAnimationFrame(drawDrag)}
function drawDrag(now){
  const d=drag,f=flight;if(!d||!f)return;d.frame=0;const dt=clamp(now-d.lastFrame,1,55);d.lastFrame=now;
  // Screen position follows the grab point in this frame, without interpolation.
  // Only tilt has mass; recent pointer velocity decays after the hand stops.
  const x=d.x-d.offX+d.r.width/2,y=d.y-d.offY+d.r.height/2;
  const vel=Math.exp(-Math.max(0,now-d.lastMove)/105),vx=clamp(d.vx*vel,-2,2),vy=clamp(d.vy*vel,-2,2),t=reduced.matches?1:clamp((now-d.born)/215,0,1),q=ease(t);
  const neutral=shelfPose(f.model,d.r);const target=poseInHand(f.model,x,y,29);if(!reduced.matches){const follow=1-Math.exp(-dt/63);d.follow.rx=mix(d.follow.rx,-11-vy*9,follow);d.follow.ry=mix(d.follow.ry,28+vx*18,follow);d.follow.rz=mix(d.follow.rz,-3+vx*6,follow);target.rx=d.follow.rx;target.ry=d.follow.ry;target.rz=d.follow.rz;}else{target.z=0;target.s=1;target.rx=0;target.rz=0;target.ry=28}
  const p=blend(neutral,target,q);p.x=x;p.y=y-(reduced.matches?0:13*q);drawFlight(f,p);
  let auto=0;if(d.moved){if(d.y<55)auto=-Math.ceil((55-d.y)/5);else if(d.y>innerHeight-65)auto=Math.ceil((d.y-innerHeight+65)/5);if(auto)window.scrollBy(0,clamp(auto,-15,15));const targetSlot=chooseTarget(d.x,d.y);if(targetSlot?.slot!==d.target||targetSlot?.after!==d.after){d.target?.classList.remove('drop-before','drop-after');d.target=targetSlot?.slot;d.after=targetSlot?.after;if(d.target&&d.target!==d.slot)d.target.classList.add(d.after?'drop-after':'drop-before')}}
  if(t<1||auto||(!reduced.matches&&(now-d.lastMove<550||Math.abs(d.follow.ry-28)>.15)))d.frame=requestAnimationFrame(drawDrag);
}
rows.addEventListener('pointerdown',e=>{
  const btn=e.target.closest('.shelf-book');if(!btn||busy||drag||e.button!==0||!e.isPrimary)return;clearFlight();
  const slot=btn.closest('.book-slot'),r=slot.getBoundingClientRect(),d={id:btn.dataset.id,btn,slot,r,pointer:e.pointerId,type:e.pointerType,initialMode:mode,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,offX:e.clientX-r.left,offY:e.clientY-r.top,moved:false};drag=d;
  if(mode)select(d.id);d.hold=setTimeout(()=>lift(d),mode||e.pointerType!=='touch'?85:210);
  try{btn.setPointerCapture(e.pointerId)}catch{}
});
rows.addEventListener('pointermove',e=>{
  const d=drag;if(!d||d.pointer!==e.pointerId)return;const dx=e.clientX-d.startX,dy=e.clientY-d.startY;d.x=e.clientX;d.y=e.clientY;
  if(!d.moved&&Math.hypot(dx,dy)<6)return;
  // Ordinary touch swipes up/down belong to the browser. The explicit arrange
  // mode is the only surface with touch-action:none, for movement between rows.
  if(!d.moved&&!d.initialMode&&d.type==='touch'&&Math.abs(dy)>Math.abs(dx)*1.12){dropDrag();return}
  if(!d.moved){d.moved=true;if(!mode&&order.length>1){mode=true;select(d.id);showNotice('')}clearTimeout(d.hold);if(!flight)lift(d);if(!flight)return;flight.layer.dataset.phase='drag';cabinet.classList.add('dragging')}
  const tm=performance.now(),dt=Math.max(8,tm-(d.lastMove||tm));d.vx=.45*(d.vx||0)+.55*(e.clientX-(d.lastX??e.clientX))/dt;d.vy=.45*(d.vy||0)+.55*(e.clientY-(d.lastY??e.clientY))/dt;d.lastX=e.clientX;d.lastY=e.clientY;d.lastMove=tm;e.preventDefault();if(!d.frame)d.frame=requestAnimationFrame(drawDrag)
},{passive:false});
rows.addEventListener('pointerup',e=>{
  const d=drag;if(!d||d.pointer!==e.pointerId)return;
  if(!d.moved){const resting=!!flight;dropDrag(resting);if(resting&&mode)landing(d.id);else if(resting){clearTimeout(d.hold);/* The click will continue the same pickup into the dossier. */setTimeout(()=>{if(flight?.layer.dataset.phase==='lift')clearFlight()},300)}return}
  const id=d.id,target=chooseTarget(e.clientX,e.clientY);let dst=target?order.indexOf(target.slot.dataset.id)+(target.after?1:0):order.indexOf(id);if(dst>order.indexOf(id))dst--;dropDrag(true);suppressClick=true;setTimeout(()=>{suppressClick=false},180);if(mode)moveTo(id,dst);landing(id)
});
rows.addEventListener('pointercancel',()=>dropDrag());rows.addEventListener('lostpointercapture',e=>{if(drag?.pointer===e.pointerId)dropDrag()});

function resize(){cancelAnimationFrame(queuedLayout);queuedLayout=requestAnimationFrame(()=>{if(!drag&&state==='ready'&&order.length&&checkSize!==cabinet.clientWidth)layout(document.activeElement?.dataset.id||'')})}if('ResizeObserver'in window)new ResizeObserver(resize).observe(cabinet);else addEventListener('resize',resize);
window.addEventListener('storage',e=>{if(!e.key||e.key==='rated_token')load()});window.addEventListener('pagehide',()=>{++epoch;requestController?.abort();clearPrivate();state='loading';render()});window.addEventListener('pageshow',e=>{if(e.persisted)load()});document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;if(currentToken!==readToken()){load();return}if(state==='ready'&&!mode&&!dlg.open&&!busy){clearTimeout(wakeTimer);wakeTimer=setTimeout(()=>{if(!mode&&!dlg.open&&!busy)load()},100)}else if(mode)refreshNeeded=true});
load();
})();
