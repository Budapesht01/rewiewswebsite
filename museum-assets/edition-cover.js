/* Only public catalogue IDs can select an edition. The list and the photographs
   ship with the site: opening a private shelf never calls a book-image service. */
(() => {
  'use strict';
  const base = new URL('book-covers/', document.currentScript.src);
  const known = id => typeof id === 'string' && /^L0(?:0[1-9]|1[0-4])$/.test(id);
  const editions = fetch(new URL('editions.json', base), {credentials:'omit', referrerPolicy:'no-referrer'})
    .then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const pending = new WeakMap();
  function node(tag, cls, value) {
    const n = document.createElement(tag); n.className=cls; if(value)n.textContent=value; return n;
  }
  const work=e=>e?.provider==='openlibrary-work'&&/^OL[1-9]\d{0,13}W$/.test(e.key||'');
  function valid(e){return e&&(work(e)||e.provider==='openlibrary'&&/^OL[0-9]{1,14}M$/.test(e.key||'')||e.provider==='internetarchive'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(e.key||''));}
  function entry(id,selected) { return valid(selected)&&(!work(selected)||selected.key===id)?Promise.resolve(selected):known(id) ? editions.then(list => list?.[id] || null) : Promise.resolve(null); }
  function sourceFor(id,e){
    if(valid(e))return (e.provider==='openlibrary'||work(e))&&e.showCover===true&&Number.isSafeInteger(e.coverId)&&e.coverId>0?'https://covers.openlibrary.org/b/id/'+e.coverId+'-L.jpg?default=false':null;
    return known(id)?new URL(id+'.webp',base).href:null;
  }
  function art(host, id, title, lazy=false, selected=null) {
    host.classList.remove('bound-photo');
    const leaf=node('span','edition-jacket'), blank=node('span','edition-placeholder');
    const note=node('span','edition-empty-note',known(id)?'Обложка издания…':'Нет обложки');
    blank.append(node('span','edition-empty-mark','EX LIBRIS'),node('span','edition-empty-title',title),note);
    leaf.append(blank); host.replaceChildren(leaf);
    entry(id,selected).then(e=>{
      const src=e&&sourceFor(id,e);
      if(!src){note.textContent=valid(e)&&e.coverId&&!e.showCover?'Внешняя обложка не включена':'Нет обложки';return;}
      if(valid(e))leaf.classList.add('remote-edition');
      const img=new Image(); img.className='edition-image'; img.alt=''; img.draggable=false;
      img.width=e.width||600; img.height=e.height||900; img.decoding='async'; img.loading=lazy?'lazy':'eager';
      img.addEventListener('load',()=>{leaf.classList.add('has-image');blank.hidden=true;},{once:true});
      img.addEventListener('error',()=>{img.remove();note.textContent='Не загрузилась обложка';blank.hidden=false;leaf.classList.remove('has-image');},{once:true});
      img.referrerPolicy='no-referrer';img.src=src; leaf.append(img);
    });
  }
  function external(name, address, hosts) {
    try {
      const url=new URL(address);
      if(url.protocol!=='https:' || !hosts.includes(url.hostname))return document.createTextNode(name);
      const a=node('a','edition-source',name); a.href=url.href;a.rel='noopener noreferrer';a.target='_blank';return a;
    } catch {return document.createTextNode(name);}
  }
  function credit(host,id,selected=null,binding=null,appendix=null) {
    const ticket=Symbol();pending.set(host,ticket);host.replaceChildren();
    Promise.resolve(binding||entry(id,selected)).then(e=>{
      if(pending.get(host)!==ticket)return;
      if(!e){if(appendix)host.append(appendix);else host.textContent='Для этой книги нет подтверждённой обложки.';return;}
      if(work(e)){
        const line=node('span','edition-credit-line');line.append(document.createTextNode('Произведение: '),external('Open Library','https://openlibrary.org/works/'+e.key,['openlibrary.org']));host.append(line);
        host.append(appendix||node('small','edition-credit-by',e.coverId?(e.showCover?'Обложка одного из изданий, не скан всего переплёта.':'Обложка из сети пока отключена.'):'У этой записи нет обложки.'));return;
      }
      if(valid(e)){
        const line=node('span','edition-credit-line');line.append(document.createTextNode('Издание: '),external(e.label||'Библиографическая запись',e.source,['openlibrary.org','archive.org']));host.append(line);
        const info=[e.publisher,e.year,e.language?'Язык: '+e.language:'',e.pageCount?e.pageCount+' стр.':'',e.dimensionsText?'Размеры по каталогу: '+e.dimensionsText:''].filter(Boolean).join(' · ');
        if(info)host.append(node('small','edition-credit-by',info));
        if(appendix)host.append(appendix);else host.append(node('small','edition-credit-by',e.showCover?'Лицевая обложка из Open Library; остальные грани — реконструкция без фотографий.':'Обложка издательства не подключена; грани — реконструкция без фотографий.'));
        return;
      }
      const line=node('span','edition-credit-line');
      line.append(document.createTextNode(appendix?'Каталожное издание: ':'Обложка: '),external(e.label,e.source,['standardebooks.org','commons.wikimedia.org']));
      host.append(line);
      if(e.credit){
        const by=node('small','edition-credit-by');
        by.append(document.createTextNode(e.credit));
        if(e.licenseLabel&&e.licenseUrl)by.append(document.createTextNode(' · '),external(e.licenseLabel,e.licenseUrl,['creativecommons.org']));
        if(e.changes)by.append(document.createTextNode(' · '+e.changes));
        host.append(by);
      }
      if(appendix)host.append(appendix);
    });
  }
  window.archiveEditionCover=Object.freeze({art,credit,source:(id,selected)=>entry(id,selected).then(e=>e&&sourceFor(id,e))});
})();
