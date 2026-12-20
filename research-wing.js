/* THE ARCHIVE / Research Wing. No account data, uploads, remote calls or HTML sourced from the notebook. */
(() => {
  'use strict';
  const KEY = 'ta.research.v1', MAX = 500, FILE_LIMIT = 4 * 1024 * 1024;
  const TOPICS = Object.freeze({other:'Другое',culture:'Культура и вкус',objects:'Вещи и связи',memory:'Память и места'});
  const LIMITS = Object.freeze({question:180,observation:2400,evidence:1200,reflection:2400});
  const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
  function isDate(s) {
    if(typeof s!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s.startsWith('0000-')) return false;
    const d = new Date(s+'T12:00:00Z'); return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === s;
  }
  function clean(input) {
    if (!plain(input) || typeof input.id !== 'string' || !/^r-[a-zA-Z0-9-]{8,70}$/.test(input.id) || !isDate(input.date)) throw Error('Некорректный номер листа или дата.');
    if (!Object.hasOwn(TOPICS,input.topic) || !['open','closed'].includes(input.status)) throw Error('Неизвестная тема или состояние.');
    const result = {id:input.id,date:input.date,topic:input.topic,status:input.status};
    for(const [k,max] of Object.entries(LIMITS)) {
      if(typeof input[k] !== 'string' || input[k].length>max) throw Error('Одно из текстовых полей повреждено или слишком длинное.');
      result[k]=input[k].trim();
    }
    if(!result.question) throw Error('Напиши, какой вопрос ты хочешь исследовать.');
    if(typeof input.updatedAt!=='string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.updatedAt) || !Number.isFinite(Date.parse(input.updatedAt))) throw Error('Некорректная дата изменения.');
    result.updatedAt=input.updatedAt; return result;
  }
  function decode(raw) {
    const data=JSON.parse(raw);
    if(!plain(data)||data.version!==1||!Array.isArray(data.entries)||data.entries.length>MAX) throw Error('Это не копия Research Wing версии 1 или в ней больше 500 листов.');
    const out=data.entries.map(clean); if(new Set(out.map(e=>e.id)).size!==out.length) throw Error('В копии повторяются номера листов.'); return out;
  }
  function find(entries,query,status){const q=query.trim().toLocaleLowerCase('ru'); return entries.filter(e=>(status==='all'||e.status===status)&&(!q||[e.question,e.observation,e.evidence,e.reflection,TOPICS[e.topic],e.date].join(' ').toLocaleLowerCase('ru').includes(q))).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));}
  function merge(old,added){const ids=new Set(old.map(e=>e.id));const fresh=added.filter(e=>!ids.has(e.id));if(old.length+fresh.length>MAX)throw Error('После объединения будет больше 500 листов. Ничего не изменено.');return [...old,...fresh];}
  if(typeof module==='object' && module.exports && typeof document==='undefined'){module.exports={clean,isDate,decode,find,merge};return;}
  const $=s=>document.querySelector(s), form=$('#inquiry-form'), section=$('#new-leaf');
  let entries=[], blocked=false, editing=null, originalTime=null, dirty=false;
  const notify=s=>{$('#announce').textContent=s;};
  const formError=s=>{const e=$('#form-error');e.textContent=s;e.hidden=!s;};
  const warning=s=>{const e=$('#storage-warning');e.textContent=s;e.hidden=!s;};
  const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
  const button=(label,fn)=>{const b=make('button','',label);b.type='button';b.addEventListener('click',fn);return b;};
  function read(){const raw=localStorage.getItem(KEY);return raw===null?[]:decode(raw);}
  function sync(){
    try{entries=read();blocked=false;warning('');}
    catch(_){blocked=true;warning('Журнал не удалось прочитать. Проверь доступ к хранилищу браузера. Мы не будем перезаписывать его содержимое.');}
    $('#hero-new').hidden=blocked; $('#open-new').hidden=blocked; $('#import').hidden=blocked;
    return !blocked;
  }
  function save(changes){
    let current;try{current=read();}catch(_){throw Error('Не удалось прочитать журнал. Данные не перезаписаны.');}
    const next=changes(current);if(next.length>MAX)throw Error('В журнале уже 500 листов. Скачай копию перед удалением ненужных листов.');
    try{localStorage.setItem(KEY,JSON.stringify({version:1,entries:next}));}catch(_){throw Error('Не удалось сохранить: хранилище браузера недоступно или заполнено. Текст в форме оставлен.');}
    entries=next;
  }
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const identifier=()=> 'r-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12));
  function tag(e){return (e.status==='closed'?'Завершено':'В работе')+' · '+TOPICS[e.topic];}
  function datestr(e){return e.date.split('-').reverse().join('.');}
  function showLedger(){const t=$('#ledger-title');t.focus({preventScroll:true});$('#ledger').scrollIntoView();}
  function resetEditor(){dirty=false;editing=null;originalTime=null;section.hidden=true;form.reset();formError('');}
  function showEditor(entry){
    if(blocked){warning('Журнал сейчас недоступен. Проверь настройки хранилища браузера.');showLedger();return;}
    if(dirty && !window.confirm('Оставить несохранённый лист и открыть другой?')){form.elements.question.focus();return;}
    resetEditor(); $('#form-title').textContent=entry?'REVIEW SHEET':'NEW INQUIRY';
    $('#form-intro').textContent=entry?'Перечитай прежние наблюдения. При сохранении будет обновлён этот же лист.':'Достаточно одного вопроса. Остальное можно заполнить позже.';
    editing=entry?.id||null;originalTime=entry?.updatedAt||null;
    const fields=entry||{question:'',observation:'',evidence:'',reflection:'',topic:'other',status:'open',date:today()};
    for(const field of Object.keys(fields)) if(form.elements.namedItem(field))form.elements.namedItem(field).value=fields[field];
    section.hidden=false;section.querySelector('details').open=false;
    section.scrollIntoView();form.elements.question.focus({preventScroll:true});
  }
  function setHash(id){try{history.replaceState(null,'','#'+id);}catch(_){}}
  function openLeaf(id,focus=true){
    const row=document.getElementById(id);if(!row)return false;
    row.open=true;if(focus){setHash(id);row.querySelector('summary').focus({preventScroll:true});row.scrollIntoView();}return true;
  }
  // The study table never writes a sample into the private journal.
  const examples={
    route:{question:'Почему обратный путь кажется короче?',observation:'От станции до дома я словно дохожу быстрее, чем от дома до станции.',evidence:'В понедельник записал время: туда 18 минут, обратно 19. Разница в ощущении, а не в темпе.',reflection:'Возможно, дело в ожидании поезда. В следующий раз проверю на том же маршруте без расписания.'},
    sound:{question:'Почему на одной записи голос звучит ближе?',observation:'На кухонной записи мне слышен не только голос, но и сам момент разговора.',evidence:'В паузе под словами остался стук ложки. В студийной версии той же фразы слышно только дыхание.',reflection:'Может быть, близость создаёт не громкость, а знакомый фон. Послушаю ещё раз с одинаковой громкостью.'}
  };
  let benchEntries=null,benchBlocked=null;
  function renderBench(){
    if(benchEntries===entries&&benchBlocked===blocked){readBench();return;}
    benchEntries=entries;benchBlocked=blocked;
    const select=$('#bench-source'),v=select.value||'route';
    const old=select.querySelector('optgroup');if(old)old.remove();
    if(!blocked&&entries.length){const group=make('optgroup');group.label='Мои листы на этом устройстве';for(const e of [...entries].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))){group.append(new Option(e.question,e.id));}select.append(group);}
    if([...select.options].some(o=>o.value===v))select.value=v;else select.value='route';
    readBench();
  }
  function readBench(){
    const v=$('#bench-source').value;
    const my=entries.find(e=>e.id===v);const e=my||examples[v]||examples.route;
    $('#case-open').hidden=!my;$('#case-source').textContent=my?'ЛИЧНЫЙ ЛИСТ · '+datestr(my):'ОБРАЗЕЦ МЕТОДА · НЕ ИЗ ЛИЧНОГО ЖУРНАЛА';
    for(const k of ['question','observation','evidence','reflection'])$('#case-'+k).textContent=e[k]||'Пока не записано.';
  }
  $('#bench-source').addEventListener('change',readBench);
  $('#case-open').addEventListener('click',()=>{const id=$('#bench-source').value;if(!entries.some(e=>e.id===id))return;$('#look-for').value='';$('#choose-status').value='all';render();openLeaf(id);});

  function render(){
    renderBench();
    const host=$('#leaves'), priorOpen=new Set([...host.querySelectorAll('details[open]')].map(n=>n.id));host.replaceChildren();
    const arr=find(entries,$('#look-for').value,$('#choose-status').value);$('#tools').hidden=!entries.length;
    $('#export').hidden=!entries.length;$('#count').textContent=blocked?'':('Листы: '+arr.length+' / '+entries.length);
    if(!arr.length){
      if(blocked)return;
      const n=make('div','empty-register');n.append(make('strong','',entries.length?'Совпадений нет.':'Первый лист ещё не заполнен.'),make('p','',entries.length?'Попробуй другое слово или состояние.':'Не нужен готовый вывод. Начни с одного вопроса, к которому хочется вернуться.'));
      if(entries.length){const b=button('Сбросить фильтры',()=>{$('#look-for').value='';$('#choose-status').value='all';render();$('#look-for').focus();});b.className='quiet-link';n.append(b);}
      host.append(n);return;
    }
    for(const e of arr){
      const row=make('details','leaf');row.id=e.id;row.open=priorOpen.has(e.id);const heading=make('summary');heading.append(make('span','leaf-meta',datestr(e)),make('h3','',e.question));row.append(heading);
      const body=make('div','leaf-body');body.append(make('p','leaf-meta',tag(e)));
      const dl=make('dl');
      for(const [key,label] of [['observation','Наблюдение'],['evidence','Свидетельство или источник'],['reflection','Предположение и пересмотр']]) if(e[key])dl.append(make('dt','',label),make('dd','',e[key]));
      if(!dl.children.length){body.append(make('p','', 'Пока записан только вопрос. Наблюдение можно добавить позже.'));}else body.append(dl);
      const controls=make('div','leaf-actions');const edit=button('Редактировать',()=>showEditor(e));const remove=button('Удалить',()=>{
        if(body.querySelector('.delete-check'))return;
        const box=make('div','delete-check');box.setAttribute('role','group');box.setAttribute('aria-label','Подтверждение удаления');box.append(make('p','','Удалить этот лист с устройства? Отменить удаление можно только восстановлением из копии.'));
        const bar=make('div','leaf-actions');const back=button('Оставить лист',()=>{box.remove();remove.focus();});bar.append(back,button('Удалить лист',()=>{
          try{save(all=>{const current=all.find(x=>x.id===e.id);if(!current || current.updatedAt!==e.updatedAt)throw Error('Лист уже изменился в другой вкладке. Обнови страницу перед удалением.');return all.filter(x=>x.id!==e.id);});if(editing===e.id)resetEditor();setHash('ledger');notify('Лист удалён с этого устройства.');render();showLedger();}
          catch(err){notify(err.message);box.remove();remove.focus();}
        }));box.append(bar);body.append(box);back.focus();
      });controls.append(edit,remove);body.append(controls);row.append(body);host.append(row);
    }
  }
  form.addEventListener('input',()=>{dirty=true;formError('');});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try{
      const payload={};for(const k of ['question','date','topic','status','observation','evidence','reflection'])payload[k]=form.elements.namedItem(k).value;
      const e=clean({...payload,id:editing||identifier(),updatedAt:new Date().toISOString()});
      save(all=>{if(editing){const prev=all.find(x=>x.id===editing);if(!prev || prev.updatedAt!==originalTime)throw Error('Этот лист уже изменился в другой вкладке. Скопируй текст и открой актуальную версию.');return all.map(x=>x.id===editing?e:x);}if(all.some(x=>x.id===e.id))throw Error('Не удалось присвоить номер листу. Попробуй ещё раз.');return [...all,e];});
      resetEditor();$('#look-for').value='';$('#choose-status').value='all';render();openLeaf(e.id);notify('Лист сохранён в этом браузере.');
    }catch(err){formError(err.message);}
  });
  $('#hero-new').addEventListener('click',e=>{e.preventDefault();showEditor(null);});
  $('#open-new').addEventListener('click',()=>showEditor(null));
  $('#cancel-edit').addEventListener('click',()=>{if(dirty&&!window.confirm('Закрыть лист без сохранения?'))return;resetEditor();setHash('ledger');showLedger();});
  for(const p of $('#prompts').querySelectorAll('button'))p.addEventListener('click',()=>{if(form.elements.question.value.trim()&&!window.confirm('Заменить вопрос выбранным примером?'))return;form.elements.question.value=p.textContent;form.elements.topic.value=p.value;dirty=true;form.elements.question.focus();});
  $('#look-for').addEventListener('input',render);$('#choose-status').addEventListener('change',render);
  $('#export').addEventListener('click',()=>{
    try{const latest=read();const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,entries:latest},null,2)],{type:'application/json'}));const a=make('a');a.href=url;a.download='THE-ARCHIVE_Research_'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);notify('Копия подготовлена к скачиванию. В ней есть тексты твоих листов.');}
    catch(_){notify('Не удалось подготовить копию. Журнал на устройстве не изменён.');}
  });
  $('#import').addEventListener('click',()=>$('#import-file').click());
  $('#import-file').addEventListener('change',async ev=>{
    const f=ev.target.files[0];ev.target.value='';if(!f)return;
    try{if(f.size>FILE_LIMIT)throw Error('Файл больше 4 МБ. Журнал не изменён.');const imported=decode(await f.text());
      let added=0;save(all=>{const out=merge(all,imported);added=out.length-all.length;return out;});render();notify('Добавлено листов: '+added+'. Существующие листы не изменены.');}
    catch(err){notify(err instanceof SyntaxError?'В файле нет корректного JSON. Журнал не изменён.':err.message);}
  });
  function followHash(){
    const id=location.hash.slice(1);if(id==='new-leaf' && section.hidden){showEditor(null);return;}
    if(!/^r-[a-zA-Z0-9-]{8,70}$/.test(id))return;
    if(!entries.some(e=>e.id===id)){notify('Лист не найден в этом браузере или был удалён.');showLedger();return;}
    $('#look-for').value='';$('#choose-status').value='all';render();openLeaf(id);
  }
  window.addEventListener('hashchange',followHash);
  window.addEventListener('storage',e=>{if(e.key===KEY || e.key===null){sync();render();notify('Картотека обновлена из другой вкладки.');}});
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  // The field diagram is an example of a method, never a classification of journal content.
  const dials = $('#protocol-dials'), readout = $('#protocol-readout');
  if (dials && readout) {
    const buttons = [...dials.querySelectorAll('button[data-field]')];
    const fields = [...dials.closest('figure').querySelectorAll('[data-protocol-field]')];
    const descriptions = ['Вопрос: что ты хочешь понять?', 'Свидетельство: что ты заметил?', 'Пересмотр: что могло бы изменить вывод?'];
    function illuminate(n) {
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.field===n)));
      fields.forEach(el=>el.toggleAttribute('data-active',el.dataset.protocolField===n));
      readout.textContent=descriptions[Number(n)-1];
    }
    buttons.forEach(b=>b.addEventListener('click',()=>illuminate(b.dataset.field)));
    illuminate('1');dials.hidden=false;readout.hidden=false;
  }
  sync();render();followHash();
})();
