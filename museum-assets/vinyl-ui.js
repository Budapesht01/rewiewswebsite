/* PHONOTHEQUE · a private mark is not a review. All state belongs to the current account;
   the archive never plays or fetches audio. One inspectable object/context at a time. */
(() => {
'use strict';
const lib=window.ArchiveMusicLibrary;
const q=(p,sel)=>p.querySelector(sel);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const button=(txt,fn,cls='vv-btn')=>{const b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
const link=(txt,href,cls)=>{const a=el('a',cls,txt);a.href=href;return a};
const num=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
const token=()=>{try{const t=localStorage.getItem('rated_token');return typeof t==='string'&&t.length<=8192?t:''}catch{return ''}};
const fail=code=>Object.assign(new Error('vinyl'),{status:code});
const base='/api/vinyl-collection';
async function request(path='',body,signal){
 const t=token();if(!t)throw fail(401);
 const ctrl=new AbortController(),abort=()=>ctrl.abort(),timeout=setTimeout(abort,12000);
 if(signal?.aborted)ctrl.abort();else signal?.addEventListener('abort',abort,{once:true});
 try {
  const headers={Accept:'application/json',Authorization:'Bearer '+t};if(body)headers['Content-Type']='application/json';
  const r=await fetch(base+path,{method:body?'PUT':'GET',headers,body:body?JSON.stringify(body):undefined,signal:ctrl.signal,cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!r.ok)throw fail(r.status);
  const d=await r.json();if(t!==token()||ctrl.signal.aborted)throw fail(401);
  if(!Array.isArray(d?.entries)||!Number.isSafeInteger(d?.revision)||d.revision<0)throw fail(502);
  const ids=new Set();
  for(const a of d.entries){if(!(lib.byId(a?.albumId)||lib.register({...a,id:a?.albumId}))||ids.has(a.albumId)||!['want','listening','listened'].includes(a.status)||!(a.score==null||(Number.isFinite(a.score)&&a.score>=0&&a.score<=110)))throw fail(502);ids.add(a.albumId)}
  return d;
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
const labels={none:'Без отметки',want:'Хочу послушать',listening:'Слушаю',listened:'Прослушано'};
function mark(host,x,signal){
 let snapshot=null,owner='',run=0,mode='loading',busy=false,feedback='';
 const header=el('div','vm-header'),title=el('h2','vm-title','Моя отметка'),line=el('p','vm-note','Статус не зависит от оценки. Отметь «Прослушано», чтобы добавить запись на свою полку.');
 header.append(title,link('Мои пластинки ↗︎','vinyl-collection.html','vm-link'));
 const controls=el('div','vm-controls'),note=el('p','vm-status');note.setAttribute('role','status');host.append(header,line,controls,note);
 const paint=()=>{
  const focusKey=controls.contains(document.activeElement)?document.activeElement.dataset.status:null;
  controls.replaceChildren();let msg=feedback;
  if(mode==='guest'){const l=link('Войти в архив ↗︎','cinema.html?from=archive','vm-link');l.target='_blank';l.rel='noopener noreferrer';controls.append(l);msg='Отметки и пластинки видны только тебе. Для сохранения войди в аккаунт.'}
  else if(mode==='error'){controls.append(button('Повторить',()=>load(),'vm-pill'));msg='Не удалось открыть личную коллекцию.'}
  else if(mode==='loading'){msg='Загружаем твою отметку…'}
  else{const current=snapshot.entries.find(e=>e.albumId===x.id)?.status||'none';
   for(const key of ['want','listening','listened','none']){const b=button(labels[key],()=>choose(key),'vm-pill');b.dataset.status=key;b.setAttribute('aria-pressed',String(key===current));b.setAttribute('aria-disabled',String(busy));controls.append(b)}
   if(!msg)msg='Сейчас: '+labels[current]+'.';
  }
  note.textContent=msg;if(focusKey)q(controls,'[data-status="'+focusKey+'"]')?.focus({preventScroll:true});
 };
 async function load(message=''){const seq=++run;owner=token();snapshot=null;busy=false;mode=owner?'loading':'guest';feedback=message;paint();if(!owner)return;
  try {const d=await request('',undefined,signal);if(seq!==run||signal.aborted||token()!==owner)return;snapshot=d;mode='ready'}
  catch(e){if(seq!==run||signal.aborted)return;mode=e.status===401?'guest':'error'}paint();
 }
 async function choose(key){if(busy||!snapshot||signal.aborted)return;if(owner!==token())return load();
  if((snapshot.entries.find(e=>e.albumId===x.id)?.status||'none')===key)return;
  const seq=++run;busy=true;feedback='Сохраняем…';paint();
  try{const d=await request('/'+encodeURIComponent(x.id),{revision:snapshot.revision,status:key},signal);
   if(seq!==run||signal.aborted||owner!==token())return;snapshot=d;
   feedback=key==='listened'?'Пластинка теперь в твоей коллекции.':key==='none'?'Отметка снята. Твоя рецензия не изменилась.':'Сохранено: '+labels[key]+'.';}
  catch(e){if(seq!==run||signal.aborted)return;if(e.status===409)return load('Коллекция изменилась. Теперь видна свежая отметка; при необходимости выбери статус ещё раз.');
   if(e.status===401){mode='guest';snapshot=null}else feedback='Не удалось подтвердить сохранение. Проверь соединение и попробуй ещё раз.'}
  busy=false;paint();
 }
 const refresh=()=>{if(!document.hidden&&!signal.aborted&&(owner!==token()||!busy))load()};
 window.addEventListener('pagehide',()=>{run++;snapshot=null;owner='';busy=false;mode='loading';feedback='';paint()},{signal});
 window.addEventListener('storage',e=>{if(!e.key||e.key==='rated_token')load()},{signal});
 document.addEventListener('visibilitychange',refresh,{signal});window.addEventListener('pageshow',refresh,{signal});
 signal.addEventListener('abort',()=>{run++;snapshot=null},{once:true});load();
}
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function fallback(x){
 const camera=el('div','vv-fallback'),body=el('div','vv-assembly'),sleeve=el('div','vv-sleeve'),front=el('div','vv-front'),back=el('div','vv-back'),record=el('div','vv-disc'),label=el('div','vv-label');
 const ink=lib.art(x,false);ink.classList.add('vv-pattern');front.append(ink,el('b','vv-cover-title',x.title),el('span','vv-cover-artist',x.artist));
 back.append(el('span','vv-back-code',lib.code(x)),el('b','vv-back-title',x.artist),el('span','vv-back-line','THE ARCHIVE  /  PHONOTHEQUE'));
 const edge=el('span','vv-spine',x.artist+'  ·  '+x.title);
 sleeve.append(front,back,edge);label.append(el('b','',String(x.n+1).padStart(2,'0')),el('i'));record.append(label);body.append(record,sleeve);camera.append(body);return camera;
}
let active=null;
function inspect(x,opener,entry=null){
 if(!x||!lib.byId(x.id))return;
 active?.close();const d=el('dialog','vv-dialog');d.id='vinyl-viewer';d.setAttribute('aria-labelledby','vv-title');
 // Static UI fragments only; album and user data always enter through textContent.
 d.innerHTML='<div class="vv-shell"><div class="vv-top"><span>THE ARCHIVE <i>/</i> ОБЪЕКТ ЗВУКА</span><button class="vv-close" type="button" aria-label="Закрыть осмотр" autofocus>×</button></div><div class="vv-body"><div class="vv-work"><div class="vv-stage" role="group" tabindex="0" aria-label="Повернуть пластинку. Используй стрелки или проведи пальцем."><div class="vv-stage-top" aria-hidden="true"><span>ПРОЕКЦИЯ</span><span class="vv-pose"></span></div><div class="vv-object" aria-hidden="true"></div><div class="vv-host" aria-hidden="true"></div><span class="vv-stage-foot" aria-hidden="true">FIG. I <i></i> ФОНОТЕКА</span></div><p class="vv-tip">Проведи по объекту или нажми стрелку, чтобы повернуть.</p></div><div class="vv-info"><p class="vv-code"></p><h2 id="vv-title"></h2><p class="vv-by"></p><p class="vv-score"></p><div class="vv-rule"></div><div class="vv-actions"></div><div class="vv-artbox"></div><p class="vv-credit">Визуальная реконструкция, не копия заводского издания. Без звука.</p><div class="vv-links"></div></div></div></div>';
 const find=s=>q(d,s),stage=find('.vv-stage'),object=find('.vv-object'),host=find('.vv-host'),artbox=find('.vv-artbox');
 const controller=new AbortController();let mesh=null,pointer=null,raf=0,spin=false,disposed=false,artwork=null,timer=0,currentArt=null;
 let yaw=-16,pitch=8,pull=.10,target=pull,phase=0,frameAt=0,ad=null;
 const CSSback=fallback(x);object.append(CSSback);stage.style.setProperty('--ink',lib.foil(x));stage.style.setProperty('--stock',x.bg);
 find('.vv-code').textContent=[lib.code(x),x.year].filter(Boolean).join('   /   ');
 find('#vv-title').textContent=x.title;find('.vv-by').textContent=x.artist;
 find('.vv-score').textContent=entry?(entry.score==null?'Без личной оценки':'Твоя оценка: '+num(entry.score)+' / 110'):'';
 const act=(key,txt,fn)=>{const b=button(txt,fn);b.dataset.vaction=key;return b};
 const pullBtn=act('pull','Вынуть пластинку',()=>{target=target>.6 ? .1 : 1;if(target<.6)setSpin(false);liner.hidden=target<.6;if(liner.hidden)liner.open=false;pullBtn.setAttribute('aria-pressed',String(target>.6));pullBtn.textContent=target>.6?'Убрать в конверт':'Вынуть пластинку';animate()});
 const reverse=act('reverse','Оборот ↻',()=>{yaw+=180;draw()});
 const spinBtn=act('spin','Крутить',()=>{if(target<.6)pullBtn.click();if(reduce()){phase=(phase+45)%360;draw()}else setSpin(!spin)});
 function setSpin(on){spin=on;mesh?.setSpin(spin);stage.classList.toggle('vv-spinning',spin);spinBtn.setAttribute('aria-pressed',String(on));spinBtn.textContent=reduce()?'Провернуть на 45°':spin?'Остановить':'Крутить'}
 function draw(){
  CSSback.style.setProperty('--yaw',yaw+'deg');CSSback.style.setProperty('--pitch',pitch+'deg');CSSback.style.setProperty('--pull',String(pull));CSSback.style.setProperty('--phase',phase+'deg');
  mesh?.pose({yaw,pitch,roll:0,pull,phase});const angle=Math.round((yaw%360+360)%360);
  find('.vv-pose').textContent=String(angle).padStart(3,'0')+'°';
 }
 function animate(){if(raf)cancelAnimationFrame(raf);raf=0;frameAt=0;if(reduce()){pull=target;draw();return}const tick=t=>{if(disposed)return;const dt=frameAt?Math.min(50,t-frameAt):16;frameAt=t;pull+=(target-pull)*(1-Math.exp(-dt/75));if(Math.abs(target-pull)<.003)pull=target;draw();raf=pull===target?0:requestAnimationFrame(tick)};raf=requestAnimationFrame(tick)}
 const liner=el('details','vv-liner');liner.hidden=true;liner.append(el('summary','','Вкладыш · '+x.track),el('small','','Заметка куратора / с чего начать'),el('p','',x.prompt));find('.vv-actions').after(liner);
 const buttons=find('.vv-actions');buttons.append(pullBtn,reverse,spinBtn);pullBtn.setAttribute('aria-pressed','false');setSpin(false);
 const artButton=act('art',x.external?'Показать обложку издания':'Показать обложку iTunes',artClick),artStatus=el('p','vv-art-status'),artLink=el('div','vv-store');artStatus.setAttribute('role','status');artButton.setAttribute('aria-pressed','false');
 artbox.append(artButton,artStatus,artLink);
 const consent=el('p','vv-private',x.external?'Личные отметки не передаются источнику изображения.':'Дополнительный вариант издания можно запросить из iTunes Store.');artbox.append(consent);
 const printed=lib.coverImage(x,false);let realReady=false;
 if(printed){printed.className='vv-actual-art vv-base-photo';printed.addEventListener('load',()=>{
   if(disposed||currentArt)return;realReady=true;ad=printed;mesh?.setArtwork(ad);CSSback.querySelector('.vv-front').append(printed);
   find('.vv-credit').textContent='Лицевая обложка цифрового издания: Deezer. Оборот и диск реконструированы. Без звука.';
 },{once:true})}
 if(x.external)artbox.hidden=true;
 async function artClick(){
  if(artwork)return;
  if(currentArt){releaseArt();artStatus.textContent='Архивный конверт.';return}
  const job=artwork=new AbortController();timer=setTimeout(()=>job.abort(),6500);artButton.setAttribute('aria-busy','true');artStatus.textContent='Ищем издание…';
  try{const {img,go}=await lib.loadStoreEdition(x,job.signal);if(disposed||job.signal.aborted||artwork!==job)return;
   currentArt=job;ad=img;img.classList.add('vv-actual-art');CSSback.querySelector('.vv-front').append(img);mesh?.setArtwork(img);artLink.replaceChildren(go);
   artStatus.textContent='Обложка цифрового издания предоставлена iTunes Store.';artButton.textContent='Скрыть обложку';artButton.setAttribute('aria-pressed','true');
  }catch{if(!disposed)artStatus.textContent='Обложка недоступна. Остался архивный конверт.';job.abort()}
  finally{clearTimeout(timer);artwork=null;artButton.removeAttribute('aria-busy')}
 }
 function releaseArt(){if(!currentArt)return;
  // A fresh object also removes uploaded GPU texture when reverting to the archival study.
  ad?.remove();ad=realReady?printed:null;mesh?.dispose();mesh=null;currentArt.abort();currentArt=null;artLink.replaceChildren();startMesh();draw();
  artButton.textContent=x.external?'Показать обложку издания':'Показать обложку iTunes';artButton.setAttribute('aria-pressed','false');
 }
 if(!location.pathname.endsWith('music.html')&&!location.pathname.endsWith('/music'))find('.vv-links').append(link('Открыть досье альбома ↗︎','music.html#album='+encodeURIComponent(x.id),'vv-link'));
 const lost=()=>{if(disposed)return;stage.classList.remove('vv-has-mesh');stage.dataset.renderer='css';mesh=null};
 function startMesh(){if(disposed)return;host.replaceChildren();stage.dataset.renderer='css';
  try{mesh=window.ArchiveVinylMesh?.mount(host,{id:x.id,artist:x.artist,title:x.title,year:x.year,color:lib.foil(x),artwork:ad||undefined,onFallback:lost})||null}catch{mesh=null}
  stage.classList.toggle('vv-has-mesh',!!mesh);if(mesh){stage.dataset.renderer='webgl';mesh.setSpin(spin)}
 }
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||pointer)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,a:yaw,p:pitch};stage.setPointerCapture(e.pointerId)});
 stage.addEventListener('pointermove',e=>{if(!pointer||e.pointerId!==pointer.id)return;yaw=pointer.a+(e.clientX-pointer.x)*.65;pitch=Math.max(-74,Math.min(74,pointer.p-(e.clientY-pointer.y)*.45));draw()});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,()=>{pointer=null});
 stage.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){yaw=-16;pitch=8}else if(e.key==='ArrowLeft')yaw-=15;else if(e.key==='ArrowRight')yaw+=15;else pitch=Math.max(-74,Math.min(74,pitch+(e.key==='ArrowUp'?10:-10)));draw()});
 const close=()=>{if(disposed)return;disposed=true;controller.abort();clearTimeout(timer);artwork?.abort();currentArt?.abort();cancelAnimationFrame(raf);mesh?.dispose();mesh=null;if(d.open)d.close();d.remove();active=null;if(opener?.isConnected)opener.focus({preventScroll:true})};
 find('.vv-close').addEventListener('click',close);d.addEventListener('cancel',e=>{e.preventDefault();close()});d.addEventListener('close',close);d.addEventListener('click',e=>{if(e.target===d)close()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)setSpin(false)},{signal:controller.signal});
 window.addEventListener('pagehide',close,{signal:controller.signal});window.addEventListener('hashchange',close,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||e.key==='rated_token')close()},{signal:controller.signal});
 const pref=matchMedia('(prefers-reduced-motion: reduce)');pref.addEventListener('change',()=>{setSpin(false);pull=target;draw()},{signal:controller.signal});
 active={close};document.body.append(d);d.showModal();startMesh();draw();
}
window.ArchiveVinylUI=Object.freeze({token,request,mark,inspect,close:()=>active?.close(),num});
})();
