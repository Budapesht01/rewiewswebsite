/* PHONOTHEQUE · a private mark is not a review. All state belongs to the current account;
   external catalogues supply metadata only; playback requires a user-selected file. One inspectable object/context at a time. */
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
// Device-only, explicit opt-in. No file names, cloud uploads, embeds or provider media URLs.
// Memory cache is per active login (or this page for a guest); it never crosses users.
const MAX_FILE=128*1024*1024, memory=new Map(), vaultQueue=new Map();
let memoryOwner=token();
function privateMemory(owner){
 if(memoryOwner!==owner){memory.clear();memoryOwner=owner}
 return memory;
}
function rememberHere(owner,id,blob){
 const map=privateMemory(owner);map.delete(id);if(!blob)return;
 map.set(id,blob);let used=0;for(const b of map.values())used+=b.size;
 for(const [k,b] of map){if(used<=2*MAX_FILE&&map.size<=16)break;map.delete(k);used-=b.size}
}
const canStore=()=>{try{return !!(indexedDB&&crypto.subtle)}catch{return false}};
async function vaultName(owner){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('PHONOTHEQUE/device-session/v1\0'+owner));
 return 'archive-phonotheque-v1-'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
function operateVault(owner,id,method,value){
 if(!owner||!canStore())return Promise.reject(Error('local storage unavailable'));
 // Queue per login + object so a late save can never overwrite a later removal. Drop jobs on logout.
 const key=owner+'\0'+id;
 const job=(vaultQueue.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>{
  if(token()!==owner)throw Error('session changed');
  const name=await vaultName(owner);
  return new Promise((resolve,reject)=>{
   let db=null,tx=null,done=false,result;
   const finish=(ok,value)=>{if(done)return;done=true;clearTimeout(timer);db?.close();ok?resolve(value):reject(Error('private storage unavailable'))};
   const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(false)},3500);
   let req;try{req=indexedDB.open(name,1)}catch{return finish(false)}
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('records'))req.result.createObjectStore('records')};
   req.onerror=req.onblocked=()=>finish(false);
   req.onsuccess=()=>{
    db=req.result;if(done||token()!==owner){db.close();return finish(false)}
    try{tx=db.transaction('records',method==='get'?'readonly':'readwrite');const store=tx.objectStore('records');
     const op=method==='get'?store.get(id):method==='put'?store.put(value,id):store.delete(id);
     op.onsuccess=()=>{result=op.result};
     tx.oncomplete=()=>finish(token()===owner,result);tx.onabort=tx.onerror=()=>finish(false);
    }catch{finish(false)}
   };
  });
 });
 vaultQueue.set(key,job);job.finally(()=>{if(vaultQueue.get(key)===job)vaultQueue.delete(key)}).catch(()=>{});return job;
}
function purgeLogin(owner){if(owner&&canStore())void vaultName(owner).then(n=>indexedDB.deleteDatabase(n)).catch(()=>{})}
window.addEventListener('storage',e=>{
 if(e.key==='rated_token'||e.key===null){const old=memoryOwner;privateMemory(token());if(old&&old!==memoryOwner)purgeLogin(old)}
});
window.addEventListener('pagehide',()=>{memory.clear()});
const mimeByExt={mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',opus:'audio/ogg',m4a:'audio/mp4',aac:'audio/aac',weba:'audio/webm'};
function localDeck(x,container,lifetime,hooks){
 const owner=token(),eligible=!!owner&&canStore(),signal=lifetime.signal;
 if(memoryOwner&&memoryOwner!==owner)purgeLogin(memoryOwner);
 const remembered=privateMemory(owner);
 const section=el('section','vv-audio');section.setAttribute('aria-label','Звук пластинки');
 const meta=el('p','vv-audio-kicker','ДОРОЖКА   /   ЛИЧНАЯ КОПИЯ');
 const prompt=x.kind==='track'?'Подключи свой файл этого трека.':'Подключи свою запись с этого альбома.';
 const source=el('p','vv-audio-sub',prompt);
 const file=el('input','vv-audio-file');file.type='file';file.accept='audio/*,.mp3,.m4a,.flac,.wav,.ogg,.opus,.aac,.weba';file.hidden=true;
 const choose=button('Подключить файл',()=>file.click(),'vv-audio-pick');choose.dataset.vaction='file';
 const forget=button('Отвязать',()=>discard(),'vv-audio-forget');forget.dataset.vaction='forget';forget.hidden=true;
 const buttons=el('div','vv-audio-files');buttons.append(choose,forget);
 const status=el('p','vv-audio-status');status.setAttribute('role','status');
 const saveState=el('p','vv-audio-save');saveState.setAttribute('role','status');
 const check=el('input','vv-audio-remember');check.type='checkbox';
 const persist=el('label','vv-audio-consent');persist.append(check,el('span','','Запомнить в этом браузере для текущего входа'));persist.hidden=true;
 const note=el('p','vv-audio-privacy',eligible?'До 128 МБ. Без отметки «Запомнить» файл доступен до обновления страницы. На сервер не отправляется.':'Личный файл, до 128 МБ. Только до обновления страницы, без отправки на сервер.');
 const audio=el('audio','vv-player');audio.controls=true;audio.preload='metadata';audio.hidden=true;audio.setAttribute('aria-label','Личная дорожка: '+x.artist+' · '+x.title);audio.setAttribute('controlslist','noremoteplayback');audio.disableRemotePlayback=true;
 // Mobile Chromium can omit the native volume control in a narrow player.
 const level=el('label','vv-audio-level'),range=el('input');range.type='range';range.min='0';range.max='100';range.value='100';range.setAttribute('aria-label','Громкость дорожки');
 const gain=el('output','','100%');level.hidden=true;level.append(el('span','','Громкость'),range,gain);
 range.addEventListener('input',()=>{audio.muted=false;audio.volume=Number(range.value)/100},{signal});
 audio.addEventListener('volumechange',()=>{const v=Math.round((audio.muted?0:audio.volume)*100);range.value=String(v);gain.textContent=v+'%'},{signal});
 section.append(meta,source,file,buttons,audio,level,persist,status,saveState,note);container.after(section);
 let blob=null,url='',revision=0,dead=false,pending=false,storageRev=0,playing=false,ownerTimer=0,cancelProbe=null;
 const valid=()=>!dead&&owner===token()&&!signal.aborted;
 const msg=t=>{if(valid())status.textContent=t};
 const saveMsg=t=>{if(valid())saveState.textContent=t};
 const quiet='Без файла пластинка вращается без звука.';
 const invalid='Этот файл не воспроизводится. Выбери другой: MP3, M4A, FLAC, WAV или Ogg.';
 function matchScope(){if(owner===token()&&!dead)return true;if(!dead){const old=memoryOwner;privateMemory(token());if(old!==memoryOwner)purgeLogin(old);hooks.close()}return false}
 function state(on){playing=on;hooks.spin(on)}
 function stop(){pending=false;audio.pause();state(false)}
 function release(){
  stop();audio.removeAttribute('src');if(url){audio.load();URL.revokeObjectURL(url);url=''}
  blob=null;source.textContent=prompt;level.hidden=true;audio.hidden=true;forget.hidden=true;persist.hidden=true;choose.textContent='Подключить файл';
 }
 function bind(b){
  if(!valid())return;release();if(!(b instanceof Blob)||!b.size||b.size>MAX_FILE)return;
  blob=b;source.textContent=x.kind==='track'?'Твой файл этого трека.':'Твоя дорожка с этого альбома.';url=URL.createObjectURL(b);audio.src=url;level.hidden=false;audio.hidden=false;forget.hidden=false;persist.hidden=!eligible;choose.textContent='Сменить файл';
  hooks.spin(false);msg('Запись готова. Нажми «Крутить».');
 }
 function persistenceFailure(){check.checked=false;saveMsg('Не удалось сохранить копию в браузере. В этой вкладке запись доступна.')}
 async function persistChoice(){
  if(!eligible||!blob||!matchScope())return;
  const n=++storageRev,save=check.checked;saveMsg(save?'Сохраняем на устройстве…':'Удаляем копию из хранилища…');
  try{await operateVault(owner,x.id,save?'put':'delete',blob);
   if(valid()&&n===storageRev)saveMsg(save?'Запись сохранена для текущего входа на этом устройстве.':'Запись осталась только в этой вкладке.');
  }catch{if(valid()&&n===storageRev){if(save){persistenceFailure()}else{check.checked=true;saveMsg('Не удалось удалить сохранённую копию. Попробуй ещё раз.')}}}
 }
 function discard(){
  if(!matchScope())return;
  cancelProbe?.();saveMsg('');const needsDelete=eligible;const n=++revision;++storageRev;release();rememberHere(owner,x.id,null);check.checked=false;hooks.spin(false);msg(quiet);
  if(needsDelete)operateVault(owner,x.id,'delete').catch(()=>{if(valid()&&n===revision){forget.hidden=false;check.checked=true;saveMsg('Копия отсоединена, но не удалена из хранилища. Повтори «Отвязать».')}});
 }
 file.addEventListener('change',()=>{
  if(!matchScope())return;
  const f=file.files?.[0];file.value='';if(!f)return;
  const ext=f.name.split('.').pop().toLowerCase(),mime=mimeByExt[ext];
  if(!f.size||!mime||f.size>MAX_FILE){msg(f.size>MAX_FILE?'Файл больше 128 МБ. Выбери меньший файл.':invalid);return}
  cancelProbe?.();stop();const n=++revision,b=f.slice(0,f.size,mime);
  // Validate using the browser's real decoder before replacing a good recording. This
  // detached, muted metadata probe never plays and its only possible URL is a local Blob.
  const probe=new Audio(),objectURL=URL.createObjectURL(b);probe.preload='metadata';probe.muted=true;
  const timer=setTimeout(()=>complete(false),6500);
  function cleanup(){clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null;probe.removeAttribute('src');probe.load();URL.revokeObjectURL(objectURL);cancelProbe=null}
  function complete(ok){cleanup();if(!valid()||n!==revision)return;
   if(!ok){msg(invalid+(blob?' Прежняя дорожка оставлена.':''));return}
   const wasSaved=check.checked;++storageRev;saveMsg('');rememberHere(owner,x.id,b);bind(b);
   // Remove any older persistent copy, even if its asynchronous lookup had not finished.
   if(eligible)operateVault(owner,x.id,'delete').catch(()=>{});if(wasSaved)void persistChoice();
  }
  cancelProbe=cleanup;msg('Проверяем аудиофайл…');
  probe.onloadedmetadata=()=>complete(Number.isFinite(probe.duration)&&probe.duration>0);
  probe.onerror=()=>complete(false);probe.src=objectURL;probe.load();
 },{signal});
 check.addEventListener('change',persistChoice,{signal});
 // The native controls and the museum spin button share one real playback state.
 for(const type of ['playing','pause','waiting','ended','error'])audio.addEventListener(type,()=>{
  if(!blob||!matchScope())return;
  if(type==='playing'){if(audio.paused||audio.ended)return;pending=false;hooks.pull();state(true);msg('Играет твоя запись.')}
  else if(type==='error'){if(!audio.error)return;pending=false;state(false);msg(invalid)}
  else if(type==='ended'){if(!audio.ended)return;pending=false;state(false);msg('Дорожка закончилась. Можно включить снова.')}
  else if(type==='pause'){if(!audio.paused)return;pending=false;state(false);if(!audio.ended&&!audio.error)msg('На паузе.')}
  else if(!audio.paused&&!audio.ended){state(false);msg('Подготавливаем дорожку…')}
 },{signal});
 async function toggle(){
  if(!matchScope()||!blob)return;
  if(pending||!audio.paused){stop();msg('На паузе.');return}
  if(audio.error){msg(invalid);return}
  if(audio.ended)audio.currentTime=0;
  pending=true;const n=revision;msg('Подготавливаем дорожку…');
  try{await audio.play()}catch(e){if(valid()&&n===revision&&pending){pending=false;state(false);msg(e.name==='NotAllowedError'?'Браузер не включил звук. Нажми ▶ в плеере.':invalid)}}
 }
 const initial=remembered.get(x.id);if(initial)bind(initial);else msg(quiet);
 if(eligible){const n=revision;operateVault(owner,x.id,'get').then(b=>{
  if(!valid()||n!==revision||!(b instanceof Blob)||!b.size||b.size>MAX_FILE)return;
  if(!blob){rememberHere(owner,x.id,b);bind(b)}check.checked=true;
 }).catch(()=>{})}
 // Actual navigation and cross-tab logout have immediate handlers. Also catch same-document
 // storage mutations by other modules (which do not emit a storage event in their own tab).
 ownerTimer=setInterval(matchScope,400);
 signal.addEventListener('abort',()=>{dead=true;cancelProbe?.();clearInterval(ownerTimer);release()},{once:true});
 return {has:()=>!!blob,toggle,stop,playing:()=>playing,noFile:()=>msg(quiet)};
}

let active=null;
function inspect(x,opener,entry=null){
 if(!x||!lib.byId(x.id))return;
 active?.close();const d=el('dialog','vv-dialog');d.id='vinyl-viewer';d.setAttribute('aria-labelledby','vv-title');
 // Static UI fragments only; album and user data always enter through textContent.
 d.innerHTML='<div class="vv-shell"><div class="vv-top"><span>THE ARCHIVE <i>/</i> ОБЪЕКТ ЗВУКА</span><button class="vv-close" type="button" aria-label="Закрыть осмотр" autofocus>×</button></div><div class="vv-body"><div class="vv-work"><div class="vv-stage" role="group" tabindex="0" aria-label="Повернуть пластинку. Используй стрелки или проведи пальцем."><div class="vv-stage-top" aria-hidden="true"><span>ПРОЕКЦИЯ</span><span class="vv-pose"></span></div><div class="vv-object" aria-hidden="true"></div><div class="vv-host" aria-hidden="true"></div><span class="vv-stage-foot" aria-hidden="true">FIG. I <i></i> ФОНОТЕКА</span></div><p class="vv-tip">Проведи по объекту или нажми стрелку, чтобы повернуть.</p></div><div class="vv-info"><p class="vv-code"></p><h2 id="vv-title"></h2><p class="vv-by"></p><p class="vv-score"></p><div class="vv-rule"></div><div class="vv-actions"></div><div class="vv-artbox"></div><p class="vv-credit">Визуальная реконструкция, не копия заводского издания. Звук подключается отдельно.</p><div class="vv-links"></div></div></div></div>';
 const find=s=>q(d,s),stage=find('.vv-stage'),object=find('.vv-object'),host=find('.vv-host'),artbox=find('.vv-artbox');
 const controller=new AbortController();let deck=null,mesh=null,pointer=null,raf=0,spin=false,disposed=false,artwork=null,timer=0,currentArt=null;
 let yaw=-16,pitch=8,pull=.10,target=pull,phase=0,frameAt=0,ad=null;
 const CSSback=fallback(x);object.append(CSSback);stage.style.setProperty('--ink',lib.foil(x));stage.style.setProperty('--stock',x.bg);
 find('.vv-code').textContent=[lib.code(x),x.year].filter(Boolean).join('   /   ');
 find('#vv-title').textContent=x.title;find('.vv-by').textContent=x.artist;
 find('.vv-score').textContent=entry?(entry.score==null?'Без личной оценки':'Твоя оценка: '+num(entry.score)+' / 110'):'';
 const act=(key,txt,fn)=>{const b=button(txt,fn);b.dataset.vaction=key;return b};
 const pullBtn=act('pull','Вынуть пластинку',()=>{target=target>.6 ? .1 : 1;if(target<.6){deck?.stop();setSpin(false)}liner.hidden=target<.6;if(liner.hidden)liner.open=false;pullBtn.setAttribute('aria-pressed',String(target>.6));pullBtn.textContent=target>.6?'Убрать в конверт':'Вынуть пластинку';animate()});
 const reverse=act('reverse','Оборот ↻',()=>{yaw+=180;draw()});
 const spinBtn=act('spin','Крутить',()=>{if(target<.6)pullBtn.click();if(deck?.has()){void deck.toggle();return}deck?.noFile();if(reduce()){phase=(phase+45)%360;draw()}else setSpin(!spin)});
 function setSpin(on){spin=on;const moving=on&&!reduce();mesh?.setSpin(moving);stage.classList.toggle('vv-spinning',moving);spinBtn.setAttribute('aria-pressed',String(on));spinBtn.textContent=deck?.has()?(on?'Пауза':'Крутить'):reduce()?'Провернуть на 45°':spin?'Остановить':'Крутить'}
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
   find('.vv-credit').textContent='Лицевая обложка цифрового издания: Deezer. Оборот и диск реконструированы.';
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
 const listing=lib.byId(x.id)?.source;
 if(listing?.startsWith('https://')){const a=link(x.kind==='track'?'Трек у источника ↗':'Релиз у источника ↗',listing,'vv-link');a.target='_blank';a.rel='noopener noreferrer';find('.vv-links').append(a)}
 const lost=()=>{if(disposed)return;stage.classList.remove('vv-has-mesh');stage.dataset.renderer='css';mesh=null};
 function startMesh(){if(disposed)return;host.replaceChildren();stage.dataset.renderer='css';
  try{mesh=window.ArchiveVinylMesh?.mount(host,{id:x.id,artist:x.artist,title:x.title,year:x.year,color:lib.foil(x),artwork:ad||undefined,onFallback:lost})||null}catch{mesh=null}
  stage.classList.toggle('vv-has-mesh',!!mesh);if(mesh){stage.dataset.renderer='webgl';mesh.setSpin(spin&&!reduce())}
 }
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||pointer)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,a:yaw,p:pitch};stage.setPointerCapture(e.pointerId)});
 stage.addEventListener('pointermove',e=>{if(!pointer||e.pointerId!==pointer.id)return;yaw=pointer.a+(e.clientX-pointer.x)*.65;pitch=Math.max(-74,Math.min(74,pointer.p-(e.clientY-pointer.y)*.45));draw()});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,()=>{pointer=null});
 stage.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){yaw=-16;pitch=8}else if(e.key==='ArrowLeft')yaw-=15;else if(e.key==='ArrowRight')yaw+=15;else pitch=Math.max(-74,Math.min(74,pitch+(e.key==='ArrowUp'?10:-10)));draw()});
 const close=()=>{if(disposed)return;disposed=true;controller.abort();clearTimeout(timer);artwork?.abort();currentArt?.abort();cancelAnimationFrame(raf);mesh?.dispose();mesh=null;if(d.open)d.close();d.remove();active=null;if(opener?.isConnected)opener.focus({preventScroll:true})};
 find('.vv-close').addEventListener('click',close);d.addEventListener('cancel',e=>{e.preventDefault();close()});d.addEventListener('close',close);d.addEventListener('click',e=>{if(e.target===d)close()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){deck?.stop();setSpin(false)}},{signal:controller.signal});
 window.addEventListener('pagehide',close,{signal:controller.signal});window.addEventListener('hashchange',close,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||e.key==='rated_token')close()},{signal:controller.signal});
 const pref=matchMedia('(prefers-reduced-motion: reduce)');pref.addEventListener('change',()=>{setSpin(deck?.playing()||false);pull=target;draw()},{signal:controller.signal});
 deck=localDeck(x,liner,controller,{spin:setSpin,pull:()=>{if(target<.6)pullBtn.click()},close});setSpin(false);
 active={close};document.body.append(d);d.showModal();startMesh();draw();
}
window.ArchiveVinylUI=Object.freeze({token,request,mark,inspect,close:()=>active?.close(),num});
})();
