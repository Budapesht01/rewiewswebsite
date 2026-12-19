"use strict";
(() => {
  // Published IDs are permanent. Keep their labels in sync with literature-titles.js.
  const books = [
    ["L001","Моби Дик, или Белый Кит","Герман Мелвилл",1851,"Приключения","Океан, одержимость, промысел","Китобойное судно уходит в море, и привычный масштаб рассказа рушится: устройство каната занимает не меньше места, чем судьба капитана. Читай не только погоню, но и отступления. В них океан постепенно становится главным героем.",2701],
    ["L002","Франкенштейн","Мэри Шелли",1818,"Фантастика","Творение, ответственность, одиночество","Открытие давно совершено, но создателю и созданию ещё предстоит услышать друг друга. Историю передают из рук в руки, как письмо; каждый новый рассказчик меняет смысл предыдущего.",84],
    ["L003","Гордость и предубеждение","Джейн Остин",1813,"Роман","Первое впечатление, семья, общество","В гостиной Остин одна пауза может стоить целой главы объяснений. Следи за тем, как меняется значение знакомых реплик, когда Элизабет получает новые сведения о собеседнике.",1342],
    ["L004","Превращение","Франц Кафка",1915,"Повесть","Семья, отчуждение, комната","Невозможное случается в первой сцене. Всё, что следует за ней, на удивление буднично: кто принесёт еду, кто откроет дверь, кто теперь будет работать. Так квартира превращается в меру близости.",5200],
    ["L005","Алиса в Стране чудес","Льюис Кэрролл",1865,"Сказка","Логика, язык, детство","Правила меняются быстрее, чем Алиса успевает их усвоить. Здесь стоит отдельно записывать не ответы, а вопросы: почти каждый обнаруживает новую дыру в устройстве мира.",11],
    ["L006","Приключения Шерлока Холмса","Артур Конан Дойл",1892,"Детектив","Наблюдение, Лондон, улики","Рассказчик смотрит туда же, куда сыщик, но видит другое. Несколько историй подряд позволяют заметить повторяющийся ритм: посетитель входит, привычная вещь становится уликой, комната снова пустеет.",1661],
    ["L007","Машина времени","Герберт Уэллс",1895,"Фантастика","Время, неравенство, будущее","Путешественник берёт в будущее привычки наблюдателя из своего века. Самое интересное начинается в промежутках между его гипотезами: пейзаж остаётся прежним, а объяснение уже не работает.",35],
    ["L008","Дракула","Брэм Стокер",1897,"Готика","Письма, дневники, свидетельства","Эта история не доверена одному голосу. Она собрана из дневников, писем и записей, которые нужно сопоставить. Для читального зала это почти родственная книга: порядок документов здесь имеет значение.",345],
    ["L009","Джейн Эйр","Шарлотта Бронте",1847,"Роман","Голос, независимость, дом","Джейн рассказывает о своём прошлом из точки, до которой читатель ещё не добрался. За событиями полезно следить за самим голосом: как девочка, которой не давали слова, становится хозяйкой повествования.",1260],
    ["L010","Грозовой перевал","Эмили Бронте",1847,"Готика","Память, дом, свидетель","Два дома и несколько рассказчиков, ни один из которых не знает всей истории. Имена возвращаются в следующем поколении; попробуй отметить на полях, чьими глазами видна каждая сцена.",768],
    ["L011","Преступление и наказание","Фёдор Достоевский",1866,"Роман","Петербург, совесть, выбор","Город ощущается телом: тесные лестницы, жара, короткие переходы между комнатами. Можно читать роман как карту движения Раскольникова и отмечать места, в которых его уверенность даёт трещину.",2554],
    ["L012","Анна Каренина","Лев Толстой",1878,"Роман","Близость, привычка, повседневность","Здесь рядом существуют железная дорога и покос, бал и разговор за семейным столом. Обрати внимание на монтаж между жизнями двух героев: соседство сцен меняет их тон даже без прямого комментария.",1399],
    ["L013","Портрет Дориана Грея","Оскар Уайльд",1891,"Готика","Образ, искусство, двойник","Вещь в закрытой комнате помнит то, чего не показывает лицо. Роман удобно читать как исследование двух поверхностей: картины, которая меняется, и светского разговора, который сохраняет безупречный блеск.",174],
    ["L014","Странная история доктора Джекила и мистера Хайда","Роберт Льюис Стивенсон",1886,"Повесть","Двойник, Лондон, тайна","Город узнаёт о чужой жизни по следам: двери, письму, случайному свидетельству. Даже если развязка знакома, стоит присмотреться к тому, какое знание текст разрешает получить раньше, а какое откладывает.",43]
  ].map(([id,title,author,year,genre,themes,copy,pg],i)=>({id,title,author,year,genre,themes,copy,pg,i}));
  const key="the-archive.literature.reading.v1", statuses={want:"Хочу прочитать",reading:"Читаю",read:"Прочитано"};
  const $=id=>document.getElementById(id), el=(tag,cls="",txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
  const sv=(tag,attrs,parent)=>{const a=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs).forEach(([k,v])=>a.setAttribute(k,v));parent.append(a);return a;};
  const norm=s=>String(s||"").normalize("NFKC").toLocaleLowerCase("ru").replace(/ё/g,"е");
  const trim=(s,n)=>typeof s==="string"?s.trim().slice(0,n):"";
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
  const validDay=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s);
  function clean(x){if(!x||typeof x!=="object"||!Object.hasOwn(statuses,x.status)||!validDay(x.day))return null;
    const r={status:x.status,day:x.day,note:trim(x.note,1800),score:Number.isInteger(x.score)&&x.score>=0&&x.score<=10?x.score:null};
    if(x.custom){const title=trim(x.title,160);if(!title)return null;Object.assign(r,{custom:true,title,author:trim(x.author,120)});}return r;}
  function load(){try{const raw=localStorage.getItem(key);if(!raw)return {records:{},ok:true};const o=JSON.parse(raw);
    if(!o||o.version!==1||!o.records||typeof o.records!=="object"||Array.isArray(o.records))throw Error();
    const records={};for(const [id,v] of Object.entries(o.records)){const r=clean(v);if(r&&((books.some(b=>b.id===id)&&!r.custom)||(/^U[0-9a-z-]+$/.test(id)&&r.custom)))records[id]=r;}
    return {records,ok:true};}catch{return {records:{},ok:false};}}
  let state=load(),shelf=false,current=null;
  function change(fn){const next=load();if(!next.ok)return false;fn(next.records);try{localStorage.setItem(key,JSON.stringify({version:1,records:next.records}));state=next;return true;}catch{return false;}}
  const unavailable="Не удалось сохранить данные. Проверь доступ к хранилищу браузера. Прежние записи не изменены.";
  function all(){return books.concat(Object.entries(state.records).filter(([,r])=>r.custom).map(([id,r])=>({id,title:r.title,author:r.author||"Автор не указан",year:null,genre:"Своя книга",themes:"",copy:"Экземпляр из твоего личного каталога. Изменения видны только в этом браузере.",i:14,custom:true})));}
  function whale(){const svg=$("hero-art");
    const path="M116 154 C104 148 79 133 63 104 C89 110 112 122 131 137 C128 118 132 95 150 77 C150 107 153 126 148 148 C177 147 201 138 225 128 C274 109 316 97 380 96 C416 96 451 88 483 91 C508 92 528 104 537 122 C544 136 551 141 551 159 C551 169 544 180 532 182 C505 189 477 189 446 188 C445 204 421 220 394 230 C406 217 414 201 416 189 C362 191 314 186 270 177 C229 167 189 161 150 157 C138 156 125 162 107 174 Z";
    const defs=sv("defs",{},svg);const cp=sv("clipPath",{id:"whale-clip"},defs);sv("path",{d:path},cp);
    const grid=sv("g",{stroke:"#c2bda5","stroke-width":.6,opacity:.19,fill:"none"},svg);
    for(let i=36;i<628;i+=28)sv("path",{d:"M"+i+" 18v259"},grid);for(let i=24;i<281;i+=25)sv("path",{d:"M25 "+i+"h592"},grid);
    sv("ellipse",{cx:322,cy:150,rx:266,ry:87,transform:"rotate(-6 322 150)","stroke-dasharray":"3 5","stroke-width":1.2},grid);
    sv("path",{d:path,fill:"#282a22",stroke:"#d2c7a6","stroke-width":1.6},svg);
    const engrave=sv("g",{"clip-path":"url(#whale-clip)",fill:"none",stroke:"#c5b99b","stroke-width":1.15},svg);
    for(let i=0;i<75;i++){let q=i*3.1;sv("path",{d:"M52 "+(q+57)+" C149 "+(q+103)+" 239 "+(q-35)+" 342 "+(q-11)+" S487 "+(q+17)+" 563 "+(q-22),opacity:.32+.46*(1+Math.sin(i*.65))/2},engrave);}
    for(let i=0;i<11;i++){let x=i*6;sv("path",{d:"M"+(407+x)+" 147 Q"+(428+x)+" 168 "+(424+x)+" 184",opacity:.55},engrave);}
    sv("path",{d:"M474 164 Q500 174 541 165",stroke:"#1c2019","stroke-width":2,fill:"none"},svg);sv("circle",{cx:463,cy:158,r:2.6,fill:"#e3d7ab"},svg);
    const guides=sv("g",{fill:"none",stroke:"#b3a17c","stroke-width":.85},svg);sv("path",{d:"M466 154l33-71h69m-190 100-23 76H239M41 49h10m-5-5v10M588 243h10m-5-5v10",opacity:.8},guides);
    [[570,83,"01"],[226,260,"02"],[30,294,"FIG. I  /  CETACEA"],[469,294,"SECTION: LONGITUDINAL"]].forEach(([x,y,t])=>{const n=sv("text",{x,y,fill:"#b7b09c","font-family":"monospace","font-size":8,"letter-spacing":1},svg);n.textContent=t;});}
  function mark(i){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("class","graphic");svg.setAttribute("aria-hidden","true");svg.setAttribute("viewBox","0 0 220 75");svg.setAttribute("preserveAspectRatio","xMinYMid meet");const g=sv("g",{fill:"none",stroke:"#b0a186","stroke-width":.83},svg);let j;
    if(i%5===0){for(j=0;j<15;j++)sv("path",{d:"M2 "+(24+j*2)+" Q41 "+(8+j*4)+" 81 "+(27+j*2)+" T161 "+(20+j*2)+" T211 "+(22+j*2)},g);}
    else if(i%5===1){for(j=0;j<15;j++)sv("ellipse",{cx:73+j*3,cy:37,rx:12+j*2,ry:30-j*.28,transform:"rotate("+(-34+j*.8)+" "+(73+j*3)+" 37)"},g);}
    else if(i%5===2){for(j=0;j<13;j++)sv("path",{d:"M"+(22+j*5)+" 62l35-48 54 "+(4+j*2)+" -36 38z"},g);}
    else if(i%5===3){for(j=0;j<13;j++)sv("path",{d:"M"+(17+j*4)+" 62V"+(19+j*1.6)+"l55 -14 30 12v"+(43-j*1.2)},g);}
    else{for(j=0;j<15;j++)sv("path",{d:"M"+(8+j*4)+" 64 Q"+(75+j*5)+" "+(-8+j*.9)+" "+(155+j*3)+" 41"},g);}
    sv("path",{d:"M2 68h204",stroke:"#44433a","stroke-width":.5,"stroke-dasharray":"2 5"},svg);return svg;}
  const triggers=new WeakMap();
  function open(d){triggers.set(d,document.activeElement);d.showModal();document.documentElement.style.overflow="hidden";d.scrollTop=0;}
  document.querySelectorAll("dialog").forEach(d=>{d.querySelector(".dismiss").addEventListener("click",()=>d.close());d.addEventListener("close",()=>{document.documentElement.style.overflow="";const b=triggers.get(d);if(b?.isConnected)b.focus({preventScroll:true});else (shelf?$("tab-shelf"):$("tab-all")).focus({preventScroll:true});});});
  function setShelf(value){shelf=value;$("tab-all").setAttribute("aria-pressed",String(!shelf));$("tab-shelf").setAttribute("aria-pressed",String(shelf));render();}
  function reset(){for(const id of ["query","genre"])$(id).value="";$("sort").value="curated";render();}
  function render(){const q=norm($("query").value.trim()),genre=$("genre").value,sort=$("sort").value,recs=state.records;let rows=all().filter(b=>(shelf?!!recs[b.id]:!b.custom)&&(!genre||b.genre===genre)&&(!q||norm([b.title,b.author,b.themes,b.genre,b.year].join(" ")).includes(q)));
    if(sort==="az")rows.sort((a,b)=>a.title.localeCompare(b.title,"ru"));if(sort==="recent"||sort==="early")rows.sort((a,b)=>a.year==null?Number(b.year!=null):b.year==null?-1:(sort==="recent"?b.year-a.year:a.year-b.year));
    $("grid").replaceChildren();$("shelf-n").textContent=String(Object.keys(recs).length);$("count").textContent="ЗАПИСЕЙ: "+String(rows.length).padStart(2,"0");$("local-notice").hidden=!shelf&&state.ok;$("local-notice").textContent=state.ok?"Твои записи хранятся только в этом браузере, без привязки к аккаунту. Очистка данных сайта удалит их.":"Локальное хранилище недоступно. Каталог работает; сохранить запись сейчас не получится.";
    if(!rows.length){const p=el("div","empty");const filtering=Boolean(q||genre);p.append(el("strong","",filtering?"Совпадений нет":shelf?"Полка пока пуста":"Опись пуста"),el("p","",filtering?"Попробуй другой запрос или сбрось фильтры.":"Открой книгу в каталоге и оставь первую читательскую отметку."));const b=el("button","outline",filtering?"Сбросить фильтры":"Открыть каталог");b.type="button";b.onclick=()=>filtering?reset():setShelf(false);p.append(b);$("grid").append(p);return;}
    rows.forEach(b=>{const card=el("button","book");card.type="button";card.setAttribute("aria-label","Открыть: "+b.title);const h=el("span","book-top");h.append(el("span","",b.custom?"PERSONAL":"LIT / "+b.id.slice(1)),el("span","",b.year||"БЕЗ ГОДА"));const center=el("span");center.append(mark(b.i),el("strong","book-title",b.title),el("span","book-author",b.author));const f=el("span","book-bot");f.append(el("span","",recs[b.id]?statuses[recs[b.id].status]:b.genre),el("span","","↗"));card.append(h,center,f);card.onclick=()=>show(b);$("grid").append(card);});}
  function show(b){current=b;const r=state.records[b.id];$("record-title").textContent=b.title;$("record-code").textContent=b.custom?"PRIVATE / EX LIBRIS":"ФОРМУЛЯР / LIT."+b.id.slice(1);$("record-byline").textContent=[b.author,b.year,b.genre].filter(Boolean).join(" · ");$("record-copy").textContent=b.copy;$("record-links").replaceChildren();
    if(!b.custom){const src=el("a","","Книга в Project Gutenberg ↗");src.href="https://www.gutenberg.org/ebooks/"+b.pg;src.target="_blank";src.rel="noopener noreferrer";const diary=el("a","","В личную хронологию →");diary.href="personal-wing.html#"+new URLSearchParams({kind:"book",title:b.title,ref:b.id}).toString();$("record-links").append(src,diary);}
    $("status").value=r?.status||"want";$("day").value=r?.day||today();$("score").value=r?.score??"";$("note").value=r?.note||"";$("form-msg").textContent="";$("remove-box").hidden=true;$("remove").hidden=!r;open($("record"));}
  $("reading").addEventListener("submit",e=>{e.preventDefault();if(!current)return;const b=current, day=$("day").value,score=$("score").value===""?null:Number($("score").value);if(!validDay(day))return;const r={status:$("status").value,day,score,note:$("note").value.trim()};if(b.custom)Object.assign(r,{custom:true,title:b.title,author:state.records[b.id]?.author||""});if(!change(records=>{records[b.id]=r;})){$("form-msg").textContent=unavailable;return;}render();$("remove").hidden=false;$("remove-box").hidden=true;$("form-msg").textContent="Сохранено в этом браузере.";$("form-msg").scrollIntoView({block:"nearest"});});
  $("remove").onclick=()=>{$("remove-box").hidden=false;$("remove-no").focus();};$("remove-no").onclick=()=>{$("remove-box").hidden=true;$("remove").focus();};$("remove-yes").onclick=()=>{if(!current)return;if(!change(rs=>{delete rs[current.id];})){$("form-msg").textContent=unavailable;return;}render();$("record").close();};
  $("new-book").onclick=()=>{$("custom-form").reset();$("own-msg").textContent="";open($("custom"));$("own-title").focus();};
  $("custom-form").addEventListener("submit",e=>{e.preventDefault();const title=trim($("own-title").value,160),author=trim($("own-author").value,120);if(!title){$("own-msg").textContent="Введи название книги.";$("own-title").focus();return;}
    const r={title,author,custom:true,status:$("own-status").value,day:today(),note:"",score:null};
    if(!change(rs=>{let id="U"+Date.now().toString(36);while(Object.hasOwn(rs,id))id+="-1";rs[id]=r;})){$("own-msg").textContent=unavailable;return;}
    $("custom").close();reset();setShelf(true);$("catalog").scrollIntoView();});
  [...new Set(books.map(b=>b.genre)),"Своя книга"].sort((a,b)=>a.localeCompare(b,"ru")).forEach(k=>{const o=el("option","",k);o.value=k;$("genre").append(o);});
  $("tab-all").onclick=()=>{reset();setShelf(false);};$("tab-shelf").onclick=()=>{reset();setShelf(true);};$("query").oninput=render;$("sort").onchange=render;$("genre").onchange=render;$("featured").onclick=()=>show(books[0]);
  window.addEventListener("storage",e=>{if(e.key===key||e.key===null){state=load();render();}});whale();render();
})();
