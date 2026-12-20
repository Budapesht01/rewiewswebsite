/* One-way export. The only storage access is the five scope adapters below. */
(() => {
  'use strict';
  const unit = 1024 * 1024;
  const pick = (o,k) => Object.hasOwn(o,k) ? o[k] : undefined;
  const object = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const number = (v,min,max) => Number.isSafeInteger(v) && v >= min && v <= max;
  const must = (ok) => { if (!ok) throw Error('format'); };
  const id = (v,rule = /^[a-zA-Z0-9_-]{1,120}$/) => { must(typeof v === 'string' && rule.test(v)); return v; };
  function text(v,max,required=false) {
    must(typeof v === 'string' && v.length <= max && (!required || v.trim().length));
    return v;
  }
  function readingDay(v) {
    must(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '0001-01-01');
    const d = new Date(v+'T12:00:00Z');
    must(Number.isFinite(+d) && d.toISOString().slice(0,10) === v);
    return v;
  }
  function timestamp(v) {
    must(typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)
      && Number.isFinite(Date.parse(v)));
    readingDay(v.slice(0,10)); return v;
  }
  function oneOf(v,items) { must(typeof v === 'string' && Object.hasOwn(items,v)); return v; }
  function unique() {
    const ids = new Set();
    return v => { must(!ids.has(v)); ids.add(v); return v; };
  }
  function rows(container,field,cap) {
    const list = pick(container,field);
    must(Array.isArray(list) && list.length <= cap && list.every(object));
    return list;
  }
  function score(v,limit) { must(v === null || number(v,0,limit)); return v; }

  const JOURNAL = Object.freeze({film:'Что посмотрел',game:'Во что играл',music:'Что слушал',book:'Что читал',study:'Что изучил',place:'Где побывал',thought:'О чём думал'});
  const SHELF = Object.freeze({want:'Хочу прочитать',reading:'Читаю',read:'Прочитано'});
  const SUBJECT = Object.freeze({other:'Другое',culture:'Культура и вкус',objects:'Вещи и связи',memory:'Память и места'});
  const WORK = Object.freeze({open:'В работе',closed:'Завершено'});
  const OBJECT_KIND = Object.freeze({film:'Фильм',game:'Игра',music:'Музыка',book:'Книга',object:'Предмет',letter:'Письмо',quote:'Цитата'});
  // Published catalogue reference IDs. Not read from browser or derived from unknown storage.
  const KNOWN_BOOKS = Object.freeze({
    L001:'Моби Дик, или Белый Кит',L002:'Франкенштейн',L003:'Гордость и предубеждение',
    L004:'Превращение',L005:'Алиса в Стране чудес',L006:'Приключения Шерлока Холмса',
    L007:'Машина времени',L008:'Дракула',L009:'Джейн Эйр',L010:'Грозовой перевал',
    L011:'Преступление и наказание',L012:'Анна Каренина',L013:'Портрет Дориана Грея',
    L014:'Странная история доктора Джекила и мистера Хайда'
  });

  function personal(doc) {
    must(pick(doc,'archive') === 'the-archive/personal');
    const mark = unique();
    return {archive:'the-archive/personal',version:1,entries:rows(doc,'entries',2500).map(e => ({
      id:mark(id(pick(e,'id'),/^[a-zA-Z0-9_-]{1,90}$/)),date:readingDay(pick(e,'date')),
      kind:oneOf(pick(e,'kind'),JOURNAL),title:text(pick(e,'title'),160,true),body:text(pick(e,'body'),6000)
    }))};
  }
  function literature(doc) {
    const source = pick(doc,'records');
    must(object(source) && Object.keys(source).length <= 20000);
    const records = {};
    for (const [k,v] of Object.entries(source)) {
      must(object(v)); const custom = pick(v,'custom') === true;
      if (custom) id(k,/^U[0-9a-z-]{1,119}$/); else id(k,/^L[0-9]{3,8}$/);
      const leaf = {status:oneOf(pick(v,'status'),SHELF),day:readingDay(pick(v,'day')),score:score(pick(v,'score'),10),note:text(pick(v,'note'),1800)};
      if (custom) Object.assign(leaf,{custom:true,title:text(pick(v,'title'),160,true),author:text(pick(v,'author'),120)});
      records[k] = leaf;
    }
    return {version:1,records};
  }
  function music(doc) {
    const mark = unique();
    return {version:1, entries:rows(doc,'entries',20000).map(e => {
      const rate = score(pick(e,'score'),100), raw = pick(e,'criteria'), album = pick(e,'albumId');
      let criteria = null;
      if (raw !== null) {
        must(object(raw)); const parts = ['sound','craft','echo'];
        must(parts.every(k => number(pick(raw,k),0,10)));
        criteria = {sound:raw.sound,craft:raw.craft,echo:raw.echo};
      }
      must(rate === null || (criteria !== null &&
        rate === Math.round((criteria.sound*40+criteria.craft*35+criteria.echo*25)/10)));
      return {id:mark(text(pick(e,'id'),120,true)),albumId:album === null ? null : id(album),artist:text(pick(e,'artist'),100,true),
        title:text(pick(e,'title'),150,true),date:readingDay(pick(e,'date')),note:text(pick(e,'note'),1600),score:rate,criteria};
    })};
  }
  function collections(doc) {
    const mark = unique(); let itemTotal = 0;
    const markCollectionId = v => mark(id(v,/^[a-zA-Z0-9_-]{1,70}$/));
    const sequence = v => { must(number(v,1,1e8)); return v; };
    return {version:1, collections:rows(doc,'collections',100).map(c => {
      const items = rows(c,'items',1500);
      itemTotal += items.length; must(itemTotal <= 1500);
      return {id:markCollectionId(pick(c,'id')),seq:sequence(pick(c,'seq')),title:text(pick(c,'title'),100,true),desc:text(pick(c,'desc'),600),items:items.map(i => {
        const when = pick(i,'when'), star = pick(i,'star'); must(typeof star === 'boolean');
        return {id:markCollectionId(pick(i,'id')),seq:sequence(pick(i,'seq')),title:text(pick(i,'title'),100,true),type:oneOf(pick(i,'type'),OBJECT_KIND),
          author:text(pick(i,'author'),120),when:when === '' ? '' : readingDay(when),medium:text(pick(i,'medium'),120),
          note:text(pick(i,'note'),1200),created:timestamp(pick(i,'created')),star};
      })};
    })};
  }
  function research(doc) {
    const mark = unique();
    return {version:1,entries:rows(doc,'entries',500).map(e => ({
      id:mark(id(pick(e,'id'),/^r-[a-zA-Z0-9-]{8,70}$/)),date:readingDay(pick(e,'date')),topic:oneOf(pick(e,'topic'),SUBJECT),
      status:oneOf(pick(e,'status'),WORK),question:text(pick(e,'question'),180,true),observation:text(pick(e,'observation'),2400),
      evidence:text(pick(e,'evidence'),1200),reflection:text(pick(e,'reflection'),2400),updatedAt:timestamp(pick(e,'updatedAt'))
    }))};
  }

  const SCOPE = Object.freeze({
    personal:{key:'ta.personal.v1',label:'Личный дневник',decode:personal,count:d=>d.entries.length,max:8*unit},
    literature:{key:'the-archive.literature.reading.v1',label:'Литература',decode:literature,count:d=>Object.keys(d.records).length,max:8*unit},
    music:{key:'ta.music.v1',label:'Музыка',decode:music,count:d=>d.entries.length,max:8*unit},
    collections:{key:'theArchive.collector.v1',label:'Коллекции',decode:collections,count:d=>d.collections.length,max:8*unit},
    research:{key:'ta.research.v1',label:'Исследования',decode:research,count:d=>d.entries.length,max:4*unit}
  });
  const ALLOW = Object.freeze(Object.keys(SCOPE));

  function buildBackup(storage, requested, date = new Date()) {
    must(Array.isArray(requested) && requested.every(k=>typeof k==='string' && Object.hasOwn(SCOPE,k)));
    const packageData = {archive:'the-archive/digital-ark',version:1,exportedAt:date.toISOString(),partial:false,sections:{}};
    const receipts = [];
    for (const k of ALLOW) {
      if (!requested.includes(k)) continue;
      const config = SCOPE[k];
      const rec = {name:config.label,state:'storage',count:0};
      receipts.push(rec);
      let raw;
      try { raw = storage.getItem(config.key); }
      catch (_) { continue; }
      if (raw === null) { rec.state = 'empty'; continue; }
      rec.state = 'invalid';
      try {
        must(typeof raw === 'string' && raw.length <= config.max);
        const stored = JSON.parse(raw);
        must(object(stored) && pick(stored,'version') === 1);
        const d = config.decode(stored);
        rec.count = config.count(d);
        rec.state = rec.count ? 'saved':'empty';
        if (!rec.count) continue;
        const wrapped = { data:d };
        if (k === 'literature') wrapped.catalogue = Object.fromEntries(Object.keys(d.records).filter(id=>Object.hasOwn(KNOWN_BOOKS,id)).map(id=>[id,KNOWN_BOOKS[id]]));
        packageData.sections[k] = wrapped;
        if (k === 'collections') rec.items = d.collections.reduce((n,c)=>n+c.items.length,0);
      } catch (_) { rec.count = 0; rec.state = 'invalid'; }
    }
    packageData.partial = receipts.some(r=>r.state==='invalid'||r.state==='storage');
    return {packageData,receipts};
  }
  const glyphs = Object.freeze({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'});
  const esc = val => String(val).replace(/[&<>"']/g,ch=>glyphs[ch]);
  const russianDate = s => s.slice(0,10).split('-').reverse().join('.');
  function entry(name, meta, blocks, level=3) {
    return '<article><h'+level+'>'+esc(name)+'</h'+level+'>'+
      (meta.filter(Boolean).length?'<p class="meta">'+meta.filter(Boolean).map(esc).join(' · ')+'</p>':'')+
      blocks.filter(([,v])=>v).map(([label,v])=>'<p class="entry-text">'+(label?'<strong>'+esc(label)+'</strong>':'')+esc(v)+'</p>').join('')+'</article>';
  }
  function readable(pack) {
    const groups = [];
    for (const k of ALLOW) {
      const w = pick(pack.sections,k); if (!w) continue;
      const d = w.data; let contents = '';
      if (k==='personal') contents = d.entries.map(x=>entry(x.title,[russianDate(x.date),JOURNAL[x.kind]],[['',x.body]])).join('');
      if (k==='literature') contents = Object.entries(d.records).map(([id,x])=>entry(x.custom?x.title:(w.catalogue[id]||'Каталожная книга '+id),[x.author,russianDate(x.day),SHELF[x.status],x.score===null?'':x.score+' / 10'],[['',x.note]])).join('');
      if (k==='music') contents = d.entries.map(x=>entry(x.title,[x.artist,russianDate(x.date),x.score===null?'':x.score+' / 100'],[
        ['Критерии',x.criteria?'Звук '+x.criteria.sound+' / 10 · Работа '+x.criteria.craft+' / 10 · Послевкусие '+x.criteria.echo+' / 10':''],['',x.note]])).join('');
      if (k==='collections') contents = d.collections.map(c=>'<div class="collection"><h3>'+esc(c.title)+'</h3>'+
        (c.desc?'<p class="entry-text">'+esc(c.desc)+'</p>':'')+
        c.items.map(x=>entry(x.title,[OBJECT_KIND[x.type],x.author,x.when?russianDate(x.when):'',x.medium,x.star?'Избранное':''],[['',x.note]],4)).join('')+'</div>').join('');
      if (k==='research') contents = d.entries.map(x=>entry(x.question,[russianDate(x.date),SUBJECT[x.topic],WORK[x.status]],[
        ['Наблюдение',x.observation],['Свидетельство или источник',x.evidence],['Предположение и пересмотр',x.reflection]])).join('');
      groups.push('<section id="'+k+'"><h2>'+esc(SCOPE[k].label)+'</h2>'+contents+'</section>');
    }
    // Static CSS only; every value from local records is encoded into text, never into markup or URLs.
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
      '<title>Личная копия · THE ARCHIVE</title><style>'+
      'body{background:#f5f2e9;color:#24221f;font:16px/1.53 Arial,sans-serif;max-width:780px;padding:24px;margin:auto}h1{font-size:clamp(34px,10vw,76px);margin:8px 0;line-height:1;letter-spacing:-.06em}h2{font-size:30px;margin-top:1.55em;border-bottom:1px solid #615a4e;padding-bottom:8px}article,.collection{padding:9px 0;border-bottom:1px solid #c8c0af;break-inside:avoid}h3,h4,p{margin:0 0 7px}article,.entry-text{overflow-wrap:anywhere;white-space:pre-wrap}.entry-text strong{display:block;font:12px monospace;margin:8px 0 4px;color:#625744}.meta,.code{font:12px/1.5 monospace;color:#5a5042}.collection{padding-left:12px;border-left:1px solid #a69b83}@media print{body{background:white;padding:0}}</style></head>'+
      '<body><main><p class="code">THE ARCHIVE / DIGITAL ARK</p><h1>Личная копия</h1><p class="meta">Снимок: '+esc(pack.exportedAt)+
      ' · время UTC</p><p>Файл открывается без интернета. В нём могут быть личные записи.</p>'+(pack.partial?'<p><strong>Неполная копия.</strong> Часть выбранных разделов прочитать не удалось.</p>':'')+groups.join('')+'</main></body></html>';
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {buildBackup,readable,ALLOW};
  if (typeof document === 'undefined') return;
  const by = s => document.getElementById(s);
  const form = by('export-form'), toggles = [...form.querySelectorAll('input[name="source"]')], choices = [...form.querySelectorAll('[name="format"]')];
  let downloadUrl = null;
  function localName() {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function clearDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    by('download').hidden = true; by('download').removeAttribute('href');
    by('result').hidden = true; by('results').replaceChildren(); by('announce').textContent = '';
  }
  function syncSelection() {
    const count = toggles.filter(c=>c.checked).length;
    by('toggle-all').textContent = count === ALLOW.length ? 'Снять выбор':'Выбрать все';
    by('prepare').disabled = count === 0;
    by('selection').textContent = count ? 'Выбрано: '+count+' из '+ALLOW.length : 'Разделы не выбраны';
    // Mirror only checkbox state into the packing diagram. No storage is read here.
    const chosen = new Set(toggles.filter(c=>c.checked).map(c=>c.value));
    by('marked-count').textContent = String(chosen.size).padStart(2,'0')+' / '+String(ALLOW.length).padStart(2,'0');
    by('dispatch-chosen').textContent = chosen.size ? [...chosen].map(k=>SCOPE[k].label).join(' · ') : 'Фонды пока не выбраны';
    by('format-help').textContent = choices.find(c=>c.checked)?.value === 'html' ? 'Открой скачанный HTML без интернета. Его можно читать или распечатать из меню браузера.' : 'JSON хранит поля записей отдельно: даты, заголовки, оценки и текст.';
    document.querySelectorAll('[data-packet]').forEach(p=>p.toggleAttribute('data-selected',chosen.has(p.dataset.packet)));
    const guide = by('packing-guide');
    if (guide) guide.hidden = false;
  }
  function announce(s) { by('announce').textContent = s; }
  by('toggle-all').addEventListener('click',() => {
    const next = !toggles.every(x=>x.checked); toggles.forEach(x=>{x.checked=next;});
    syncSelection(); clearDownload();
  });
  by('clear').addEventListener('click',()=> { clearDownload(); by('prepare').focus(); });
  form.addEventListener('change',()=> { clearDownload(); syncSelection(); });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const requested = toggles.filter(x=>x.checked).map(x=>x.value), format = choices.find(x=>x.checked)?.value;
    if (!requested.length || !['json','html'].includes(format)) return;
    clearDownload();
    try {
      // Defer even property access to an explicit submit; one read per selected key.
      const storage = {getItem:k=>window.localStorage.getItem(k)};
      const {packageData,receipts} = buildBackup(storage,requested);
      const problems = packageData.partial, produced = receipts.some(r=>r.state==='saved');
      for (const r of receipts) {
        const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
        a.textContent = r.name;
        b.textContent = r.state==='saved' ? (r.items!==undefined?'Фондов: '+r.count+' · экспонатов: '+r.items:'Записей: '+r.count)
          : r.state==='empty' ? 'Пусто · не вошло в файл' : r.state==='storage' ? 'Хранилище недоступно · пропущено' : 'Формат не прочитан · пропущено';
        if (r.state==='invalid'||r.state==='storage') li.className='failed';
        li.append(a,b); by('results').append(li);
      }
      if (produced) {
        const data = format==='json'?JSON.stringify(packageData,null,2):readable(packageData);
        downloadUrl = URL.createObjectURL(new Blob([data],{type:format==='json'?'application/json;charset=utf-8':'text/html;charset=utf-8'}));
        const dl = by('download'); dl.href = downloadUrl;
        dl.download = 'THE-ARCHIVE_Ark_'+localName()+(problems?'_partial':'')+'.'+format;
        dl.textContent = problems ? 'Скачать неполную копию ↓' : 'Скачать '+format.toUpperCase()+' ↓';
        dl.hidden = false;
      }
      by('result-title').textContent = produced ? (problems?'Состав неполной копии':'Состав файла'):'Файл не создан';
      by('result').hidden = false;
      const target = by('result-title'); target.tabIndex = -1; target.focus();
      announce(produced?(problems?'Подготовлена неполная копия.':'Файл готов к скачиванию.'):'Нет доступных записей в выбранных разделах.');
    } catch (_) {
      clearDownload();
      by('result-title').textContent = 'Не удалось подготовить копию';
      by('result').hidden = false;
      announce('Не удалось подготовить копию. Данные не изменены.');
    }
  });
  syncSelection();
})();
