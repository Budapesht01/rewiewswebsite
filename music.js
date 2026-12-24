/* THE ARCHIVE · Music Wing. Cover studies are generated geometry, not album sleeve reproductions. */
(() => {
'use strict';
const {data,editions,byId,code,art,loadStoreEdition}=window.ArchiveMusicLibrary;
const $=q=>document.querySelector(q), get=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const btn=(txt,fn,cls='secondary')=>{const b=node('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
const fold=s=>String(s).trim().toLocaleLowerCase('ru').replace(/ё/g,'е');
const search=get('search'),genre=get('genre'),order=get('order'),catalog=get('catalog'),journal=get('journal'),form=get('entry-form');
const detail=get('album-page'),editor=get('editor'),ask=get('confirm-delete'), list=get('journal-list'),KEY='ta.music.v1';
let active='catalog',editing=null,removing=null,toastTimer, journalRows=[],readFault='';
function today(){const t=new Date();return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())}
function prettyDate(s){const parts=s.split('-');return [parts[2],parts[1],parts[0]].join('.')}
function isDay(s){return typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T12:00:00Z')) && new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s}
function validEntry(x){return x && typeof x==='object' && typeof x.id==='string' && typeof x.artist==='string' && x.artist.length<=100 && x.artist.trim() && typeof x.title==='string' && x.title.length<=150 && x.title.trim() && isDay(x.date) && typeof x.note==='string' && x.note.length<=1600 && (x.score===null || Number.isInteger(x.score)&&x.score>=0&&x.score<=100)}
function checked(doc){
 if(!doc||doc.version!==1||!Array.isArray(doc.entries)||!doc.entries.every(validEntry)||new Set(doc.entries.map(x=>x.id)).size!==doc.entries.length)throw Error('format');
 return doc;
}
function portable(x){
 const criteria=x.criteria && ['sound','craft','echo'].every(k=>Number.isInteger(x.criteria[k]) && x.criteria[k]>=0 && x.criteria[k]<=10)
 ?{sound:x.criteria.sound,craft:x.criteria.craft,echo:x.criteria.echo}:null;
 if(x.score!==null && (criteria===null || Math.round((criteria.sound*40+criteria.craft*35+criteria.echo*25)/10)!==x.score))throw Error('format');
 if(!x.id.length||x.id.length>120)throw Error('format');
 return {id:x.id,albumId:typeof x.albumId==='string' && byId(x.albumId)?x.albumId:null,artist:x.artist,title:x.title,date:x.date,note:x.note,score:x.score,criteria};
}
function read(){
 try{const raw=localStorage.getItem(KEY);if(raw===null)return{version:1,entries:[]}; return checked(JSON.parse(raw));}catch(err){throw Error(err.message==='format'||err instanceof SyntaxError?'Не удалось прочитать формат журнала. Архив не изменён.':'Не удалось получить доступ к хранилищу браузера.')}
}
function refresh(){try{journalRows=read().entries;readFault=''}catch(e){readFault=e.message;journalRows=[]}get('journal-count').textContent=readFault?'?':pad(journalRows.length);if(active==='journal')drawJournal()}
function write(action){try{const doc=read();action(doc.entries);localStorage.setItem(KEY,JSON.stringify(doc));refresh();return true}catch(e){const msg=e.name==='QuotaExceededError'?'Память браузера заполнена. Скачай резервную копию журнала.':e.message.startsWith('Не удалось')||e.message.startsWith('Запись уже')?e.message:'Сохранение недоступно. Проверь разрешение браузера на хранение данных.';if(editor.open)get('form-error').textContent=msg;else toast(msg);return false}}
function toast(msg){const t=get('toast');clearTimeout(toastTimer);t.textContent=msg;toastTimer=setTimeout(()=>{t.textContent=''},4400)}
function select(which){if(which!=='catalog')clearPreview();active=which;catalog.hidden=which!=='catalog';journal.hidden=which!=='journal';for(const id of ['catalog','journal']){const t=get(id+'-tab');t.classList.toggle('selected',which===id);t.setAttribute('aria-pressed',String(which===id))}if(which==='journal')refresh()}
function draw(){
 const text=fold(search.value),sel=genre.value;
 const a=data.filter(x=>(!sel||x.genre===sel) && fold([x.artist,x.title,x.track,x.genre,x.year,code(x)].join(' ')).includes(text));
 if(order.value==='recent')a.sort((x,y)=>y.year-x.year||x.n-y.n);
 else if(order.value==='early')a.sort((x,y)=>x.year-y.year||x.n-y.n);
 else if(order.value==='alpha')a.sort((x,y)=>x.title.localeCompare(y.title,'ru',{sensitivity:'base'}));
 clearPreview();const grid=get('titles');grid.replaceChildren(...a.map(albumTile));
 get('count').textContent='Найдено: '+a.length+' из '+data.length;get('empty-catalog').hidden=!!a.length;
}
const option=get('cover-hover');
let scheduled=null,preview=null,lastAutoStart=0;
function clearPreview(){
 if(scheduled){clearTimeout(scheduled.timer);scheduled=null}
 if(preview){const prior=preview;preview=null;prior.work?.abort();prior.tile.root.classList.remove('has-preview','preview-wait','preview-error');
  prior.tile.panel.hidden=true;prior.tile.panel.replaceChildren();prior.tile.status.textContent='';
  prior.tile.toggle.setAttribute('aria-expanded','false');prior.tile.toggle.setAttribute('aria-label','Показать обложку: '+prior.tile.x.title);
  prior.tile.toggle.textContent='Обложка'}
}
function considerPreview(tile){
 if(!option.checked||!detail.hidden||preview?.pinned||preview?.tile===tile||scheduled?.tile===tile)return;
 clearPreview();
 const timer=setTimeout(()=>{if(scheduled?.tile!==tile)return;scheduled=null;lastAutoStart=Date.now();openTilePreview(tile,false)},Math.max(420,1300-(Date.now()-lastAutoStart)));
 scheduled={tile,timer};
}
function leavePreview(tile){
 if(scheduled?.tile===tile || preview?.tile===tile && !preview.pinned)clearPreview();
}
async function openTilePreview(tile,pinned){
 if(!detail.hidden||active!=='catalog')return;
 if(preview?.tile===tile && !tile.root.classList.contains('preview-error')){
  if(pinned && !preview.pinned){preview.pinned=true;return}
  if(pinned)clearPreview();return;
 }
 clearPreview();const work=new AbortController(),session={tile,pinned,work};preview=session;
 tile.root.classList.add('preview-wait');tile.status.textContent='Загружаем обложку…';
 const timer=setTimeout(()=>work.abort(),6500);
 try{
  const {img,go}=await loadStoreEdition(tile.x,work.signal);
  if(preview!==session)return;
  tile.panel.replaceChildren(img,go);tile.panel.hidden=false;tile.root.classList.add('has-preview');
  tile.toggle.setAttribute('aria-expanded','true');tile.toggle.setAttribute('aria-label','Скрыть обложку: '+tile.x.title);
  tile.toggle.textContent='Скрыть';tile.status.textContent='Обложка загружена.';
 }catch(e){
  if(preview!==session)return;
  tile.root.classList.add('preview-error');tile.status.textContent='Обложка недоступна.';
 }finally{clearTimeout(timer);if(preview===session)tile.root.classList.remove('preview-wait')}
}
function albumTile(x){
 const root=node('article','album-tile cinema-frame cinema-frame--square');
 const main=btn('',()=>showDetail(x),'record-card');main.setAttribute('aria-label','Открыть: '+x.artist+' · '+x.title);
 const artBox=art(x,false);artBox.classList.add('cinema-art');
 const overlay=node('span','album-caption');overlay.append(node('span','card-title',x.title),node('span','card-sub',x.artist),node('span','card-foot',x.year+' / '+x.genre));
 main.append(artBox,node('span','album-grain'),overlay,node('span','card-idx',code(x)));
 const panel=node('div','album-preview'),status=node('p','album-status'),toggle=btn('Обложка',()=>openTilePreview(tile,true),'album-toggle');
 panel.id='catalog-cover-'+x.id;panel.hidden=true;toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
 toggle.setAttribute('aria-label','Показать обложку: '+x.title);status.setAttribute('role','status');
 const tile={root,x,main,toggle,panel,status};
 root.append(main,toggle,panel,status);
 root.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&matchMedia('(hover:hover)').matches)considerPreview(tile)});
 root.addEventListener('pointerleave',()=>{if(!root.querySelector(':focus-visible'))leavePreview(tile)});
 root.addEventListener('focusin',e=>{if(e.target===main && main.matches(':focus-visible'))considerPreview(tile)});
 root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget) && !root.matches(':hover'))leavePreview(tile)});
 return root;
}
option.addEventListener('change',()=>{if(!option.checked)clearPreview()});
get('titles').addEventListener('keydown',e=>{if(e.key==='Escape'&&(preview||scheduled)){
 const trigger=preview?.tile.toggle||scheduled?.tile.toggle;clearPreview();trigger?.focus();e.preventDefault()
}});
let closeEdition=()=>{};
function storeEdition(x){
 if(!Number.isSafeInteger(editions[x.id]))return node('div');
 const block=node('section','itunes-block'),panel=node('div','itunes-panel'),status=node('p','footnote artwork-status');
 const toggle=btn('Показать обложку из iTunes Store',show,'secondary');
 panel.id='itunes-edition';panel.hidden=true;toggle.setAttribute('aria-controls',panel.id);
 toggle.setAttribute('aria-expanded','false');status.setAttribute('role','status');
 block.append(toggle,node('p','footnote','По нажатию iTunes получает IP и публичный номер издания, но не данные журнала.'),status,panel);
 let controller=null;
 function clear(){controller?.abort();controller=null;panel.replaceChildren();panel.hidden=true}
 closeEdition=clear;
 async function show(){
  if(controller && toggle.getAttribute('aria-busy')==='true')return;
  if(!panel.hidden){clear();toggle.setAttribute('aria-expanded','false');toggle.textContent='Показать обложку из iTunes Store';status.textContent='';return}
  clear();toggle.setAttribute('aria-disabled','true');toggle.setAttribute('aria-busy','true');status.textContent='Запрашиваем обложку в iTunes Store…';
  const work=controller=new AbortController(),timeout=setTimeout(()=>work.abort(),6500);
  try{
   const {img,go}=await loadStoreEdition(x,work.signal);
   if(controller!==work)return;
   const copy=node('div','itunes-copy');
   copy.append(node('p','code','ИЗДАНИЕ / США'),node('p','itunes-title',x.title+' · '+x.artist),go,node('p','footnote','Обложка предоставлена iTunes Store.'));
   panel.replaceChildren(img,copy);panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.textContent='Скрыть обложку';status.textContent='Обложка загружена.';
  }catch(e){if(controller!==work)return;clear();status.textContent='Обложка недоступна. Архивная иллюстрация и карточка остались на месте.'}
  finally{clearTimeout(timeout);toggle.removeAttribute('aria-disabled');toggle.removeAttribute('aria-busy')}
 }
 return block;
}
const numberText=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const scoreText=n=>numberText.format(n),MAX_PUBLIC=110;
function scoreTotal(template,scores){
 const raw=template.reduce((sum,c,i)=>sum+scores[i]*c.multiplier,0);
 const maxRaw=template.reduce((sum,c)=>sum+10*c.multiplier,0);
 return Number(((raw/maxRaw)*MAX_PUBLIC).toFixed(2));
}
const sealPaths=new Set(['/museum-seal-folio.svg','/museum-seal-orbit.svg','/museum-seal-index.svg']);
let dossier=null,backFocus=null,backScroll=0,publicRemoval=null;
const reveal=get('music-reveal'),deletePublic=get('music-review-delete');
function readToken(){try{const t=localStorage.getItem('rated_token');return typeof t==='string'&&t.length<=8192?t:''}catch(e){return ''}}
function requestError(status){const e=new Error('music request');e.status=status;return e}
async function musicRequest(path,{method='GET',body,token='',signal}={}){
 const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,10000);
 if(signal?.aborted)c.abort();else signal?.addEventListener('abort',abort,{once:true});
 try {
  const headers={Accept:'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/json';
  const reply=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,signal:c.signal,redirect:'error',cache:'no-store',credentials:'same-origin'});
  if(!reply.ok)throw requestError(reply.status);
  return await reply.json();
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
function publicCriteria(raw){
 // The server owns the order, labels and coefficients. Never submit the obsolete three-row form.
 if(!Array.isArray(raw)||raw.length!==11||raw.some((c,i)=>!c||typeof c.key!=='string'||
   !/^[a-z][a-z0-9_]{0,40}$/.test(c.key)||typeof c.name!=='string'||!c.name.trim()||
   c.name.length>100||!Number.isFinite(c.multiplier)||(i===10?c.multiplier!==0:c.multiplier<=0||c.multiplier>10))
   ||new Set(raw.map(c=>c.key)).size!==raw.length||new Set(raw.map(c=>c.name)).size!==raw.length)throw Error('criteria');
 return raw.map(({key,name,multiplier})=>({key,name,multiplier}));
}
function validScore(n){return Number.isFinite(n)&&n>=0&&n<=10}
function publicReviews(raw,x){
 if(!Array.isArray(raw))throw Error('reviews');
 return raw.filter(r=>r&&r.mediaType==='music'&&r.exhibitId===x.id&&typeof r._id==='string'&&/^[a-f0-9]{24}$/i.test(r._id)
  &&typeof r.username==='string'&&r.username.length<=80&&Number.isFinite(r.totalScore)&&r.totalScore>=0&&r.totalScore<=MAX_PUBLIC
  &&Array.isArray(r.criteria)).map(r=>({_id:r._id,username:r.username,totalScore:r.totalScore,
    createdAt:typeof r.createdAt==='string'?r.createdAt:'',comment:typeof r.comment==='string'?r.comment.slice(0,6000):'',
    signatureData:sealPaths.has(r.signatureData)?r.signatureData:'',isOwn:r.isOwn===true,
    criteria:r.criteria.filter(c=>c&&validScore(c.score)&&typeof c.name==='string').slice(0,11).map(c=>({name:c.name.slice(0,100),score:c.score,independent:c.multiplier===0}))}));
}
function dossierMedia(state){
 const x=state.album,media=node('div','dossier-media'),face=node('div','dossier-folio'),view=node('figure','record-table');
 view.setAttribute('aria-hidden','true');
 const sleeve=node('div','dossier-sleeve'),disc=node('div','vinyl-disc'),round=node('div','vinyl-press');
 const stamp=node('span','vinyl-stamp',String(x.n+1).padStart(3,'0'));
 round.append(stamp,node('i'));disc.append(round);sleeve.append(art(x,false),node('span','sleeve-number',code(x)));
 const needle=node('i','vinyl-needle');
 view.append(disc,sleeve,needle);
 const panel=node('div','vinyl-controls'),play=btn('Показать пластинку',()=>{
  const playing=play.getAttribute('aria-pressed')==='true';play.setAttribute('aria-pressed',String(!playing));
  view.classList.toggle('groove-open',!playing);view.classList.toggle('groove-seen',true);
  play.textContent=playing?'Показать пластинку':'Вернуть в конверт';
 },'secondary vinyl-toggle');
 play.setAttribute('aria-pressed','false');
 panel.append(play,node('span','footnote','Визуальный эффект, без звука'));
 const inspect=btn('Осмотреть в 3D',()=>window.ArchiveVinylUI.inspect(x,inspect),'primary vinyl-inspect-link');
 panel.prepend(inspect);face.append(view,panel);media.append(face);
 const info=node('div','dossier-info'),title=node('h1','dossier-heading',x.title);title.id='dossier-title';title.tabIndex=-1;
 const artCode=node('p','eyebrow','// ЗАЛ ЗВУКА / АЛЬБОМ'),meta=node('p','dossier-meta',x.artist+'  /  '+x.year+'  /  '+x.genre);
 const scoreBox=node('div','dossier-score');state.scoreMount=scoreBox;scoreBox.setAttribute('aria-live','polite');
 const quickRate=btn('Оценить альбом ↓',()=>{const destination=get('rate-title');destination.focus({preventScroll:true});destination.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})},'primary dossier-rating-link');
 const cue=node('div','dossier-cue');cue.append(node('p','code','ТОЧКА ВХОДА / 01'),node('h2','entry-track',x.track),node('p','note-copy',x.prompt));
 const privateOps=node('div','dossier-actions');
 const month=node('a','secondary','В мой месяц ↗');
 month.href='personal-wing.html#'+new URLSearchParams({kind:'music',title:x.artist+' · '+x.title,ref:x.id}).toString();
 privateOps.append(btn('Записать в личный журнал',()=>openEditor(null,x),'secondary'),month);
 const source=node('a','source','Страница релиза у артиста или издателя ↗');source.href=x.source;source.target='_blank';source.rel='noopener noreferrer';
 const mark=node('section','vinyl-mark');mark.setAttribute('aria-label','Статус прослушивания');
 window.ArchiveVinylUI.mark(mark,x,state.abort.signal);
 info.append(artCode,title,meta,scoreBox,quickRate,mark,cue,privateOps,source,storeEdition(x));
 media.append(info);return media;
}
function dossierScore(d){
 const p=d.scoreMount;
 if(d.reportsError){p.replaceChildren(node('p','note-copy','Публичную оценку пока не удалось загрузить.'));return}
 if(!d.reviews){p.replaceChildren(node('p','note-copy','Читаем отчёты фонотеки…'));return}
 if(!d.reviews.length){p.replaceChildren(node('p','note-copy','Публичных оценок пока нет.'));return}
 const mean=d.reviews.reduce((a,r)=>a+r.totalScore,0)/d.reviews.length;
 const r=node('div','dossier-score-row'),value=node('strong',mean>100?'score-glyph gold':'score-glyph',scoreText(mean));
 r.append(node('span','score-sum','Σ ='),value,node('span','score-denom','/ '+MAX_PUBLIC));
 p.replaceChildren(r,node('p','score-caption','СРЕДНЕЕ ИЗ ПОКАЗАННЫХ ОТЧЁТОВ · '+d.reviews.length));
}
function reportCard(r){
 const card=node('article','music-report'),row=node('div','music-report-header'),identity=node('div','report-identity');identity.append(node('h3','report-name',r.username));
 const t=new Date(r.createdAt);if(Number.isFinite(t.getTime())){const time=node('time','report-date',t.toLocaleDateString('ru-RU'));time.dateTime=t.toISOString();identity.append(time)}
 if(r.isOwn)identity.append(node('span','code own-report','ВАША ОЦЕНКА'));
 const score=node('p',r.totalScore>100?'report-score gold':'report-score');score.append(node('strong','',scoreText(r.totalScore)),node('span','score-denom',' / '+MAX_PUBLIC));row.append(identity,score);card.append(row);
 if(r.criteria.length){
  const fold=node('details','music-breakdown'),legacy=r.criteria.length===3;
  const summary=node('summary','',legacy?'Первоначальная шкала · 3 критерия':'Разбор оценки · '+r.criteria.length+' пунктов');
  const recap=node('div','report-criteria');for(const c of r.criteria){const item=node('div','report-criterion'+(c.independent?' is-independent':''));
   const label=node('span','',c.name),value=node('b','report-mark',scoreText(c.score)+' / 10'),meter=node('progress');meter.value=c.score;meter.max=10;meter.setAttribute('aria-label',c.name+': '+scoreText(c.score)+' из 10');item.append(label,value,meter);recap.append(item)}
  fold.append(summary,recap);card.append(fold)
 }
 if(r.comment)card.append(node('p','report-comment',r.comment));
 if(r.signatureData){const mark=node('img','report-seal');mark.src=r.signatureData;mark.alt='Архивная печать';mark.width=36;mark.height=36;card.append(mark)}
 return card;
}
function paintReports(d){
 const p=get('music-reports');dossierScore(d);
 get('reports-title').textContent='// ОТЧЁТЫ'+(d.reviews?' · '+d.reviews.length:'');
 if(d.reportsError){p.replaceChildren(node('p','note-copy','Не удалось открыть публичные отчёты.'),btn('Загрузить ещё раз',()=>loadDossier(d)));return}
 if(!d.reviews){p.replaceChildren(node('p','note-copy','Загружаем отчёты…'));return}
 if(!d.reviews.length){p.replaceChildren(node('p','note-copy','На этой пластинке пока нет публичных отметок.'));return}
 p.replaceChildren(...d.reviews.map(reportCard));
}
function signInMessage(p,message='Войдите в THE ARCHIVE, чтобы опубликовать оценку.'){
 const link=node('a','primary','Войти в архив ↗');link.href='cinema.html';link.target='_blank';link.rel='noopener noreferrer';
 p.replaceChildren(node('p','note-copy',message),link,node('p','footnote','Вход откроется в новой вкладке. Здесь останется досье.'));
}
function paintRating(d,focusForm=false){
 const p=get('music-rate'),guest=d.needLogin||!readToken();
 if(d.criteriaError||d.reportsError){p.replaceChildren(node('p','note-copy','Не удалось открыть оценочный лист.'),btn('Загрузить ещё раз',()=>loadDossier(d)));return}
 if(!d.criteria||!d.reviews){p.replaceChildren(node('p','note-copy','Готовим оценочный лист…'));return}
 const own=!guest&&d.reviews.find(r=>r.isOwn),f=node('form','public-rating'),sliders=[];
 const previous=new Map((own?.criteria||[]).map(c=>[c.name,c.score])),legacy=!!own&&d.criteria.some(c=>!previous.has(c.name));
 const inProgress=d.draft&&(d.draft.reviewId===(own?own._id:null))?d.draft:null;
 f.append(node('p','music-sheet-id','ФОНОТЕКА  /  '+code(d.album)),
  node('h3','music-sheet-title',own?'Ваше наблюдение':'Лист прослушивания'),
  node('p','music-sheet-intro','Десять критериев составляют оценку альбома. Общее впечатление записывается отдельно. Шаг шкалы: 0,5.'));
 if(guest)f.append(node('p','music-guest',d.needLogin?'Сеанс закончился. Шкала доступна для пробы; для публикации войдите заново.':'Можно попробовать шкалу без входа. Только подписанные отзывы появляются в архиве.'));
 if(legacy){const info=node('div','legacy-music-note');info.append(node('strong','','Сохранённая оценка: '+scoreText(own.totalScore)+' / 110'),
   node('p','','Она останется в архиве без изменений. Для нового отчёта выберите балл в каждой новой строке и подпишите отзыв.'));f.append(info)}
 const intro=node('div','music-sheet-guide');intro.append(node('span','','№ / КРИТЕРИЙ'),node('span','','БАЛЛ · ВЕС'));f.append(intro);
 for(const [i,c] of d.criteria.entries()){
  const separate=c.multiplier===0,missing=legacy&&!previous.has(c.name)&&!inProgress?.touched?.includes(c.key);
  const wrap=node('div','music-criterion'+(separate?' independent-row':'')),name=node('label','criterion-label'),idx=node('span','criterion-index',pad(i+1));
  idx.setAttribute('aria-hidden','true');name.append(idx,node('span','',c.name));const control=node('div','criterion-ui'),range=node('input','music-slider');
  range.id='mu-score-'+c.key;name.htmlFor=range.id;range.type='range';range.min='0';range.max='10';range.step='0.5';range.value=inProgress?.values?.[c.key]??previous.get(c.name)??5;
  const value=node('span','criterion-value'),weight=node('span','criterion-weight',separate?'отдельно':'×'+scoreText(c.multiplier));
  value.setAttribute('aria-hidden','true');control.append(range,value,weight);wrap.append(name,control);
  if(separate){const tip=node('span','independent-caption','Без веса · не влияет на итог / 110');tip.id='mu-independent-tip';range.setAttribute('aria-describedby',tip.id);wrap.append(tip)}
  const part={c,range,value,wrap,touched:!missing,confirm:null};
  if(missing){const confirm=btn('Оставить 5 из 10',()=>{touch(part);sync();draft();range.focus()},'criterion-confirm');confirm.setAttribute('aria-label','Оставить 5 из 10: '+c.name);part.confirm=confirm;wrap.append(confirm)}
  sliders.push(part);f.append(wrap)
 }
 const sum=node('div','music-live-score'),out=node('output','score-glyph');out.setAttribute('aria-live','off');out.id='music-total';
 sum.append(node('span','code','Σ  /  ВАШ ИТОГ'),out,node('span','score-denom','/ '+MAX_PUBLIC));
 const sumStatus=node('p','music-sheet-status');sumStatus.setAttribute('aria-live','polite');f.append(sum,sumStatus);
 const label=node('label','rate-comment-label'),comment=node('textarea','public-comment');comment.maxLength=6000;comment.rows=4;comment.placeholder='Что вы услышали в этом альбоме?';comment.value=inProgress?.comment??own?.comment??'';label.append(node('span','','Комментарий к отзыву · необязательно'),comment);
 const consent=node('label','public-consent'),check=node('input');check.type='checkbox';check.required=true;const sealNote=node('span');sealNote.append(node('b','','Подписать отзыв'),node('small','','Поставить личную архивную печать рядом с оценкой'));consent.append(check,sealNote);
 const error=node('p','error');error.setAttribute('role','alert');const actions=node('div','public-actions'),send=node('button','primary',own?'Обновить оценку':'Опубликовать оценку');send.type='submit';actions.append(send);
 if(own)actions.append(btn('Удалить оценку',()=>{publicRemoval={d,own,source:document.activeElement};deletePublic.showModal()},'secondary'));
 f.append(label);
 if(guest){const invite=node('div','music-guest-footer');signInMessage(invite,'Публикация с личной подписью доступна после входа.');f.append(invite)}
 else f.append(consent,error,actions);
 const draft=()=>{d.draft={reviewId:own?own._id:null,values:Object.fromEntries(sliders.map(({c,range})=>[c.key,Number(range.value)])),
  touched:sliders.filter(s=>s.touched).map(s=>s.c.key),comment:comment.value}};
 function touch(part){part.touched=true;if(part.confirm){part.confirm.remove();part.confirm=null}}
 function sync(){
  const scores=sliders.map(({range,value,touched,wrap})=>{const n=Number(range.value);value.textContent=touched?scoreText(n):'—';
   range.setAttribute('aria-valuetext',touched?scoreText(n)+' из 10':'Ещё не выбрано, ползунок на 5 из 10');range.style.setProperty('--criterion-progress',(n*10)+'%');wrap.classList.toggle('is-unset',!touched);return n});
  const missing=sliders.filter(s=>!s.touched).length,total=missing?null:scoreTotal(d.criteria,scores);
  out.textContent=total===null?'—':scoreText(total);sum.classList.toggle('gold',total!==null&&total>100);
  sum.style.setProperty('--music-progress',((total??0)/MAX_PUBLIC*100)+'%');
  sumStatus.textContent=missing?'Осталось выставить баллы: '+missing+'.':'';sumStatus.hidden=!missing;
 }
 for(const s of sliders)s.range.addEventListener('input',()=>{touch(s);sync();draft()});
 comment.addEventListener('input',draft);f.addEventListener('submit',async e=>{
  e.preventDefault();if(guest||!check.checked||send.disabled||dossier!==d)return;
  const missing=sliders.find(s=>!s.touched);if(missing){error.textContent='Выберите балл для каждого нового критерия.';missing.range.focus();return}
  draft();send.disabled=true;error.textContent='';
  const attrs={criteria:sliders.map(({c})=>({score:d.draft.values[c.key]})),comment:d.draft.comment.trim(),sealAccepted:true};
  try{
   const token=readToken();if(!token)throw requestError(401);
   const payload=await musicRequest(own?'/api/reviews/'+own._id:'/api/reviews',{method:own?'PUT':'POST',token,
     body:own?attrs:{...attrs,mediaType:'music',exhibitId:d.album.id},signal:d.abort.signal});
   if(dossier!==d)return;
   if(!Number.isFinite(payload?.totalScore)||payload.totalScore<0||payload.totalScore>MAX_PUBLIC){
    d.draft=null;toast('Отчёт отправлен. Обновляем досье…');await loadDossier(d,{focusForm:true});return
   }
   d.draft=null;await loadDossier(d);
   if(dossier===d)showResult(d.album,payload.totalScore,!!own);
  }catch(e){if(dossier!==d)return;
   if(e.status===401){d.needLogin=true;paintRating(d);return}
   error.textContent=e.status===409?'Оценка уже есть. Обновите отчёты ниже, сохранив черновик.':'Не удалось сохранить оценку. Текст и значения остались в форме.';
   if(e.status===409&&!error.querySelector('button'))error.append(document.createTextNode(' '),btn('Обновить отчёты',()=>loadDossier(d)));
  }finally{send.disabled=false}
 });
 sync();p.replaceChildren(f);if(focusForm)f.querySelector('input, a, button')?.focus();
}
async function loadDossier(d,{focusForm=false}={}){
 if(dossier!==d)return;
 const seq=++d.loading;d.reportsError=false;d.criteriaError=false;
 paintReports(d);paintRating(d);
 const token=readToken();
 const reads=[musicRequest('/api/criteria/music',{signal:d.abort.signal}).then(publicCriteria),
   musicRequest('/api/reviews/music/'+encodeURIComponent(d.album.id),{token,signal:d.abort.signal}).catch(e=>{
    if(e.status!==401||!token)throw e;d.needLogin=true;
    return musicRequest('/api/reviews/music/'+encodeURIComponent(d.album.id),{signal:d.abort.signal});
   }).then(r=>publicReviews(r,d.album))];
 const [criteria,reports]=await Promise.allSettled(reads);
 if(dossier!==d||seq!==d.loading)return;
 d.criteria=criteria.status==='fulfilled'?criteria.value:null;d.criteriaError=criteria.status!=='fulfilled';
 d.reviews=reports.status==='fulfilled'?reports.value:null;d.reportsError=reports.status!=='fulfilled';
 paintReports(d);paintRating(d,focusForm);
}
reveal.addEventListener('close',()=>{if(dossier)get('music-rate').querySelector('.public-actions button')?.focus();});
function showResult(album,total,updated){
 get('reveal-title').textContent=updated?'Оценка обновлена':'Оценка опубликована';
 get('reveal-album').textContent=album.artist+' · '+album.title;
 const score=get('reveal-score');score.textContent=scoreText(total)+' / '+MAX_PUBLIC;score.classList.toggle('gold',total>100);
 reveal.showModal();
}
get('public-remove-yes').addEventListener('click',async()=>{
 const selection=publicRemoval;if(!selection||dossier!==selection.d)return;
 const {d,own}=selection,remove=get('public-remove-yes');if(remove.disabled)return;remove.disabled=true;
 try{
  const token=readToken();if(!token)throw requestError(401);
  await musicRequest('/api/reviews/'+own._id,{method:'DELETE',token,signal:d.abort.signal});
  if(dossier===d){if(deletePublic.open)deletePublic.close();d.draft=null;await loadDossier(d,{focusForm:true});toast('Публичная оценка удалена.')}
 }catch(e){if(dossier===d){if(deletePublic.open)deletePublic.close();toast('Не удалось удалить оценку.');if(e.status===401){d.needLogin=true;paintRating(d)}}}
 finally{remove.disabled=false;publicRemoval=null}
});
function mountDossier(x){
 if(dossier?.album===x)return;
 if(dossier)dossier.abort.abort();clearPreview();closeEdition();
 const d=dossier={album:x,abort:new AbortController(),reviews:null,criteria:null,draft:null,scoreMount:null,loading:0,needLogin:false};
 get('dossier-hero').replaceChildren(dossierMedia(d));get('dossier-code').textContent='ЭКСПОНАТ '+code(x);
 get('shelves').hidden=true;$('.hero').hidden=true;detail.hidden=false;
 window.scrollTo({top:0,behavior:'instant'});get('dossier-title').focus({preventScroll:true});void loadDossier(d);
}
function showDetail(x,opener=document.activeElement){
 if(!dossier){backFocus=opener;backScroll=window.scrollY}
 history.pushState({musicFromShelf:true},'', '#'+new URLSearchParams({album:x.id}));mountDossier(x);
}
function unmountDossier({restore=true}={}){
 if(!dossier)return;
 dossier.abort.abort();dossier=null;closeEdition();
 for(const dialog of [reveal,deletePublic,editor])if(dialog.open)dialog.close();
 publicRemoval=null;detail.hidden=true;get('dossier-hero').replaceChildren();get('music-rate').replaceChildren();get('music-reports').replaceChildren();
 get('shelves').hidden=false;$('.hero').hidden=false;
 if(restore){
  const opener=backFocus?.isConnected?backFocus:get('catalog-tab'),y=backScroll;
  // Fragment navigation restores focus after popstate. Restore the exhibit's trigger last.
  requestAnimationFrame(()=>{if(!dossier&&opener.isConnected){window.scrollTo({top:y,behavior:'instant'});opener.focus({preventScroll:true})}});
 }
 backFocus=null;backScroll=0;
}
function exitAlbum(){
 if(!dossier)return;
 if(history.state?.musicFromShelf)history.back();
 else{history.replaceState(null,'','#shelves');unmountDossier();get('shelves').scrollIntoView({behavior:'instant'})}
}
function routeAlbum(){
 const p=new URLSearchParams(location.hash.slice(1)),all=p.getAll('album');
 const album=all.length===1?byId(all[0]):null;
 if(album){mountDossier(album);return}
 unmountDossier();
}
get('album-back').addEventListener('click',exitAlbum);
window.addEventListener('popstate',routeAlbum);
window.addEventListener('hashchange',routeAlbum);
window.addEventListener('storage',e=>{if((e.key==='rated_token'||e.key===null)&&dossier){if(e.oldValue||e.key===null)dossier.draft=null;dossier.needLogin=false;dossier.reviews=null;void loadDossier(dossier)}});
function drawJournal(){
 get('export').hidden=!journalRows.length;list.replaceChildren();
 if(readFault||!journalRows.length){const d=node('div','empty');d.append(node('h3','',readFault?'Журнал недоступен':'На этой полке пока тихо.'),node('p','',readFault||'Запиши первое прослушивание из каталога или введи свой альбом.'));list.append(d);return}
 const a=[...journalRows].reverse().sort((x,y)=>y.date.localeCompare(x.date));
 for(const x of a){const e=node('article','entry'),date=node('time','',prettyDate(x.date));date.dateTime=x.date;const b=node('div','entry-body');b.append(node('h3','',x.title),node('p','',x.artist));
 if(x.score!==null)b.append(node('span','score-mark','МОЯ ОЦЕНКА: '+x.score+' / 100'));if(x.note)b.append(node('p','entry-note',x.note));const tools=node('div','entry-tools');tools.append(btn('Изменить',()=>openEditor(x)),btn('Удалить',()=>{removing=x.id;get('delete-name').textContent=x.artist+' · '+x.title+', '+prettyDate(x.date);ask.showModal()}));e.append(date,b,tools);list.append(e)}
}
function score(){const s=form.elements;return Math.round((Number(s.sound.value)*40+Number(s.craft.value)*35+Number(s.echo.value)*25)/10)}
function updateScore(){const rated=form.elements.rated.checked;$('.score-fields').hidden=!rated;for(const k of ['sound','craft','echo']){const el=form.elements[k];el.disabled=!rated;el.required=rated}const v=score();get('score').textContent=['sound','craft','echo'].every(k=>{const e=form.elements[k];return e.value!==''&&e.validity.valid})?v+' / 100':'—'}
function openEditor(row=null,album=null){
 if(editor.open)return;editing=row?{id:row.id,albumId:row.albumId||null}: {id:null,albumId:album?.id||null};const e=form.elements;form.reset();get('form-error').textContent='';get('edit-title').textContent=row?'Изменить прослушивание':'Новое прослушивание';
 e.artist.value=row?.artist||album?.artist||'';e.title.value=row?.title||album?.title||'';e.date.value=row?.date||today();e.note.value=row?.note||'';e.rated.checked=row?.score!=null;
 for(const k of ['sound','craft','echo'])e[k].value=row?.criteria?.[k]??8;updateScore();editor.showModal();editor.scrollTop=0;
}
form.addEventListener('submit',ev=>{ev.preventDefault();const e=form.elements;const artist=e.artist.value.trim(),title=e.title.value.trim();if(!artist||!title||!isDay(e.date.value)){get('form-error').textContent='Введи исполнителя, альбом и корректную дату.';return}
 const rated=e.rated.checked,criteria=rated?{sound:Number(e.sound.value),craft:Number(e.craft.value),echo:Number(e.echo.value)}:null;let albumId=editing.albumId;
 if(albumId){const a=byId(albumId);if(!a||fold(a.artist)!==fold(artist)||fold(a.title)!==fold(title))albumId=null}
 const id=editing.id||(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
 const entry={id,albumId,artist,title,date:e.date.value,note:e.note.value.trim(),score:rated?score():null,criteria};
 const ok=write(rows=>{if(editing.id){const i=rows.findIndex(x=>x.id===id);if(i<0)throw Error('Запись уже удалена в другой вкладке.');rows[i]=entry}else{rows.push(entry)}});
 if(ok){editor.close();if(dossier){history.replaceState(null,'','#shelves');unmountDossier({restore:false})}select('journal');get('journal-tab').focus();toast('Прослушивание сохранено в этом браузере.')}
});
get('remove-yes').addEventListener('click',()=>{const id=removing;ask.close();if(write(rows=>{const i=rows.findIndex(x=>x.id===id);if(i<0)throw Error('Запись уже удалена в другой вкладке.');rows.splice(i,1)})){get('new-entry').focus();toast('Запись удалена.')}});
get('export').addEventListener('click',()=>{try{const blob=new Blob([JSON.stringify(read(),null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='archive-music-'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}catch(e){toast(e.message)}});
// Restore is additive: never replace an existing listening entry or another type of archive.
const importFile=get('import-file');get('import').addEventListener('click',()=>importFile.click());
importFile.addEventListener('change',async()=>{
 const file=importFile.files[0];if(!file)return;
 try{if(file.size>5000000)throw Error('size');
  const incoming=checked(JSON.parse(await file.text())).entries.map(portable);let added=0;
  if(write(rows=>{const ids=new Set(rows.map(x=>x.id));for(const x of incoming)if(!ids.has(x.id)){rows.push(x);ids.add(x.id);added++}})){
   toast(added?'Добавлено записей: '+added+'. Существующие записи не изменены.':'Новых записей нет. Журнал не изменён.');
  }
 }catch(e){toast(e.message==='size'?'Выбери копию журнала размером до 5 МБ.':'Это не копия музыкального журнала. Записи остались без изменений.')}finally{importFile.value=''}
});
for(const g of [...new Set(data.map(x=>x.genre))].sort((a,b)=>a.localeCompare(b,'ru'))){const o=node('option','',g);o.value=g;genre.append(o)}
for(const [t,fn] of [[search,'input'],[genre,'change'],[order,'change']])t.addEventListener(fn,draw);
get('catalog-tab').onclick=()=>select('catalog');get('journal-tab').onclick=()=>select('journal');get('new-entry').onclick=()=>openEditor();get('custom-empty').onclick=()=>openEditor();get('clear').onclick=()=>{search.value='';genre.value='';order.value='shelf';draw();search.focus()};
for(const d of [editor,ask,reveal,deletePublic]){for(const b of d.querySelectorAll('.close,.close-action'))b.addEventListener('click',()=>d.close());d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})}
for(const name of ['rated','sound','craft','echo'])form.elements[name].addEventListener('input',updateScore);
// Programmes lead to the very same public dossiers as the numbered shelf.
const sessions=[
 {name:'Пульс',albums:[['kiasmos','Удержи ровный шаг — и услышь первый сдвиг.'],['donuts','Проследи за ударом на стыке двух фраз.'],['shadow-work','Отдели один инструмент от общего движения.']]},
 {name:'Воздух',albums:[['esja','Оставь время последней ноте затихнуть.'],['black-sands','Найди звук, который прячется за передним планом.'],['crush','Сравни, какой звук кажется близким, а какой — далёким.']]},
 {name:'Голос',albums:[['pastel-blues','Послушай паузу перед следующей фразой.'],['in-rainbows','Переведи внимание с голоса на бас и обратно.'],['every-day','Заметь, когда голос становится ещё одним инструментом.']]}
];
function renderProgram(i,announce=false){
 const ses=sessions[i],cards=ses.albums.map(([id,cue],n)=>{
  const x=byId(id),open=btn('',()=>showDetail(x,open),'session-card'),image=art(x,false);
  image.append(node('span','session-sigil',code(x)),node('span','session-side','SIDE '+['A','B','C'][n]));
  const label=node('span','session-label');label.append(node('small','',x.artist+'  /  '+x.year),node('strong','',x.title));
  const trace=node('span','session-trace');trace.append(node('b','','↗︎'),node('span','',cue));
  open.append(image,label,trace);open.setAttribute('aria-label',x.artist+' — '+x.title+'. '+cue+' Открыть досье');return open;
 });
 get('program-wall').replaceChildren(...cards);
 document.querySelectorAll('[data-program]').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
 if(announce)get('program-change').textContent='Сеанс «'+ses.name+'»: '+ses.albums.map(([id])=>byId(id).artist).join(', ')+'.';
}
document.querySelectorAll('[data-program]').forEach(b=>b.addEventListener('click',()=>renderProgram(Number(b.dataset.program),true)));
document.querySelectorAll('.stage-links a').forEach(a=>a.addEventListener('click',()=>select('catalog')));
get('open-first-disc').addEventListener('click',e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){e.preventDefault();showDetail(byId('pastel-blues'),e.currentTarget)}});
renderProgram(0);
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)refresh()});draw();refresh();routeAlbum();
})();
