/* Public literary observations; never reads or sends the private shelf. */
(() => {
  'use strict';
  const IDs = /^(?:L00[1-9]|L01[0-4]|OL[1-9]\d{0,13}W)$/;
  const keys = ['language','structure','depth','voice','development','detail','rhythm','atmosphere','originality','impact','impression'];
  const seals = ['/museum-seal-folio.svg','/museum-seal-orbit.svg','/museum-seal-index.svg'];
  const math = n => typeof n === 'number' && Number.isFinite(n);
  const mark = n => math(n) && n >= 0 && n <= 10 && Number.isInteger(n * 2);
  const scoreOK = n => math(n) && n >= 0 && n <= 110;
  const uid = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(s);
  function cleanCriteria(v) {
    if (!Array.isArray(v) || v.length !== keys.length) throw Error('Критерии недоступны');
    const names = new Set();
    const rows = v.map((c,i) => {
      const expected=[1.3,1.3,1.2,1.1,1.1,1,1,1,1,1,0][i];
      if (!c || c.key!==keys[i] || typeof c.name!=='string' || !c.name.trim() ||
          c.name.length>100 || names.has(c.name) || c.multiplier!==expected) throw Error('Критерии недоступны');
      names.add(c.name);return {key:c.key,name:c.name,multiplier:c.multiplier};
    });
    return rows;
  }
  function calculate(v, rows) {
    if (!Array.isArray(v) || !Array.isArray(rows) || v.length !== rows.length || !v.every(mark)) return null;
    const max=rows.reduce((s,c)=>s+10*c.multiplier,0);
    if (!max) return null;
    return Number(((v.reduce((s,n,i)=>s+n*rows[i].multiplier,0)/max)*110).toFixed(2));
  }
  function cleanReviews(v, book) {
    if (!Array.isArray(v)) throw Error('Наблюдения недоступны');
    return v.slice(0,500).flatMap(r => {
      if (!r || r.mediaType!=='book' || r.exhibitId!==book || !uid(r._id) || !scoreOK(r.totalScore)) return [];
      const criteria = (Array.isArray(r.criteria) ? r.criteria : []).slice(0,11).map(c=>({
        name:typeof c?.name==='string'?c.name.slice(0,100):'',score:mark(c?.score)?c.score:null, independent:c?.multiplier===0
      }));
      return [{
        _id:r._id,criteria,totalScore:r.totalScore,isOwn:r.isOwn===true,
        username:typeof r.username==='string'&&r.username.trim()?r.username.slice(0,100):'Читатель',
        comment:typeof r.comment==='string'?r.comment.slice(0,6000):'',
        seal:seals.includes(r.signatureData)?r.signatureData:null,
        createdAt:typeof r.createdAt==='string'?r.createdAt:''
      }];
    });
  }
  const format = new Intl.NumberFormat('ru',{maximumFractionDigits:2,useGrouping:false});
  if (typeof module !== 'undefined' && module.exports) module.exports={cleanCriteria,calculate,cleanReviews};
  if (typeof document === 'undefined') return;

  const $ = id=>document.getElementById(id);
  const el = (tag, cls='', txt)=>{
    const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;
  };
  function button(txt, fn, cls='cinema-btn') {
    const b=el('button',cls,txt);b.type='button';b.onclick=fn;return b;
  }
  function cinemaLogin() {
    const a=el('a','cinema-btn','Войти через киноархив ↗');
    a.href='cinema.html';a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label','Войти через киноархив в новой вкладке');return a;
  }
  function token() {
    try {
      const t=localStorage.getItem('rated_token');
      return typeof t==='string'&&t.length>10&&t.length<=8192&&/^[A-Za-z0-9._-]+$/.test(t)?t:null;
    } catch {return null;}
  }
  function cleanup(c) {c?.readController?.abort();}
  let current=null;
  const active = c=>current===c;
  async function request(url, {method='GET',auth=null,payload,signal}={}) {
    const headers={Accept:'application/json'};
    if(auth) headers.Authorization='Bearer '+auth;
    if(payload) headers['Content-Type']='application/json';
    const resp=await fetch(url,{headers,method,signal,redirect:'error',cache:'no-store',credentials:'same-origin',body:payload?JSON.stringify(payload):undefined});
    if(!resp.ok){const e=Error('request');e.status=resp.status;throw e;}
    if(resp.status===204)return null;
    try{return await resp.json();}catch(e){if(method==='GET')throw e;return null;}
  }
  function mean(items, state) {
    const value=$('book-mean'), info=$('book-mean-label');
    const avg=items.length?items.reduce((s,r)=>s+r.totalScore,0)/items.length:null;
    value.textContent=avg===null?'—':format.format(avg);
    value.classList.toggle('gold',avg!==null&&avg>100);
    info.textContent=state || 'Публичные оценки: '+items.length;
  }
  function rows(c) {
    const host=$('book-observations');host.replaceChildren();
    $('reports-title').textContent=c.reviews?('// НАБЛЮДЕНИЯ ('+c.reviews.length+')'):'// НАБЛЮДЕНИЯ';
    if(c.reviews===null){
      host.append(el('p','',c.reviewFault?'Не удалось загрузить публичные оценки.':'Загружаем публичные оценки…'));
      if(c.reviewFault) host.append(button('Обновить наблюдения',()=>load(c)));
      return;
    }
    if(!c.reviews.length){host.append(el('p','','Пока нет оценок. Твоё наблюдение может стать первым.'));return;}
    for(const r of c.reviews){
      const article=el('article','book-observation'),head=el('header');
      const value=el('span','review-value'+(r.totalScore>100?' gold':''),format.format(r.totalScore));
      value.append(el('small','','/110'));
      head.append(el('h4','',r.username+(r.isOwn?' · ты':'')), value);
      article.append(head);
      const date=new Date(r.createdAt); const wire=el('div','review-dateline');
      if(Number.isFinite(+date)) {const t=el('time','',new Intl.DateTimeFormat('ru',{day:'numeric',month:'short',year:'numeric'}).format(date));t.dateTime=date.toISOString();wire.append(t);}
      if(r.seal){const img=el('img');img.src=r.seal;img.alt='Архивная печать';img.width=50;img.height=26;wire.append(img);}
      if(wire.childElementCount)article.append(wire);
      const parts=r.criteria.filter(x=>x.name&&x.score!==null);
      if(parts.length){
        const detail=el('details','review-breakdown');
        const legacy=parts.length===3;
        const summary=el('summary','',legacy?'Первоначальная шкала · 3 критерия':'Разбор оценки · 10 + 1');
        const meter=el('div','review-bars');meter.setAttribute('aria-hidden','true');
        for(const x of parts){const bar=el('i',x.independent?'independent':'');bar.style.setProperty('--extent',x.score*10+'%');meter.append(bar);}
        summary.append(meter);detail.append(summary);
        const dl=el('dl');
        for(const x of parts){dl.append(el('dt',x.independent?'independent':'',x.name),el('dd','',format.format(x.score)+' / 10'));}
        detail.append(dl);article.append(detail);
      }
      if(r.comment)article.append(el('p','',r.comment));
      host.append(article);
    }
  }
  function statusText(error) {
    if(error?.status===401 || error?.status===403)return 'Не удалось подтвердить вход. Заново войди через киноархив; текст остался в форме.';
    if(error?.status===409)return 'Оценка уже существует или изменилась в другой вкладке. Скопируй свой комментарий, затем нажми «Обновить наблюдения».';
    if(error?.status===404)return 'Оценка больше не найдена. Текст остался в форме.';
    return 'Не удалось сохранить изменение. Текст остался в форме.';
  }
  async function write(c,opts,save,remove,feedback,report) {
    if(c.busy)return;
    const t=token();
    if(!t||t!==c.viewer){feedback.textContent='Аккаунт изменился. Текст остался в форме.';return;}
    c.busy=true;save.disabled=true;if(remove)remove.disabled=true;feedback.replaceChildren();
    try {
      const result=await request(opts.url,{method:opts.method,auth:t,payload:opts.payload});
      if(!active(c))return;
      if(opts.method==='POST')showScore(scoreOK(result?.totalScore)?result.totalScore:report);
      await load(c);
      if(active(c)){
        const line=$('book-rating-mount').querySelector('[role=status]');
        if(line)line.textContent=opts.method==='DELETE'?'Оценка удалена.':opts.method==='PUT'?'Оценка обновлена.':'Оценка опубликована.';
      }
    } catch(error) {
      if(!active(c))return;
      feedback.textContent=statusText(error);
      if(error?.status===401||error?.status===403)feedback.after(cinemaLogin());
    } finally {c.busy=false;save.disabled=false;if(remove)remove.disabled=false;}
  }
  function rating(c) {
    const host=$('book-rating-mount');host.replaceChildren();
    host.append(el('h3','rating-title',c.mine?'// ТВОЁ НАБЛЮДЕНИЕ':'// НОВОЕ НАБЛЮДЕНИЕ'));
    if(!c.criteria || (c.viewer && !c.reviews)){
      host.append(el('p','rating-message',c.reviewFault||c.criteriaFault?'Формуляр оценки сейчас недоступен.':'Загружаем критерии оценки…'));
      if(c.reviewFault||c.criteriaFault)host.append(button('Обновить наблюдения',()=>load(c)));
      return;
    }
    const form=el('form','book-rating-form');
    const guest=!c.viewer;
    const saved=new Map((c.mine?.criteria||[]).filter(x=>mark(x.score)).map(x=>[x.name,x.score]));
    const values=c.criteria.map(x=>saved.has(x.name)?saved.get(x.name):(c.mine?null:(c.preview?.get(x.key)??5)));
    if(!guest)c.preview=null;
    const legacy=c.mine && values.includes(null);
    const intro=el('div','rubric-intro');
    intro.append(el('span','rubric-index','LIT  /  10 + 1'),el('h4','','Протокол чтения'),
      el('p','','Десять критериев составляют оценку книги. Общее впечатление запиши отдельно: в сумму оно не входит.'));
    if(legacy)intro.append(el('p','legacy-note','Прежняя оценка: '+format.format(c.mine.totalScore)+' / 110. Она не изменится, пока ты не заполнишь новые строки и не подпишешь обновление.'));
    if(guest)intro.append(el('p','guest-note','Попробуй шкалу без входа. Для публикации понадобится аккаунт.'));
    form.append(intro);
    const totalBox=el('div','book-total'), total=el('output','book-score-value');
    const sub=el('span','book-total-sub','/ 110');
    totalBox.append(el('span','book-total-label',guest?'ПРОБНЫЙ ИТОГ':'ТВОЙ ИТОГ'),total,sub);
    const refresh=()=>{
      const v=calculate(values,c.criteria);
      total.textContent=v===null?'—':format.format(v);total.classList.toggle('gold',v!==null&&v>100);
      totalBox.classList.toggle('gold',v!==null&&v>100);
      totalBox.style.setProperty('--score-fill',((v||0)/110*100)+'%');
      if(legacy){const missing=values.filter(x=>x===null).length;
        sub.textContent=missing?'Отмечено '+(values.length-missing)+' из '+values.length:'∕ 110';}
    };
    c.criteria.forEach((c0,i)=>{
      const independent=c0.multiplier===0;
      const row=el('div','criterion'+(independent?' criterion-independent':''));
      const label=el('label','criterion-cap');
      const index=el('span','criterion-index',String(i+1).padStart(2,'0'));index.setAttribute('aria-hidden','true');
      label.append(index,el('span','criterion-name',c0.name));
      const control=el('div','criterion-control');
      const input=el('input');input.type='range';input.min='0';input.max='10';input.step='0.5';input.value=String(values[i]??5);
      input.id='book-criterion-'+c0.key;input.setAttribute('aria-label',c0.name);label.htmlFor=input.id;
      const val=el('output','criterion-value',values[i]===null?'—':format.format(values[i]));val.setAttribute('aria-hidden','true');
      const weight=el('small','criterion-weight',independent?'ВНЕ Σ':'×'+format.format(c0.multiplier));weight.title=independent?'Не входит в итог':'Вес критерия: '+format.format(c0.multiplier);
      control.append(input,val,weight);row.append(label,control);
      input.style.setProperty('--extent',((values[i]??0)*10)+'%');
      let confirm=null;
      function accept(){
        values[i]=Number(input.value);val.textContent=format.format(values[i]);input.style.setProperty('--extent',values[i]*10+'%');
        input.setAttribute('aria-valuetext',format.format(values[i])+' из 10');row.classList.remove('unmarked');
        if(confirm){if(document.activeElement===confirm)input.focus({preventScroll:true});confirm.remove();confirm=null;}
        if(guest)c.preview=new Map(c.criteria.map((x,j)=>[x.key,values[j]]));
        refresh();
      }
      input.oninput=accept;
      if(values[i]===null){
        row.classList.add('unmarked');input.setAttribute('aria-valuetext','Не оценено. Выбери балл или оставь 5.');
        confirm=button('Оставить 5',accept,'confirm-five');row.append(confirm);
      }
      if(independent)row.append(el('p','independent-note','Отдельная оценка. Не влияет на итог из 110.'));
      form.append(row);
    });
    refresh();form.append(totalBox);
    if(guest){
      form.onsubmit=e=>e.preventDefault();
      const access=el('div','rubric-access');access.append(el('p','rating-message','Чтобы подписать и опубликовать отзыв, войди в киноархив. Затем вернись в эту вкладку.'),cinemaLogin(),button('Обновить после входа',()=>load(c)));
      form.append(access);host.append(form);return;
    }
    const commentLabel=el('label'), comment=el('textarea');
    comment.rows=4;comment.maxLength=6000;comment.placeholder='Что сработало в книге, а что нет…';comment.value=c.mine?.comment||'';
    commentLabel.append(el('span','','Публичный комментарий · необязательно'),comment);
    const sealCheck=el('label','seal-consent'),check=el('input');check.type='checkbox';check.required=true;
    const signature=el('span','rubric-signature');signature.append(el('b','','Подписать отзыв'),el('small','','Поставить личную архивную печать рядом с оценкой'));
    sealCheck.append(check,signature);
    const controls=el('div','rating-actions'),save=el('button','cinema-btn cinema-btn--solid',c.mine?'Обновить оценку':'Опубликовать оценку');
    save.type='submit';controls.append(save);
    const feedback=el('p','rating-message');feedback.setAttribute('role','status');
    let remove=null;
    if(c.mine){
      remove=button('Удалить оценку',()=>{
        if(form.querySelector('.confirm'))return;
        const checkBox=el('div','confirm'),cancel=button('Оставить оценку',()=>{checkBox.remove();remove.focus();});
        const erase=button('Удалить',()=>{checkBox.remove();write(c,{url:'/api/reviews/'+encodeURIComponent(c.mine._id),method:'DELETE'},save,remove,feedback,null);});
        checkBox.append(el('p','','Удалить публичную оценку? Личная полка не изменится.'),cancel,erase);
        controls.after(checkBox);cancel.focus();
      });controls.append(remove);
    }
    form.append(commentLabel,sealCheck,el('p','privacy','Оценку и этот комментарий увидят другие. Записи с личной полки не публикуются.'),controls,feedback);
    form.onsubmit=e=>{
      e.preventDefault();if(!check.checked)return;
      const report=calculate(values,c.criteria);if(report===null){
        feedback.textContent='Отметь каждый новый критерий перед публикацией.';
        form.querySelector('.unmarked input')?.focus();return;
      }
      const data={criteria:values.map(score=>({score})),comment:comment.value.trim(),sealAccepted:true};
      const route=c.mine?'/api/reviews/'+encodeURIComponent(c.mine._id):'/api/reviews';
      if(!c.mine){data.mediaType='book';data.exhibitId=c.id;}
      write(c,{url:route,method:c.mine?'PUT':'POST',payload:data},save,remove,feedback,report);
    };
    host.append(form);
  }
  async function load(c) {
    cleanup(c);const ctl=new AbortController();c.readController=ctl;
    const deadline=setTimeout(()=>ctl.abort(),12000);
    const auth=c.viewer=token();
    c.reviews=null;c.criteria=null;c.mine=null;c.reviewFault=false;c.criteriaFault=false;
    rows(c);rating(c);mean([], 'Считаем наблюдения…');
    const url='/api/reviews/book/'+encodeURIComponent(c.id);
    try {
      const results=await Promise.allSettled([
        request(url,{auth,signal:ctl.signal}).catch(e=>{
          if(e.status!==401 && e.status!==403)throw e;
          c.viewer=null;return request(url,{signal:ctl.signal});
        }),
        request('/api/criteria/book',{signal:ctl.signal})
      ]);
      if(!active(c)||c.readController!==ctl)return;
      try{
        if(results[0].status!=='fulfilled')throw Error('reviews');
        c.reviews=cleanReviews(results[0].value,c.id);
        c.mine=c.viewer?c.reviews.find(r=>r.isOwn)||null:null;
      }catch{c.reviewFault=true;}
      try{
        if(results[1].status!=='fulfilled')throw Error('criteria');
        c.criteria=cleanCriteria(results[1].value);
      }catch{c.criteriaFault=true;}
      rows(c);rating(c);mean(c.reviews||[],c.reviewFault?'Наблюдения недоступны':null);
    } finally {clearTimeout(deadline);}
  }
  let returnFocus=null;
  function showScore(n) {
    if(!scoreOK(n))return;
    const stage=$('book-score-reveal'),value=$('book-score-reveal-value'),btn=$('book-score-continue');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    returnFocus=document.activeElement;
    value.textContent=format.format(n);value.classList.toggle('gold',n>100);
    stage.hidden=false;
    for(const node of document.querySelectorAll('.dossier-inner,.dossier-rail'))node.inert=true;
    btn.focus({preventScroll:true});
  }
  function hideScore(focus) {
    $('book-score-reveal').hidden=true;
    for(const node of document.querySelectorAll('.dossier-inner,.dossier-rail'))node.inert=false;
    if(focus){
      const fallback=$('book-rating-mount').querySelector('button')||$('go-rating');
      (returnFocus?.isConnected?returnFocus:fallback)?.focus({preventScroll:true});
    }
    returnFocus=null;
  }
  $('book-score-continue').onclick=()=>hideScore(true);
  $('book-score-reveal').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hideScore(true);}});
  window.archiveBookRating=Object.freeze({
    open(id) {cleanup(current);hideScore(false);if(!IDs.test(id)){current=null;return;}current={id};void load(current);},
    close() {cleanup(current);current=null;hideScore(false);}
  });
})();
