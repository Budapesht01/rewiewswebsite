/* THE ARCHIVE · EX LIBRIS. In-hand objects use a local WebGL bindery; CSS is the reduced-capability fallback.
   A reader may opt in to keep their own binding photographs on this device. */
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
function hash(id){let n=2166136261;for(const c of id){n^=c.charCodeAt(0);n=Math.imul(n,16777619)}return n>>>0}
const binding=window.archivePhysicalBinding, publicBindings=new Map(), personalMetrics=new Map();let materialVersion=0,localFull=null,localFullId='',visiblePhotos=null;
// Only the visible shelf slots get thumbnails; a complete scan is loaded only for a book in hand.
function outline(id){const b=items.get(id),own=personalMetrics.get(id),pub=publicBindings.get(id),ed=b?.edition||{};return own?.hasPhotos?own:{...ed,...(pub||{}),...(own||{})}}
// Edge-weighted pigments sampled from the 14 bundled cover photographs, not invented artwork.
const coverPigments={"L001":"#6e6436","L002":"#2c161e","L003":"#4c5246","L004":"#4f6351","L005":"#534837","L006":"#321312","L007":"#896d4b","L008":"#32302b","L009":"#676a65","L010":"#4c5146","L011":"#a48569","L012":"#312e2a","L013":"#36332d","L014":"#35302d"};
function geometry(id){const x=hash(id),small=innerWidth<600,m=outline(id),height=Number(m.heightMm),width=Number(m.widthMm),depth=Number(m.thicknessMm),maxH=small?185:224;const h=height>0?Math.round(Math.max(maxH*.64,Math.min(maxH,height*(small?.74:.93)))):(small?132:166)+((x>>>14)%53);const ratio=height&&width?width/height:Number(m.widthRatio)||.675,pg=Number(m.pageCount),soft=/paperback|soft|мягк|broch/i.test(m.physicalFormat||m.binding||''),dr=Math.max(.025,Math.min(.69,height&&depth?depth/height:depth?depth/215:Number(m.thicknessRatio)||(pg>0?(pg*.05+(soft?1:3.5))/(height||215):.126))),sampled=!items.get(id)?.edition?.provider&&!personalMetrics.get(id)?.hasPhotos&&coverPigments[id],palette=sampled?[sampled,sampled,'#e6d5aa']:palettes[x%palettes.length];return {w:dr>0?Math.round(Math.max(13,Math.min(138,h*(dr+.135*ratio)))):(small?37:45)+((x>>>9)%14),h,ratio:Math.max(.18,Math.min(2.6,ratio)),dr,foil:x%emblems.length,palette,style:(x>>>6)%4}}
async function refreshMaterials(redraw=true){const version=++materialVersion,books=[...items.values()],current=currentToken;const [mine,found]=await Promise.all([binding.metrics(books),Promise.all(books.map(b=>binding.bundled(b.bookId,b.edition)))]);if(version!==materialVersion||current!==readToken()||state!=='ready')return;personalMetrics.clear();publicBindings.clear();for(const [id,m] of mine)personalMetrics.set(id,m);found.forEach((v,i)=>{if(v)publicBindings.set(books[i].bookId,v)});if(!redraw)return;if(!drag&&!flight&&!dlg.open)layout(document.activeElement?.dataset.id||'');else if(dlg.open&&selected&&items.has(selected))updateDetailEvidence(selected)}
function evidence(id){const own=personalMetrics.get(id)?.hasPhotos;return own?{own:true,photo:id===localFullId?localFull:null}: {own:false,photo:publicBindings.get(id)||null}}
const coverGrants=new Set();
function visualEdition(b){
  if(b.edition)return b.edition;
  if(!/^OL[1-9]\d{0,13}W$/.test(b.bookId)||!Number.isSafeInteger(b.coverId)||b.coverId<=0)return null;
  return {provider:'openlibrary-work',key:b.bookId,year:b.year,coverId:b.coverId,source:'https://openlibrary.org/works/'+b.bookId,showCover:coverGrants.has(b.bookId)};
}
function plainFront(host,id){const b=items.get(id),e=evidence(id);if(e.own||e.photo){host.replaceChildren(make('span','binding-missing-label','Лицевая сторона · нет снимка'));host.classList.add('binding-unknown')}else archiveEditionCover.art(host,id,b.title,host.classList.contains('peek-binding'),visualEdition(b))}
function applySurfaces(el,id,photo){if(!photo)return;for(const f of binding.faces){const host=el.querySelector('[data-face="'+f+'"]');if(host&&photo[f])binding.overlay(host,photo[f],f)}}
function photosForSlot(slot,id){const b=items.get(id);if(!b)return;const e=evidence(id),peek=slot.querySelector('.peek-binding'),sp=slot.querySelector('.spine');const show=p=>{if(!p||!slot.isConnected||readToken()!==currentToken)return;if(p.front)binding.overlay(peek,p.front,'front',true);if(p.spine){binding.overlay(sp,p.spine,'spine',true);const tag=make('small','binding-shelf-label',score(b));tag.setAttribute('aria-hidden','true');sp.append(tag)}};if(e.own)binding.preview(id,b.edition).then(show);else show(e.photo)}
// The large shelf has a single idle GPU capture job, not one context or loop per
// book. Offscreen miniatures never load; painted canvases disappear with the shelf.
let snapshotJobs=[],capturing=false,inside=null;
async function captureRest(slot,id){
  const token=currentToken,b=items.get(id);if(!b||!slot.isConnected||readToken()!==token||!window.ArchiveBookMesh)return;
  const g=geometry(id),ed=outline(id),ev=evidence(id),photo=ev.own?await binding.preview(id,b.edition):ev.photo;
  if(!slot.isConnected||readToken()!==token)return;
  const faces={};if(photo){for(const side of ['front','spine'])if(photo[side])faces[side]=photo[side]}else if(!ev.own&&!ev.photo){const src=await archiveEditionCover.source(id,visualEdition(b));if(src)faces.front=src}
  if(!slot.isConnected||readToken()!==token)return;
  const stage=make('div','shelf-thumbnail-studio');stage.setAttribute('aria-hidden','true');stage.inert=true;document.body.append(stage);
  let r;try{
   r=ArchiveBookMesh.mount(stage,{ratio:g.ratio,depthRatio:g.dr,binding:ed.physicalFormat||ed.binding||'',fitHeight:.76,title:b.title,pageCount:ed.pageCount,color:g.palette[0],faces});
   if(!r)return;inside=r;let timeout;try{await Promise.race([r.ready(),new Promise(done=>{timeout=setTimeout(done,2100)})])}finally{clearTimeout(timeout)}
   if(!slot.isConnected||readToken()!==token||inside!==r)return;
   // If a remote image blocks texture readback keep the accessible, photographic CSS fallback.
   if(faces.front&&!stage.querySelector('canvas')?.dataset.faces?.split(' ').includes('front'))return;
   const photoView=make('canvas','shelf-mesh-print');if(!r.photograph(photoView,82,-5))return;
   const v=slot.querySelector('.volume');photoView.setAttribute('aria-hidden','true');v.append(photoView);v.append(make('span','mesh-score-tab',score(b)));v.classList.add('shelf-mesh-rest');
  }finally{if(inside===r)inside=null;r?.dispose();stage.remove()}
}
function pumpImages(){if(capturing||!snapshotJobs.length)return;capturing=true;const act=async()=>{try{let s;while((s=snapshotJobs.shift())&&!s.isConnected){}if(s)await captureRest(s,s.dataset.id)}catch{}finally{capturing=false;pumpImages()}};if(window.requestIdleCallback)requestIdleCallback(act,{timeout:250});else setTimeout(act,32)}
function observeBooks(slot){photosForSlot(slot,slot.dataset.id);snapshotJobs.push(slot);pumpImages()}
function monitorSlots(){snapshotJobs=[];visiblePhotos?.disconnect();const slots=rows.querySelectorAll('.book-slot');if(!('IntersectionObserver' in window)){slots.forEach(observeBooks);return}if(!visiblePhotos)visiblePhotos=new IntersectionObserver(entries=>{for(const r of entries){if(r.isIntersecting){visiblePhotos.unobserve(r.target);observeBooks(r.target)}}},{rootMargin:'180px'});for(const s of slots){visiblePhotos.observe(s)}}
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
// These are original prompts from the Archive, not quotes or a facsimile of the edition.
const marginNotes=Object.freeze({
 L001:'Выйди на палубу вместе с Измаилом. В какой момент поиски кита перестают быть просто охотой?',
 L002:'Когда существо впервые смотрит на своего создателя, кто из них кажется тебе более одиноким?',
 L003:'За столом говорят о пустяках. Чьё первое впечатление о собеседнике тебе захочется пересмотреть?',
 L004:'По одну сторону двери Грегор, по другую его семья. Прислушайся: о чём они тревожатся в одно и то же утро?',
 L005:'Попробуй принять одно правило Страны чудес всерьёз. Сколько страниц оно продержится?',
 L006:'Заметь деталь прежде, чем её назовёт Холмс. Что ты увидел бы иначе, если бы шёл рядом с Ватсоном?',
 L007:'Путешественник берёт в будущее привычки своего века. Что он сначала принимает за очевидное?',
 L008:'Собери одну ночь из писем и дневников. Кто ещё не знает того, о чём читатель уже догадался?',
 L009:'Когда Джейн отказывается уступить, прислушайся к её голосу. Что она защищает в этот момент?',
 L010:'История переходит из уст в уста. Кому ты веришь, когда один и тот же дом кажется то убежищем, то ловушкой?',
 L011:'Пройди по Петербургу вслед за Раскольниковым. В какой момент улица начинает казаться теснее его комнаты?',
 L012:'Обрати внимание на разговор, в котором важное так и не произнесли. Какие слова остались между строк?',
 L013:'Смотри по очереди на Дориана и на портрет. Через который из этих двух образов ты лучше его понимаешь?',
 L014:'Заметь, как часто рассказ о чужой тайне начинается с двери. Кто в этой истории вправе повернуть ключ?'
});
function leafFor(id){
 const b=items.get(id),ed=outline(id),given=b?.edition||{};
 const compact=(v,n)=>String(v??'').replace(/\s+/gu,' ').trim().slice(0,n);
 return {title:compact(b?.title,160),author:compact(b?.author,120),edition:[compact(ed.publisher,160),compact(ed.year,80)].filter(Boolean).join(' · '),
   note:(!given.provider&&marginNotes[id])||'Какую сцену ты вспомнишь первой, когда снова возьмёшь эту книгу с полки?'};
}
function printLeaf(data,cls){
 const page=make('div',cls),mast=make('span','leaf-mast','EX LIBRIS'),title=make('strong','leaf-title',data.title),caption=make('span','leaf-section','Заметка архива'),note=make('p','leaf-note',data.note);
 page.append(mast,title);if(data.author)page.append(make('span','leaf-author',data.author));
 page.append(caption,note);if(data.edition)page.append(make('span','leaf-edition',data.edition));
 return page;
}
function solid(id,h,thickness){
  const b=items.get(id),g=geometry(id),w=Math.round(h*g.ratio),d=g.dr?Math.round(Math.max(4,Math.min(h*.70,h*g.dr))):Math.round(thickness);
  const el=make('div','solid-book');paint(el,g);for(const [k,v] of Object.entries({bw:w,bh:h,bd:d}))el.style.setProperty('--'+k,v+'px');
  el.setAttribute('aria-hidden','true');
  const face=(name)=>{const f=make('div','solid-face face-'+name);f.dataset.face=name;el.append(f);return f};
  const front=face('front'),back=face('back'),sp=face('spine'); face('fore');face('head');face('tail');
  plainFront(front,id);
  back.classList.add('binding-unknown');back.append(make('span','binding-missing-label','Оборот · нет снимка'));sp.classList.add('binding-unknown');
  sp.append(sigil(g.foil),make('span','solid-spine-title',b.title),make('span','solid-rating',score(b)));
  const ev=evidence(id);applySurfaces(el,id,ev.photo);if(ev.own&&!ev.photo)binding.load(id,b.edition).then(p=>{if(el.isConnected&&readToken()===currentToken)applySurfaces(el,id,p)});return {el,w,h,d};
}
// The small resting spines are cheap DOM. The picked and inspected copy share
// one physical mesh each, including during lift, drag and return.
function mountMesh(m,id){
  const b=items.get(id),g=geometry(id),ed=outline(id),ev=evidence(id);
  if(!window.ArchiveBookMesh||!m.el.parentNode)return;
  const host=make('div','binding-mesh-mount'),extent=Math.ceil(Math.hypot(m.w,m.h,m.d)*1.20),safeHeight=Math.max(extent,m.h*1.05);
  host.style.width=extent+'px';host.style.height=safeHeight+'px';host.style.marginLeft=(-extent/2)+'px';host.style.marginTop=(-safeHeight/2)+'px';m.el.after(host);m.mount=host;
  const fallback=()=>{m.el.classList.remove('mesh-fallback-hidden');host.hidden=true;m.mesh=null;if(m.leaf)m.el.style.setProperty('--leaf-angle',-(m.opening||0)+'deg')};
  try{m.mesh=ArchiveBookMesh.mount(host,{ratio:g.ratio,depthRatio:g.dr,binding:ed.physicalFormat||ed.binding||'',fitHeight:m.h/safeHeight,title:b.title,leaf:m.leaf,pageCount:ed.pageCount,color:g.palette[0],faces:ev.photo||{},onMaterial(data){m.failed=data.failed;if(m===specimenBook&&selected===id&&dlg.open&&data.failed.length)updateDetailEvidence(id)}},fallback)}catch{fallback()}
  if(!m.mesh)return;m.el.classList.add('mesh-fallback-hidden');
  if(ev.own&&!ev.photo){const token=currentToken;binding.load(id,b.edition).then(p=>{if(p&&m.mesh&&token===readToken())m.mesh.setFaces(p)})}
  else if(!ev.own&&!ev.photo)archiveEditionCover.source(id,visualEdition(b)).then(src=>{if(src&&m.mesh)m.mesh.setFaces({front:src})});
}
function disposeMesh(m){if(!m)return;m.mesh?.dispose();m.mesh=null;m.mount?.remove()}
function rotateBook(m,v){
 const open=m.opening||0,fold=(!m.mesh&&m.leaf)?clamp(open/95,0,1):0;
 if(m.leaf&&!m.mesh)m.el.style.setProperty('--leaf-angle',-open+'deg');
 if(m.mesh){m.mount.style.transform='translateZ('+v.z+'px) scale('+v.s+')';m.mesh.pose(v.ry,v.rx,v.rz,open)}
 // The CSS camera has no WebGL field-of-view correction. Keep the left
 // cover inside the viewing area as its hinge unfolds on smaller screens.
 const scale=v.s*(1-.18*fold);
 m.el.style.transform='translateX('+(m.w*.22*fold)+'px) translateZ('+v.z+'px) rotateZ('+v.rz+'deg) rotateX('+v.rx+'deg) rotateY('+v.ry+'deg) scale3d('+scale+','+scale+','+scale+')';
}
function shelfPose(m,r){return {x:r.left+r.width/2,y:r.top+r.height/2,z:-m.w/2,rx:-5,ry:82,rz:0,s:1}}
function blend(a,b,t){const o={};for(const k of Object.keys(a))o[k]=mix(a[k],b[k],t);return o}
function drawFlight(f,p){f.pose=p;f.stage.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';rotateBook(f.model,p);const lift=clamp((p.z+f.model.w/2)/125,0,1);f.shadow.style.transform='translate3d('+p.x+'px,'+(p.y+f.model.h*.48+15*lift)+'px,0) scale('+(0.46+lift*.6)+','+(0.7+lift*.6)+')';f.shadow.style.opacity=String(.16+lift*.23)}
function clearFlight(){const f=flight;if(!f)return;flight=null;cancelAnimationFrame(f.frame);disposeMesh(f.model);f.anchor?.classList.remove('in-hand');f.layer.remove();if(dlg.classList.contains('receiving')){dlg.classList.remove('receiving');$('specimen').classList.remove('receiving')}}
function createFlight(id,r,phase,anchor=null,parent=document.body){
  clearFlight();const layer=make('div','book-flight'),stage=make('div','flight-stage'),shadow=make('i','flight-shadow');layer.dataset.phase=phase;layer.setAttribute('aria-hidden','true');layer.inert=true;
  const model=solid(id,r.height,r.width);stage.append(model.el);layer.append(shadow,stage);parent.append(layer);mountMesh(model,id);
  const f={id,model,layer,stage,shadow,anchor,pose:null,frame:0};flight=f;anchor?.classList.add('in-hand');drawFlight(f,shelfPose(model,r));return f;
}
function tweenFlight(f,to,ms,done,arc=0){cancelAnimationFrame(f.frame);const start=performance.now(),from={...f.pose};function frame(now){if(flight!==f)return;const t=clamp((now-start)/ms,0,1),p=blend(from,to,ease(t));p.y-=arc*Math.sin(Math.PI*t);drawFlight(f,p);if(t<1)f.frame=requestAnimationFrame(frame);else done?.()}f.frame=requestAnimationFrame(frame)}
function cleanupTurn(){cancelAnimationFrame(turnFrame);turnFrame=0;inspectDrag=null;disposeMesh(specimenBook);specimenBook=null}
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
  const fit=Math.min(innerWidth<470?194:innerWidth<681?205:237,(innerWidth<681?Math.min(390,innerWidth-74):295)/Math.max(1,g.ratio));specimenBook=solid(id,fit,Math.round(fit*g.dr));
  specimenBook.leaf=leafFor(id);
  const cssPage=printLeaf(specimenBook.leaf,'solid-face leaf-print'),lining=make('div','solid-face leaf-liner');
  lining.append(sigil(2),make('i','','EX LIBRIS'));specimenBook.el.prepend(cssPage,lining);specimenBook.el.classList.add('has-title-leaf');
  const reading=make('details','leaf-reading'),summary=make('summary','','Прочесть форзац крупнее');reading.id='leaf-reading';reading.hidden=true;
  reading.append(summary,printLeaf(specimenBook.leaf,'leaf-transcription'));
  stage.append(specimenBook.el);mountMesh(specimenBook,id);specimenBook.stage=host;turn=31;turnX=-8;function apply(){if(specimenBook)rotateBook(specimenBook,{z:0,rx:turnX,ry:turn,rz:-2,s:1})}apply();
  const bar=make('div','turn-controls'),legend=make('span','turn-label','Осмотр  /  360°');bar.setAttribute('role','group');bar.setAttribute('aria-label','Осмотр переплёта');
  const step=(delta)=>{if(!specimenBook)return;clearFlight();cancelAnimationFrame(turnFrame);views.value='';const initial=turn,target=turn+delta,began=performance.now();if(reduced.matches){turn=target;apply();return}function anim(t){if(!specimenBook)return;const p=clamp((t-began)/190,0,1);turn=mix(initial,target,ease(p));apply();if(p<1)turnFrame=requestAnimationFrame(anim)}turnFrame=requestAnimationFrame(anim)};
  const button=(name,dir,delta)=>{const el=make('button','turn-'+dir);el.type='button';el.setAttribute('aria-label',name);el.title=name;el.textContent=dir==='left'?'‹':'›';el.onclick=()=>step(delta);return el};
  const left=button('Повернуть влево','left',-60),right=button('Повернуть вправо','right',60);const angles={front:0,back:180,spine:90,fore:-90,head:0,tail:0};const views=make('select','turn-view'),overview=make('option','','Осмотр / 360°');overview.value='';views.append(overview);views.setAttribute('aria-label','Показать сторону книги');for(const f of binding.faces){const opt=make('option','',binding.fields[f]);opt.value=f;views.append(opt)}views.onchange=()=>{clearFlight();cancelAnimationFrame(turnFrame);const f=views.value,fy=f?angles[f]:24,fx=f==='head'?-85:f==='tail'?85:f?0:-8,startY=turn,startX=turnX,d=((fy-startY+180)%360+360)%360-180,t0=performance.now();const set=(q)=>{turn=startY+q*d;turnX=mix(startX,fx,q);apply()};if(reduced.matches){set(1);return}function run(t){if(!specimenBook)return;const q=clamp((t-t0)/240,0,1);set(ease(q));if(q<1)turnFrame=requestAnimationFrame(run)}turnFrame=requestAnimationFrame(run)};legend.classList.add('sr');bar.append(left,legend,views,right);const lid=make('button','turn-open','Приоткрыть');lid.type='button';lid.setAttribute('aria-label','Приоткрыть книгу');lid.setAttribute('aria-controls','leaf-reading');lid.setAttribute('aria-pressed','false');let isOpen=false;lid.onclick=()=>{if(!specimenBook)return;clearFlight();cancelAnimationFrame(turnFrame);isOpen=!isOpen;reading.hidden=!isOpen;if(!isOpen)reading.open=false;lid.setAttribute('aria-pressed',String(isOpen));lid.textContent=isOpen?'Закрыть':'Приоткрыть';lid.setAttribute('aria-label',isOpen?'Закрыть книгу':'Приоткрыть книгу');const from=specimenBook.opening||0,to=isOpen?95:0,stamp=performance.now(),y0=turn,x0=turnX;if(isOpen)specimenBook.closedPose=[turn,turnX];const heading=isOpen?-29:specimenBook.closedPose?.[0]??24,yd=((heading-y0+180)%360+360)%360-180,xd=(isOpen?-11:specimenBook.closedPose?.[1]??-8)-x0;views.value='';const lidFrame=q=>{specimenBook.opening=mix(from,to,q);turn=y0+yd*q;turnX=x0+xd*q;apply()};if(reduced.matches){lidFrame(1);return}function run(t){if(!specimenBook)return;const q=clamp((t-stamp)/255,0,1);lidFrame(ease(q));if(q<1)turnFrame=requestAnimationFrame(run)}turnFrame=requestAnimationFrame(run)};bar.append(lid);host.replaceChildren(area,bar,reading);
  area.title='Потяни в сторону, чтобы повернуть книгу';area.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;cancelAnimationFrame(turnFrame);clearFlight();inspectDrag={p:e.pointerId,x:e.clientX,y:e.clientY,a:turn,tilt:turnX};try{area.setPointerCapture(e.pointerId)}catch{}};
  area.onpointermove=e=>{const d=inspectDrag;if(!d||d.p!==e.pointerId)return;views.value='';turn=d.a+(e.clientX-d.x)*.91;turnX=clamp(d.tilt-(e.clientY-d.y)*.48,-86,86);apply()};
  area.onlostpointercapture=area.onpointercancel=area.onpointerup=()=>{inspectDrag=null};
  host.onkeydown=e=>{if(e.target===views)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowLeft'?-45:45)}};
}

function showNotice(msg){$('notice').textContent=msg;$('notice').hidden=!msg}
function speak(msg){$('announcer').textContent='';requestAnimationFrame(()=>{$('announcer').textContent=msg})}
function hideDialog(){if(dlg.open)dlg.close()}
function clearPrivate(){coverGrants.clear();snapshotJobs=[];inside?.dispose();inside=null;++materialVersion;publicBindings.clear();personalMetrics.clear();localFullId='';localFull=null;visiblePhotos?.disconnect();$('bindingFacts').replaceChildren();$('bindingEditor').replaceChildren();dropDrag();clearFlight();cleanupTurn();hideDialog();selected='';mode=false;busy=false;order=[];baseline=[];items.clear();revision=0;focusAfterDialog='';refreshNeeded=false;errText='';$('detailTitle').textContent='';$('detailAuthor').textContent='';$('detailEdition').replaceChildren();$('detailNumber').textContent='';$('detailDate').textContent='';$('detailScore').textContent='';$('dialogError').textContent='';$('specimen').replaceChildren();$('openBook').removeAttribute('href');$('announcer').textContent='';showNotice('')}
async function api(suffix,options={}){const headers={Accept:'application/json',Authorization:'Bearer '+currentToken};if(options.body)headers['Content-Type']='application/json';const r=await fetch('/api/bookshelf'+suffix,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,signal:requestController.signal,cache:'no-store',credentials:'same-origin',redirect:'error'});if(!r.ok){const e=new Error('shelf');e.status=r.status;throw e}return r.json()}
function install(data){if(!data||!Array.isArray(data.entries)||!Number.isSafeInteger(data.revision))throw Error('format');const next=new Map();for(const b of data.entries){if(!b||b.status!=='read')continue;if(typeof b.bookId!=='string'||typeof b.title!=='string'||next.has(b.bookId)||!Number.isFinite(b.position))throw Error('entry');next.set(b.bookId,b)}items=next;revision=data.revision;baseline=[...items.values()].sort((a,b)=>a.position-b.position).map(b=>b.bookId);order=baseline.slice();mode=false;selected='';state='ready';refreshNeeded=false}
async function load(msg=''){const e=++epoch;requestController?.abort();requestController=new AbortController();clearPrivate();currentToken=readToken();state=currentToken?'loading':'guest';render();if(!currentToken)return;try{const data=await api('');if(e!==epoch)return;if(currentToken!==readToken())return load();install(data);await refreshMaterials(false);if(e!==epoch)return;if(currentToken!==readToken())return load();render();showNotice(msg)}catch(ex){if(e!==epoch||ex.name==='AbortError')return;state=ex.status===401||ex.status===403?'guest':'error';errText=msg;render()}}
function stateBay(label,heading,description,links=[]){const box=make('div','state'),small=make('span','small-no',label),h=make('h3','',heading),p=make('p','',description);box.append(small,h,p);if(links.length){const actions=make('div','state-actions');for(const [txt,act,cl] of links){const n=make(typeof act==='string'?'a':'button',cl||'',txt);if(typeof act==='string'){n.href=act;if(act==='cinema.html?from=archive'){n.target='_blank';n.rel='noopener noreferrer';n.setAttribute('aria-label',txt+' (в новой вкладке)')}}else{n.type='button';n.onclick=act}actions.append(n)}box.append(actions)}return box}
function bookButton(id){const b=items.get(id),g=geometry(id),slot=make('div','book-slot');paint(slot,g);slot.dataset.id=id;const btn=make('button','shelf-book');btn.type='button';btn.dataset.id=id;btn.setAttribute('aria-label',b.title+' · '+(b.author||'Автор не указан')+' · '+(b.score==null?'без оценки':score(b)+' из 110'));btn.title=b.title+' · '+(b.score==null?'Без оценки':score(b)+' / 110');if(mode)btn.setAttribute('aria-pressed',String(selected===id));const vol=make('span','volume'),sp=make('span','spine');if(b.title.length>15)sp.classList.add('long-title');sp.setAttribute('aria-hidden','true');sp.classList.add('binding-unknown');sp.append(sigil(g.foil),make('span','spine-name',b.title),make('span','spine-score',score(b)));const peek=make('span','peek-binding');peek.setAttribute('aria-hidden','true');plainFront(peek,id);peek.style.width=(g.h*g.ratio)+'px';vol.append(peek,make('i','edge'),sp);btn.append(vol);slot.append(btn);return slot}
function getButton(id){return Array.from(rows.querySelectorAll('.shelf-book')).find(x=>x.dataset.id===id)}
function controls(){const ready=state==='ready'&&order.length>0;$('counter').hidden=state!=='ready';$('counter').textContent=state==='ready'?countBooks(order.length):'';$('actions').hidden=!ready;$('arrange').hidden=mode||order.length<2;$('save').hidden=!mode;$('cancel').hidden=!mode;$('save').disabled=busy||!order.some((x,i)=>x!==baseline[i]);$('save').textContent=busy?'Сохраняем…':'Сохранить';$('cancel').disabled=busy;$('actionHint').textContent=mode?'Перетащи корешок или выбери книгу и нажми стрелку.':(order.length>1?'Нажми, чтобы достать. Потяни в сторону, чтобы переставить.':'Нажми на корешок, чтобы достать книгу.');cabinet.classList.toggle('reordering',mode);const pos=order.indexOf(selected);$('organizer').hidden=!mode||pos<0;$('organizerTitle').textContent=mode&&items.has(selected)?items.get(selected).title+' · '+(pos+1)+' / '+order.length:'';$('previous').disabled=busy||pos<=0;$('next').disabled=busy||pos<0||pos===order.length-1}
function layout(focus=''){if(state!=='ready'||!order.length)return;const w=cabinet.clientWidth;checkSize=w;const narrow=innerWidth<600;const padding=Math.min(62,Math.max(13,innerWidth*.038));const space=Math.max(80,w-2*padding-2);const gap=narrow?3:5;cabinet.style.setProperty('--gap',gap+'px');cabinet.style.setProperty('--bayH',narrow?'228px':'276px');const all=[[]];let taken=0;for(const id of order){const bw=geometry(id).w;if(taken&&taken+gap+bw>space){all.push([]);taken=0}all.at(-1).push(id);taken+=bw+(taken?gap:0)}const frag=document.createDocumentFragment();all.forEach((ids,i)=>{const bay=make('section','bay');bay.setAttribute('aria-label','Полка '+(i+1));const inner=make('div','interior');const idx=make('span','bay-index','ПОЛКА  /  '+roman(i+1));idx.setAttribute('aria-hidden','true');const volumes=make('div','volumes');ids.forEach(id=>volumes.append(bookButton(id)));inner.append(idx,volumes);const deck=make('div','shelf-deck'),front=make('div','shelf-front');deck.setAttribute('aria-hidden','true');front.setAttribute('aria-hidden','true');bay.append(inner,deck,front);frag.append(bay)});rows.replaceChildren(frag);monitorSlots();if(focus)getButton(focus)?.focus({preventScroll:true})}
function render(focus=''){if(!drag&&!dlg.open)clearFlight();controls();if(state==='ready'&&order.length){layout(focus);return}let box;if(state==='guest')box=stateBay('EX LIBRIS / ВХОД','Чей это экземпляр?','Полка видна только владельцу. Войди через киноархив, затем вернись сюда.',[['Войти через киноархив','cinema.html?from=archive','primary'],['Открыть каталог','literature.html#catalog']]);else if(state==='error')box=stateBay('EX LIBRIS / НЕТ СВЯЗИ','Не удалось открыть фонд.',errText||'Проверь соединение и попробуй снова.',[['Повторить',()=>load(),'primary']]);else if(state==='ready')box=stateBay('EX LIBRIS / № 000','Место для первой книги.','В читальном зале открой книгу и отметь «Прочитано». Она встанет сюда, даже если ты ещё не поставил оценку.',[['Выбрать книгу','literature.html#catalog','primary']]);else box=stateBay('EX LIBRIS / …','Открываем фонд…','Загружаем твою расстановку.');rows.replaceChildren(box)}
function select(id){if(!items.has(id))return;selected=id;rows.querySelectorAll('.shelf-book').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));controls()}
function moveTo(id,index,buttonFocus=false){const prev=order.indexOf(id);const dst=Math.min(order.length-1,Math.max(0,index));if(prev<0||prev===dst)return;order.splice(prev,1);order.splice(dst,0,id);selected=id;showNotice('');controls();layout(buttonFocus?id:'');speak(items.get(id).title+': место '+(dst+1)+' из '+order.length+'.')}
function physicalCredit(host,p){host.replaceChildren();if(!p)return;const entry=make('span','edition-credit-line',p.label);host.append(entry);const line=make('small','edition-credit-by',p.credit||'');for(const [text,href] of [['Источник',p.source],['Каталог',p.catalogSource],[p.licenseLabel,p.licenseUrl]]){try{const u=new URL(href);if(!text||u.protocol!=='https:')continue;line.append(document.createTextNode(' · '));const a=make('a','edition-source',text);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';line.append(a)}catch{}}host.append(line);if(p.changes)host.append(make('small','edition-credit-by',p.changes))}
function updateDetailEvidence(id){const b=items.get(id),ev=evidence(id);if(!b)return;const info=$('bindingFacts');info.replaceChildren();const e=ev.photo||{},original=ev.own||!!ev.photo;const documented=binding.faces.filter(f=>e[f]);if(ev.own){$('detailEdition').replaceChildren(make('span','edition-credit-line','Личные снимки этого экземпляра · на этом устройстве'))}else if(ev.photo)physicalCredit($('detailEdition'),ev.photo);else archiveEditionCover.credit($('detailEdition'),id,visualEdition(b));const line=make('strong','',original?(documented.length===6?'Все шесть сторон по снимкам':'Переплёт: '+documented.length+' из 6 сторон по снимкам'):'Трёхмерная модель переплёта');info.append(line);if(original&&documented.length)info.append(make('small','','Снимки: '+documented.map(f=>binding.fields[f].toLowerCase()).join(', ')+'.'));if(!original){const v=visualEdition(b),uploaded=!!v?.provider,cover=uploaded?(['openlibrary','openlibrary-work'].includes(v.provider)&&v.showCover&&v.coverId):/^L0(?:0[1-9]|1[0-4])$/.test(id);info.append(make('small','',cover?'Лицевая сторона по обложке издания; корешок, оборот и обрезы без снимков реконструированы.':(b.edition?.coverId&&!b.edition.showCover?'Внешняя обложка не включена. ':'Обложки издания нет. ')+'Все стороны, включая лицевую, — каталожный макет.'))}else if(documented.length<6)info.append(make('small','','Остальные стороны реконструированы, не отсканированы.'));if(!original&&!b.edition&&visualEdition(b)&&!coverGrants.has(id)){
 const button=make('button','control','Загрузить обложку в 3D');button.type='button';
 const note=make('small','','Только для этой книги на время просмотра. Сервис обложек увидит IP и номер общедоступной обложки, но не данные полки.');
 button.onclick=()=>{if(currentToken!==readToken()||selected!==id||!dlg.open)return;coverGrants.add(id);clearFlight();initSpecimen(id);updateDetailEvidence(id);layout();$('openBook').focus({preventScroll:true})};
 info.append(note,button);
}if(specimenBook?.failed?.length&&selected===id)info.append(make('small','','В 3D не загрузились: '+specimenBook.failed.map(f=>binding.fields[f].toLowerCase()).join(', ')+'. Вместо снимков показан макет.'));const m=outline(id),measures=[['Высота','heightMm'],['ширина','widthMm'],['толщина','thicknessMm']].filter(x=>m[x[1]]>0).map(([label,f])=>label+' '+m[f]+' мм');if(measures.length)info.append(make('small','',measures.join(' · ')));if(!m.thicknessMm&&!m.thicknessRatio&&m.pageCount)info.append(make('small','','Толщина модели рассчитана приблизительно по числу страниц: '+m.pageCount+'.'));if(measures.length!==3)info.append(make('small','',m.widthRatio?'Пропорции по фотографии, не все размеры измерены.':'Пропорции без замеров приблизительны.'))}
function startEvidence(id){const b=items.get(id);localFullId='';localFull=null;updateDetailEvidence(id);binding.load(id,b.edition).then(p=>{if(!p||selected!==id||!dlg.open||currentToken!==readToken())return;localFullId=id;localFull=p;const m={hasPhotos:binding.faces.some(f=>p[f])};for(const f of ['heightMm','widthMm','thicknessMm'])if(p[f])m[f]=p[f];personalMetrics.set(id,m);if(m.hasPhotos&&specimenBook){plainFront(specimenBook.el.querySelector('.face-front'),id);applySurfaces(specimenBook.el,id,p);specimenBook.mesh?.setFaces(p)}updateDetailEvidence(id)});binding.mountEditor($('bindingEditor'),id,(next)=>{if(!dlg.open||selected!==id)return;localFullId=id;localFull=next;if(next){const m={hasPhotos:binding.faces.some(f=>next[f])};for(const f of ['heightMm','widthMm','thicknessMm'])if(next[f])m[f]=next[f];personalMetrics.set(id,m)}else personalMetrics.delete(id);clearFlight();initSpecimen(id);updateDetailEvidence(id);layout()},b.edition)}
function displayDetail(id){const b=items.get(id);if(!b)return;selected=id;focusAfterDialog=id;const g=geometry(id);$('detailTitle').textContent=b.title;$('detailAuthor').textContent=b.author||'Автор не указан';startEvidence(id);$('detailScore').textContent=b.score==null?'Без оценки':score(b)+' / 110';const time=b.readAt?new Date(b.readAt):null;$('detailDate').textContent=time&&Number.isFinite(+time)?dates.format(time):'Дата не указана';$('detailNumber').textContent='Экземпляр / '+number(order.indexOf(id)+1);$('openBook').href='literature.html?book='+encodeURIComponent(id);$('confirmUnread').hidden=true;$('unread').hidden=false;$('dialogError').hidden=true;initSpecimen(id);dlg.showModal();$('close').focus({preventScroll:true})}
$('close').addEventListener('click',hideDialog);dlg.addEventListener('click',e=>{if(e.target===dlg)hideDialog()});dlg.addEventListener('close',()=>{localFullId='';localFull=null;$('bindingEditor').replaceChildren();$('bindingFacts').replaceChildren();$('specimen').replaceChildren();clearFlight();cleanupTurn();if(focusAfterDialog)getButton(focusAfterDialog)?.focus({preventScroll:true});focusAfterDialog='';if(!mode)selected=''});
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
