(() => {
 'use strict';
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 async function api(route,body,signal){
   const response=await fetch('/api/book-editions/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal,referrerPolicy:'no-referrer'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Каталог временно недоступен.');
   return data;
 }
 function mount(host,{initial='',onChoose,onClear,canSave=()=>true}={}){
   host.replaceChildren();
   const form=el('form','edition-query'),label=el('label','edition-query-label','Название, автор или ISBN');
   const input=el('input');input.type='search';input.maxLength=180;input.autocomplete='off';input.value=initial;input.placeholder='Например, The Great Gatsby или ISBN';label.append(input);
   const button=el('button','cinema-btn','Найти');button.type='submit';form.append(label,button);
   const note=el('p','edition-search-note','Запрос отправляется в Open Library или резервный каталог Internet Archive только по кнопке. Заметки и полка не передаются.');
   const status=el('p','edition-search-note');status.setAttribute('role','status');
   const result=el('div','edition-results');host.append(form,note,status,result);
   let controller=null,run=0;
   const active=r=>host.contains(form)&&form.isConnected&&r===run;
   const begin=()=>{controller?.abort();controller=new AbortController();return ++run};
   const describe=e=>[e.publisher,e.year,e.language?'Язык '+e.language:'',e.isbn?'ISBN '+e.isbn:'',e.pageCount?e.pageCount+' стр.':'',e.dimensionsText?'Размеры: '+e.dimensionsText:''].filter(Boolean).join(' · ');
   function chooseView(data,back,r){
     const e=data.edition;
     if(!e||!data.proof)throw Error('Не удалось подтвердить издание.');
     result.replaceChildren();
     const card=el('article','edition-choice');card.append(el('strong','edition-choice-title',e.title),el('p','edition-search-note',e.author||'Автор не указан'),el('p','edition-search-note',describe(e)));
     const link=el('a','edition-source','Запись в '+(e.provider==='internetarchive'?'Internet Archive':'Open Library')+' ↗');link.href=e.source;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
     const preview=el('div','edition-choice-preview');
     const opt=el('input');opt.type='checkbox';opt.disabled=!e.coverId;
     const option=el('label','edition-opt');option.append(opt,el('span','',e.coverId?'Показывать лицевую обложку из Open Library. При отображении сайт обложек увидит IP и номер общедоступного издания.':'Для этого издания нет подключённой обложки. Можно добавить своё фото.'));
     opt.onchange=()=>{preview.replaceChildren();if(opt.checked){const img=el('img');img.alt='Лицевая обложка этого издания';img.referrerPolicy='no-referrer';img.loading='lazy';img.src='https://covers.openlibrary.org/b/id/'+e.coverId+'-L.jpg?default=false';img.onerror=()=>{preview.replaceChildren(el('p','edition-search-note','Обложка не загрузилась; метаданные можно сохранить отдельно.'));};preview.append(img);}};
     const actions=el('div','edition-search-actions'),yes=el('button','cinema-btn cinema-btn--solid','Выбрать это издание'),no=el('button','cinema-btn','К результатам');yes.type=no.type='button';
     yes.disabled=!canSave();if(yes.disabled)status.textContent='Войди через киноархив, чтобы сохранить издание.';
     yes.onclick=async()=>{if(!canSave())return;yes.disabled=no.disabled=true;opt.disabled=true;status.textContent='Сохраняем выбранное издание…';try{await onChoose(e,data.proof,opt.checked);if(active(r))status.textContent='Издание сохранено.'}catch(err){if(active(r))status.textContent=err.message||'Не удалось сохранить издание.'}finally{yes.disabled=!canSave();no.disabled=false;opt.disabled=!e.coverId}};
     no.onclick=()=>{run++;back();status.textContent='Выбери другое издание.';};
     actions.append(yes,no);card.append(option,preview,actions);result.append(card);yes.focus({preventScroll:true});
   }
   function hits(rows) {
     result.replaceChildren();
     for(const hit of rows){
       const item=el('button','edition-hit');item.type='button';item.append(el('strong','edition-choice-title',hit.title||'Без названия'),el('span','edition-search-note',[hit.provider==='internetarchive'?'Internet Archive':'Open Library',hit.author,hit.description,hit.isbn?'ISBN '+hit.isbn:''].filter(Boolean).join(' · ')),el('small','','Уточнить издание ↗'));
       item.onclick=async()=>{
         const r=begin();status.textContent='Уточняем конкретное издание…';button.disabled=true;
         try{const data=await api('resolve',{proof:hit.proof},controller.signal);if(!active(r))return;status.textContent='Сверь название, год, ISBN и издателя перед выбором.';chooseView(data,()=>hits(rows),r);}
         catch(err){if(active(r))status.textContent=err.message;}
         finally{if(active(r))button.disabled=false;}
       };
       result.append(item);
     }
   }
   form.onsubmit=async ev=>{
     ev.preventDefault();const q=input.value.trim();if(q.length<2){status.textContent='Введи как минимум два символа.';return;}
     const r=begin();button.disabled=true;result.replaceChildren();status.textContent='Ищем издания…';
     try{const data=await api('search',{q},controller.signal);if(!active(r))return;
       const rows=Array.isArray(data.results)?data.results:[];status.textContent=rows.length?'Найдено изданий: '+rows.length+'. Уточни нужное.':'Ничего не найдено. Попробуй ISBN или название на языке оригинала.';hits(rows);
     }catch(err){if(active(r))status.textContent=err.message;}
     finally{if(active(r))button.disabled=false;}
   };
   if(onClear){const clear=el('button','cinema-btn edition-clear','Сбросить выбранное издание');clear.type='button';clear.onclick=async()=>{clear.disabled=true;try{await onClear();status.textContent='Выбор издания сброшен.'}catch(e){status.textContent=e.message;}finally{clear.disabled=false}};host.append(clear);}
 }
 window.archiveEditionSearch=Object.freeze({mount});
})();
