'use strict';
(()=>{
const KEY='theArchive.collector.v1';
const KINDS={film:['Фильм','▦','Режиссёр','Носитель или издание'],game:['Игра','✛','Студия или автор','Платформа или издание'],music:['Музыка','◎','Исполнитель','Носитель или издание'],book:['Книга','▤','Автор','Издание или переплёт'],object:['Предмет','◇','От кого или откуда','Материал или формат'],letter:['Письмо','✉','Отправитель','Носитель или конверт'],quote:['Цитата','❞','Автор или собеседник','Книга, запись или событие']};
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),fresh=()=>({version:1,collections:[]});
const bounded=(s,n)=>typeof s==='string' && s.length<=n;
const named=s=>bounded(s,100)&&s.trim().length>0;
const idOK=s=>typeof s==='string' && /^[a-zA-Z0-9_-]{1,70}$/.test(s);
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=1e8;
const dateOK=s=>s==='' || (/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s);
const totals=s=>s.collections.reduce((sum,c)=>sum+c.items.length,0);
function validate(d){
 if(!d||d.version!==1||!Array.isArray(d.collections)||d.collections.length>100)throw Error('Неверный формат или больше 100 коллекций.');
 let n=0;const ids=new Set(),mark=id=>{if(!idOK(id)||ids.has(id))throw Error('В копии повреждены номера записей.');ids.add(id);};
 return {version:1,collections:d.collections.map(c=>{
  if(!c||!named(c.title)||!bounded(c.desc,600)||!positive(c.seq)||!Array.isArray(c.items)||(n+=c.items.length)>1500)throw Error('Проверь названия фондов и число экспонатов: предел для копии — 1500.');
  mark(c.id);
  return {id:c.id,seq:c.seq,title:c.title,desc:c.desc,items:c.items.map(i=>{
   if(!i||!named(i.title)||typeof i.type!=='string'||!has(KINDS,i.type)||!positive(i.seq)||!bounded(i.author,120)||!bounded(i.medium,120)||!bounded(i.note,1200)||!bounded(i.when,10)||!dateOK(i.when)||typeof i.star!=='boolean'||!bounded(i.created,35)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(i.created)||!Number.isFinite(Date.parse(i.created)))throw Error('Не удалось прочитать поля экспоната.');
   mark(i.id);return {id:i.id,seq:i.seq,title:i.title,type:i.type,author:i.author,when:i.when,medium:i.medium,note:i.note,created:i.created,star:i.star};
  })};
 })};
}
function rows(c,query,kind,sort){
 const q=query.toLocaleLowerCase('ru').trim();
 return c.items.filter(i=>(!kind||i.type===kind)&&(!q||[i.title,i.author,i.when,i.medium,i.note,KINDS[i.type][0]].some(v=>v.toLocaleLowerCase('ru').includes(q)))).slice().sort((a,b)=>{
 const newer=Date.parse(b.created)-Date.parse(a.created)||b.seq-a.seq;
 return sort==='old'?-newer:sort==='az'?a.title.localeCompare(b.title,'ru')||newer:sort==='star'?Number(b.star)-Number(a.star)||newer:newer;
 });
}
if(typeof module!=='undefined'&&module.exports)module.exports={KEY,validate,fresh,rows,totals,dateOK};
if(typeof document==='undefined')return;
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;},$=id=>document.getElementById(id);
const button=(txt,fn,cls='btn')=>{const b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b;}, option=(v,t)=>new Option(t,v);
const fmt=n=>String(n).padStart(3,'0'), seq=list=>1+list.reduce((v,r)=>Math.max(v,r.seq),0);
const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'cl_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12);
const drawer=$('drawer'),body=$('dialog-body'),notice=$('notice');
let db=fresh(),raw=null,active=null,broken=false,warning='',timer=null,dialogVersion=null,returnFocus=null;
function warn(msg){warning=msg;$('storage-warning').hidden=!msg;$('storage-warning').textContent=msg;}
function report(msg){if(drawer.open){let m=$('dialog-status');if(!m){m=el('p','warning');m.id='dialog-status';m.setAttribute('role','alert');body.append(m);}m.textContent=msg;}notice.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>{notice.textContent=''},4000);}
function read(){
 try{raw=localStorage.getItem(KEY);db=raw===null?fresh():validate(JSON.parse(raw));broken=false;warn('');}
 catch(e){db=fresh();broken=true;warn('Картотека недоступна или её данные повреждены. Старые записи не будут перезаписаны автоматически. Можно восстановить фонд из своей JSON-копии.');}
 if(!db.collections.some(c=>c.id===active))active=db.collections[0]?.id||null;
}
function save(change,{restore=false}={}){
 if(broken&&!restore){report('Сохранение недоступно. Проверь предупреждение в картотеке.');return false;}
 try{
 const saved=localStorage.getItem(KEY);
 if(saved!==raw||(drawer.open && dialogVersion!==raw)){read();close();render();report('Фонд изменился в другой вкладке. Проверь новую версию и повтори действие.');return false;}
 const next=validate(change(validate(db))),str=JSON.stringify(next);
 localStorage.setItem(KEY,str);db=next;raw=str;broken=false;warn('');return true;
 }catch(e){const msg=e.name==='QuotaExceededError'?'Нет места в браузере. Скачай копию; изменения не сохранены.':e.name==='SecurityError'?'Браузер заблокировал сохранение. Проверь разрешение на хранилище сайта.':e.message||'Не удалось сохранить изменение.';warn(msg);report(msg);return false;}
}
const selected=()=>db.collections.find(c=>c.id===active);
function close(){if(drawer.open)drawer.close();}
drawer.addEventListener('close',()=>{if(drawer.open)return;const t=returnFocus?.isConnected?returnFocus:($('fund-head').querySelector('button')||$('new-fund'));returnFocus=null;t?.focus({preventScroll:true});});
function openDialog(title){if(!drawer.open){dialogVersion=raw;returnFocus=document.activeElement;}body.replaceChildren();let h=el('h2','',title);h.id='dialog-title';h.tabIndex=-1;body.append(h);if(!drawer.open)drawer.showModal();drawer.scrollTop=0;h.focus({preventScroll:true});}
$('dismiss').onclick=close;drawer.addEventListener('click',e=>{if(e.target!==drawer)return;let r=drawer.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
function formField(text,field,value='',max){let l=el('label','field'),s=el('span','',text);field.value=value;if(max)field.maxLength=max;l.append(s,field);return {l,s,f:field};}
function textField(text,value,max,tag='input'){return formField(text,el(tag),value,max);}
function submitRow(form,label){const a=el('div','actions'),b=el('button','btn primary',label);b.type='submit';a.append(b,button('Отмена',close));form.append(a);}
function titleValue(f){if(f.value.trim()){f.setCustomValidity('');return f.value.trim();}f.setCustomValidity('Введи название, не только пробелы.');f.reportValidity();f.addEventListener('input',()=>f.setCustomValidity(''),{once:true});return null;}
// Display cases are illustrations of carriers, never purported photographs of private objects.
const studies=[
 {id:'disc',title:'Пластинка без конверта',type:'music',medium:'Винил, 33⅓ об/мин',note:'На выцветшем пятаке нет названия. Узнавали её по едва слышному щелчку перед первой песней.',code:'I'},
 {id:'mail',title:'Письмо из другого лета',type:'letter',medium:'Бумага и синие чернила',note:'В письме почти нет новостей: только дождь и выбеленная солнцем кухня. Спустя годы именно это и интересно перечитывать.',code:'II'},
 {id:'pass',title:'Обратный билет',type:'object',medium:'Бумажный билет',note:'Один край сложен пополам. Билет служил закладкой в книге, которую так и не дочитали в дороге.',code:'III'}
];
const plateShapes={
  music:'<g transform="rotate(-13 110 86)"><circle cx="110" cy="85" r="65" fill="#121314" stroke="#828582"/><circle cx="110" cy="85" r="58" fill="none" stroke="#414342" stroke-width="8" stroke-dasharray="75 21 9 23"/><circle cx="110" cy="85" r="51" fill="none" stroke="#656766" stroke-width=".75"/><circle cx="110" cy="85" r="48" fill="none" stroke="#494c4a"/><circle cx="110" cy="85" r="44" fill="none" stroke="#313432" stroke-width="4"/><circle cx="110" cy="85" r="37" fill="none" stroke="#4e504f"/><circle cx="110" cy="85" r="24" fill="#c6c2b5"/><path d="M92 80h36m-32 4h26m-19 10h13" stroke="#55554d"/><circle cx="110" cy="85" r="3.3" fill="#151514"/></g>',
  letter:'<g transform="rotate(-12 105 85)"><path d="M29 56h152v88H29z" fill="#101111" transform="translate(2 5)"/><path d="M27 53h152v88H27z" fill="#aca99e" stroke="#d3d0c4"/><path d="m27 54 74 53 78-53M27 141l54-53m98 53-54-54" fill="none" stroke="#75736d"/><path d="M74 98h61" stroke="#cec9bd" stroke-width="1"/><circle cx="146" cy="72" r="12" fill="none" stroke="#5d5c56" stroke-width="1.5"/><path d="M138 70h38m-38 4h38m-37 4h22" stroke="#65655e"/><path d="M35 116h32m-32 4h23" stroke="#77766e"/></g>',
  object:'<g stroke-linejoin="round"><path d="m56 62 57-23 51 24-57 26z" fill="#9b9b93" stroke="#c5c6b9"/><path d="M56 62v56l51 24V89z" fill="#6e7068" stroke="#b0b1a6"/><path d="m107 89 57-26v56l-57 23z" fill="#454741" stroke="#95978b"/><path d="m66 74 28 13m-28-7 17 8" stroke="#a3a59b"/></g>',
  ticket:'<g transform="rotate(-13 105 85)"><path d="M25 36h163v86h-6a6 6 0 0 0 0 12h6v4H25v-6a6 6 0 0 0 0-12z" fill="#a8a397" stroke="#e2ded1"/><path d="M141 37v100" stroke="#625f59" stroke-dasharray="2 3"/><g stroke="#534f47" fill="none"><path d="M35 53h91m-91 46h90m-91 5h61m-61 16h52"/><path stroke-width="3" d="M152 50v61m6-61v61m8-61v61m5-61v61"/></g><text x="35" y="82" font-family="monospace" font-size="16" fill="#413f3a" letter-spacing="2">RETURN</text></g>',
  book:'<g transform="rotate(-12 109 88)"><path d="M56 28h102v122H56z" fill="#888981" stroke="#c1c2b9"/><path d="M62 36h94v110H62z" fill="#aaa99e"/><path d="M51 24h100v117H51z" fill="#454742" stroke="#9c9e96"/><path d="M61 25v114m12-86h58m-58 5h35" stroke="#c3c4b8"/></g>',
  game:'<g transform="rotate(-9 110 86)"><path d="M40 43h137v95H40z" fill="#3b3e3a" stroke="#b2b4a9"/><path d="M51 50h99v53H51z" fill="#a8a99d"/><path d="M64 63h54m-54 8h32m-32 23h72M161 57v49" stroke="#65665c"/><path d="M57 124h92" stroke="#9a998d" stroke-width="5"/></g>',
  film:'<g transform="rotate(-9 107 84)"><rect x="28" y="42" width="157" height="99" rx="4" fill="#363831" stroke="#a8aaa0"/><rect x="38" y="53" width="138" height="54" fill="#92948a"/><g fill="#282b28" stroke="#b2b2a8" stroke-width="2"><circle cx="63" cy="80" r="16"/><circle cx="148" cy="80" r="16"/></g><path d="M87 73h36v14H87zm-37 48h113" stroke="#aaa99e" fill="#3c3e3a"/></g>',
  quote:'<g transform="rotate(-8 106 88)"><path d="M41 38h136v101H41z" fill="#b9b8ad" stroke="#d3d3ca"/><path d="M53 56h110m-110 8h83m-83 30h80m-80 8h100m-100 8h55" stroke="#75766e"/><text x="50" y="88" fill="#525349" font-size="25" font-family="serif">“</text></g>'
};
function objectPlate(kind,large=false){
 const wrap=el('span',large?'cab-art cab-art-large':'cab-art');
 wrap.setAttribute('aria-hidden','true');
 wrap.innerHTML='<svg focusable="false" viewBox="0 0 215 174" preserveAspectRatio="xMidYMid meet"><path d="M9 21V10h12m173 0h12v11M9 152v11h12m173 0h12v-11" fill="none" stroke="#535451" stroke-width=".7"/>'+plateShapes[kind]+'</svg>';
 return wrap;
}
let gallerySource='samples';
function renderGallery(){
 const host=$('showcase');host.replaceChildren();
 $('show-studies').setAttribute('aria-pressed',String(gallerySource==='samples'));
 $('show-favourites').setAttribute('aria-pressed',String(gallerySource==='private'));
 if(gallerySource==='private'&&broken){$('gallery-context').textContent='Личное хранилище недоступно.';const empty=el('div','cab-empty');empty.append(el('h3','','Избранное не удалось прочитать'),el('p','','Мы не меняли твои записи. В картотеке можно проверить состояние хранения или восстановить свою копию.'));const link=el('a','btn','К картотеке ↓');link.href='#studio';empty.append(link);host.append(empty);return;}
 const items=gallerySource==='samples'?studies.map((i)=>({i,sample:true})):db.collections.flatMap(c=>c.items.filter(i=>i.star).map(i=>({i,c})));
 $('gallery-context').textContent=gallerySource==='samples'?'Образцы оформления. Не входят в личные фонды.':('Избранное из твоих фондов на этом устройстве · '+items.length);
 if(!items.length){const empty=el('div','cab-empty');empty.append(el('h3','','Для вещей, к которым возвращаешься'),el('p','','В картотеке открой свой экспонат и нажми «В избранное». Здесь появится его карточка.'));const link=el('a','btn','В мою картотеку ↓');link.href='#studio';empty.append(link);host.append(empty);return;}
 for(const {i,c,sample} of items){
   const b=button('',()=>{if(!sample){itemDetail(c,i);return;}openDialog(i.title);body.append(el('p','meta','ОБРАЗЕЦ / '+i.code+' · НЕ ИЗ ЛИЧНОЙ КОЛЛЕКЦИИ'),objectPlate(i.type==='object'?'ticket':i.type,true),listing([['Тип',KINDS[i.type][0]],['Носитель',i.medium]]),el('p','detail',i.note));},'cab-case');
   b.append(el('span','cab-top',sample?'ОБРАЗЕЦ / '+i.code:'ФОНД / '+fmt(c.seq)+' · '+fmt(i.seq)),objectPlate(sample&&i.type==='object'?'ticket':i.type),el('span','cab-kind',KINDS[i.type][0]),el('strong','cab-title',i.title),el('span','cab-enter','Читать этикетку ↗'));host.append(b);
 }
}
$('show-studies').onclick=()=>{gallerySource='samples';renderGallery();};$('show-favourites').onclick=()=>{gallerySource='private';renderGallery();};

function render(){
 renderGallery();
 const c=selected(),fl=$('fund-list'),fh=$('fund-head');fl.replaceChildren();fh.replaceChildren();$('counts').textContent='Фонды: '+fmt(db.collections.length)+'   /   Экспонаты: '+fmt(totals(db));
 if(!db.collections.length)fl.append(el('p','quiet','Пока нет фондов.'));
 for(const f of db.collections){
 const b=button('',()=>{active=f.id;resetFilters();render();},'fund-btn');b.setAttribute('aria-current',String(f.id===active));b.append(el('span','fund-num',fmt(f.seq)),el('span','',f.title));fl.append(b);
 }
 $('filterbar').hidden=!c||!c.items.length;
 if(c){const copy=el('div'),tools=el('div','tools');copy.append(el('span','meta accent','Фонд / '+fmt(c.seq)),el('h3','',c.title));if(c.desc)copy.append(el('p','fund-note',c.desc));tools.append(button('Добавить экспонат',()=>itemForm(c), 'btn primary'),button('О фонде',()=>fundInfo(c)));fh.append(copy,tools);}
 showRows();
}
function resetFilters(){$('find-item').value='';$('kind-filter').value='';$('sort').value='recent';}
function placeholder(code,h,txt,btn,fn){const box=el('div','placeholder');box.append(el('p','meta accent',code),el('h3','',h),el('p','',txt));if(btn)box.append(button(btn,fn));return box;}
function showRows(){
 const s=$('shelf'),c=selected();s.replaceChildren();
 if(!c){s.append(placeholder('ОПИСЬ / 000','У каждой коллекции есть начало','Дай фонду имя. Это может быть полка винила, семейные письма или вещи из одного путешествия.','Создать первый фонд',()=>fundForm()));return;}
 if(!c.items.length){s.append(placeholder('ОПИСЬ / 000','Здесь будет первый экспонат','Добавь его название, происхождение и главное: какую историю он хранит.'));return;}
 const result=rows(c,$('find-item').value,$('kind-filter').value,$('sort').value);
 if(!result.length){s.append(placeholder('ПОИСК / 000','Ничего не найдено','Попробуй другое слово или сними фильтр.','Сбросить фильтры',()=>{resetFilters();showRows();}));return;}
 for(const i of result){
 const b=button('',()=>itemDetail(c,i),'object-row'),copy=el('span','row-text');
 const meta=el('span','row-meta'),serial=el('span','row-code','A–'+fmt(i.seq)),kind=el('span','row-kind','// '+KINDS[i.type][0]);
 const open=el('span','row-open','↗');open.setAttribute('aria-hidden','true');
 meta.append(serial,kind);if(i.star)meta.append(el('span','row-star','Избранное'));
 copy.append(el('strong','',i.title));
 const fields=[i.author,i.when].filter(Boolean).join(' · ');if(fields)copy.append(el('small','',fields));
 b.append(meta,objectPlate(i.type),copy,open);s.append(b);
 }
}
for(const [k,v] of Object.entries(KINDS))$('kind-filter').append(option(k,v[0]));
$('find-item').oninput=showRows;$('kind-filter').onchange=showRows;$('sort').onchange=showRows;
function fundForm(c){
 openDialog(c?'Исправить фонд':'Новая коллекция');const form=el('form'),t=textField('Название фонда *',c?.title||'',100),d=textField('Что связывает эти экспонаты?',c?.desc||'',600,'textarea');t.f.required=true;t.f.name='title';t.f.placeholder='Например, «Билеты из поездок»';form.append(t.l,d.l);submitRow(form,c?'Сохранить изменения':'Создать фонд');body.append(form);
 form.onsubmit=e=>{e.preventDefault();const title=titleValue(t.f);if(!title)return;const id=c?.id||uid();if(!save(s=>{if(c){const f=s.collections.find(v=>v.id===id);f.title=title;f.desc=d.f.value.trim();}else{s.collections.push({id,seq:seq(s.collections),title,desc:d.f.value.trim(),items:[]});}return s;}))return;active=id;resetFilters();close();render();report(c?'Фонд обновлён.':'Фонд создан.');};
}
function listing(entries){let list=el('dl','data-list');for(const [label,val] of entries.filter(v=>v[1])){const r=el('div');r.append(el('dt','',label),el('dd','',val));list.append(r);}return list;}
function confirmAction(title,text,label,fn,back){openDialog(title);body.append(el('p','detail',text));const a=el('div','actions');a.append(button('Отмена',back||close),button(label,fn,'btn danger'));body.append(a);}
function fundInfo(c){
 openDialog(c.title);body.append(el('p','meta accent','Фонд '+fmt(c.seq)),el('p','detail',c.desc||'Описание не добавлено.'),listing([['Экспонатов',String(c.items.length)]]));
 const a=el('div','actions');a.append(button('Редактировать',()=>fundForm(c),'btn primary'),button('Удалить фонд',()=>confirmAction('Удалить фонд?', '«'+c.title+'» и все экспонаты внутри ('+c.items.length+') будут удалены из этой картотеки.','Удалить фонд',()=>{if(!save(s=>{s.collections=s.collections.filter(f=>f.id!==c.id);return s;}))return;active=db.collections[0]?.id||null;resetFilters();close();render();report('Фонд удалён.');},()=>fundInfo(c)),'btn danger'));body.append(a);
}
function itemForm(c,i){
 openDialog(i?'Редактировать экспонат':'Новый экспонат');const form=el('form');
 const type=formField('Тип экспоната',el('select')),target=formField('Коллекция',el('select'));
 for(const [k,v] of Object.entries(KINDS))type.f.append(option(k,v[0]));type.f.value=i?.type||'object';
 for(const f of db.collections)target.f.append(option(f.id,f.title));target.f.value=c.id;
 const t=textField('Название *',i?.title||'',100),who=textField('',i?.author||'',120),medium=textField('',i?.medium||'',120),when=textField('Дата в личной истории',i?.when||'',10),note=textField('Почему это в твоём музее?',i?.note||'',1200,'textarea');t.f.name='title';t.f.required=true;when.f.type='date';when.f.min='0001-01-01';when.f.max='9999-12-31';note.f.placeholder='Что хочется помнить об этом экспонате?';
 function labels(){who.s.textContent=KINDS[type.f.value][2];medium.s.textContent=KINDS[type.f.value][3];}labels();type.f.onchange=labels;
 const p=el('div','field-pair'),p2=el('div','field-pair');p.append(type.l,target.l);p2.append(who.l,medium.l);form.append(p,t.l,p2,when.l,note.l);submitRow(form,'Сохранить экспонат');body.append(form);
 form.onsubmit=e=>{e.preventDefault();const title=titleValue(t.f);if(!title)return;const dest=target.f.value;
 if(!save(s=>{let src=s.collections.find(f=>f.id===c.id),dst=s.collections.find(f=>f.id===dest);
 const data={id:i?.id||uid(),seq:i&&dest===c.id?i.seq:seq(dst.items),title,type:type.f.value,author:who.f.value.trim(),when:when.f.value,medium:medium.f.value.trim(),note:note.f.value.trim(),created:i?.created||new Date().toISOString(),star:i?.star||false};
 if(i)src.items=src.items.filter(x=>x.id!==i.id);dst.items.push(data);return s;}))return;active=dest;resetFilters();close();render();report('Экспонат сохранён.');};
}
function itemDetail(c,i){openDialog(i.title);const k=KINDS[i.type];body.append(objectPlate(i.type,true),el('p','meta accent','Фонд '+fmt(c.seq)+' / Экспонат '+fmt(i.seq)),listing([['Коллекция',c.title],['Тип',k[0]],[k[2],i.author],[k[3],i.medium],['Дата',i.when]]));
 if(i.note)body.append(el('p','detail',i.note));
 const a=el('div','actions');a.append(button('Редактировать',()=>itemForm(c,i),'btn primary'),button(i.star?'Убрать из избранного':'В избранное',()=>{if(!save(s=>{s.collections.find(f=>f.id===c.id).items.find(x=>x.id===i.id).star=!i.star;return s;}))return;close();render();report(i.star?'Убрано из избранного.':'Добавлено в избранное.');}),button('Удалить',()=>confirmAction('Удалить экспонат?','Из фонда «'+c.title+'» будет удалена запись «'+i.title+'».','Удалить экспонат',()=>{if(!save(s=>{const f=s.collections.find(z=>z.id===c.id);f.items=f.items.filter(x=>x.id!==i.id);return s;}))return;close();render();report('Экспонат удалён.');},()=>itemDetail(c,i)),'btn danger'));body.append(a);
}
// Only the public sample is interactive. The selector never reads, scores or saves a private exhibit.
const sampleSides = $('tape-sides');
if (sampleSides) {
 const label = $('tape-transcript'), marks = [...sampleSides.querySelectorAll('button[data-side]')];
 const script = { A:'Метки песен и пустые строки для записи.', B:'За последней песней остался звук кухни: щёлкнул чайник.' };
 function selectSide(side) {
  if (!has(script,side)) return;
  sampleSides.closest('figure').dataset.tapeSide=side;
  $('tape-side-mark').textContent=side;
  marks.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.side===side)));
  label.textContent=script[side];
 }
 marks.forEach(b=>b.addEventListener('click',()=>selectSide(b.dataset.side)));
 selectSide('A');sampleSides.hidden=false;label.hidden=false;
}
$('new-fund').onclick=()=>fundForm();
$('sample-open').onclick=()=>{openDialog('Кассета с вечерним эфиром');body.append(el('p','meta accent','Образец оформления / не в личной коллекции'),listing([['Тип','Музыка'],['Носитель','Магнитная кассета, 60 минут'],['Откуда','Семейная полка с записями']]),el('p','detail','На стороне Б после последней песни осталось несколько секунд кухни: щёлкнул чайник, кто-то позвал из коридора. Ради этого и сохранили плёнку.'),button('К картотеке',()=>{close();$('studio').scrollIntoView();}));};
$('export').onclick=()=>{if(broken){report('Не удалось прочитать данные: пустая копия не создана.');return;}
 const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='the-archive-collections-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);report('Копия подготовлена к скачиванию.');};
$('import').onclick=()=>$('import-file').click();
$('import-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>5*1024*1024)throw Error('Файл больше 5 МБ.');const incoming=validate(JSON.parse(await file.text()));
 confirmAction('Восстановить из копии?','В файле: фондов '+incoming.collections.length+', экспонатов '+totals(incoming)+'. Текущая картотека в этом браузере будет полностью заменена. Чтобы оставить старую версию, нажми «Отмена» и сначала скачай её.','Заменить картотеку',()=>{if(!save(()=>incoming,{restore:true}))return;active=db.collections[0]?.id||null;resetFilters();close();render();report('Картотека восстановлена.');});
 }catch(err){openDialog('Копия не открыта');body.append(el('p','detail',err instanceof SyntaxError?'В файле не удалось прочитать JSON. Текущие фонды сохранены.':err.message),button('Понятно',close));}};
window.addEventListener('storage',e=>{if(e.key!==KEY&&e.key!==null)return;const had=drawer.open;if(had)close();read();render();if(had)report('Данные изменились в другой вкладке. Открой запись заново.');});
read();render();
})();
