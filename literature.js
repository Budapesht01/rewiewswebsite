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
    if(x.catalog){const title=trim(x.title,350);if(!title)return null;Object.assign(r,{catalog:true,title,author:trim(x.author,200),coverId:Number.isSafeInteger(x.coverId)&&x.coverId>0?x.coverId:null,year:x.year||null});}
    if(x.custom){const title=trim(x.title,160);if(!title)return null;Object.assign(r,{custom:true,title,author:trim(x.author,120)});}return r;}
  function load(){try{const raw=localStorage.getItem(key);if(!raw)return {records:{},ok:true};const o=JSON.parse(raw);
    if(!o||o.version!==1||!o.records||typeof o.records!=="object"||Array.isArray(o.records))throw Error();
    const records={};for(const [id,v] of Object.entries(o.records)){const r=clean(v);if(r&&((books.some(b=>b.id===id)&&!r.custom)||(/^U[0-9a-z-]+$/.test(id)&&r.custom)||(archiveBookCatalog.valid(id)&&r.catalog)))records[id]=r;}
    return {records,ok:true};}catch{return {records:{},ok:false};}}
  let state=load(),shelf=false,current=null;
  function change(fn){const next=load();if(!next.ok)return false;fn(next.records);try{localStorage.setItem(key,JSON.stringify({version:1,records:next.records}));state=next;return true;}catch{return false;}}
  const unavailable="Не удалось сохранить данные. Проверь доступ к хранилищу браузера. Прежние записи не изменены.";
  let explorer=null,accountBooks=new Map(),accountEditions=new Map(), editionToken=null, editionRun=0;
  function accountBook(item){return {id:item.bookId,title:item.title,author:item.author||"Автор не указан",rawAuthor:item.author||"",i:14,year:null,genre:"Своя книга",custom:true,remote:true,themes:"",copy:"Экземпляр твоей личной библиотеки. Здесь можно отметить чтение, уточнить издание и сохранить оценку в локальном формуляре. Публичные отзывы — для основной описи."};}
  function all(){
    const local=books.concat(Object.entries(state.records).flatMap(([id,r])=>r.custom?[{id,title:r.title,author:r.author||"Автор не указан",rawAuthor:r.author||"",year:null,genre:"Своя книга",themes:"",copy:"Книга из твоего формуляра. Заметки и личная оценка остаются в этом браузере.",i:14,custom:true}]:r.catalog?[archiveBookCatalog.item({...r,id})].filter(Boolean):[]));
    if(editionToken!==accountToken())return local;const seen=new Set(local.map(b=>b.id));
    for(const entry of [...accountBooks.values(),...accountEditions.values()]){
      const id=entry.bookId;if(seen.has(id))continue;
      const b=archiveBookCatalog.valid(id)?archiveBookCatalog.item({...entry,id}):/^U[0-9a-z-]+$/.test(id)?accountBook(entry):null;
      if(b){local.push(b);seen.add(id);}
    }return local;
  }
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
  // Original cover plates; the archival frame handles monochrome and focus/touch reveal.
  const inks=[
    ["#14262a","#adc9cd"],["#22312d","#a4c0ac"],["#382a32","#d6aebf"],["#292132","#b8a4c9"],
    ["#332c27","#d5bc8d"],["#202d2e","#b1c6b7"],["#212937","#b2c7d7"],["#361d24","#c28c98"],
    ["#2b2e26","#b9c597"],["#2e2a35","#bdaccd"],["#3a2a27","#c4a49a"],["#24312d","#a4bbad"],
    ["#2c2333","#bea1c8"],["#273034","#b2c1c3"],["#282828","#b8b8b8"]
  ];
  function mark(i){
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("class","graphic cinema-art");
    svg.setAttribute("aria-hidden","true");svg.setAttribute("viewBox","0 0 220 330");
    svg.setAttribute("preserveAspectRatio","xMidYMid slice");
    const [ground,ink]=inks[i]||inks[14], phase=(i%4)*3;
    sv("rect",{width:220,height:330,fill:ground},svg);
    sv("rect",{x:12,y:26,width:196,height:275,fill:"none",stroke:ink,"stroke-width":.6,opacity:.38},svg);
    const guides=sv("g",{fill:"none",stroke:ink,"stroke-width":.45,opacity:.22},svg);
    for(let n=0;n<11;n++){
      const d=23+n*17;
      sv("path",{d:"M"+d+" 45v241 M17 "+(42+n*24)+"h186"},guides);
    }
    const g=sv("g",{fill:"none",stroke:ink,"stroke-width":.95},svg);
    const path=(d,j)=>sv("path",{d,opacity:j%5===0?.95:.63,"stroke-width":j%5===0?1.35:.8},g);
    const ellipse=(cx,cy,rx,ry,angle,j)=>sv("ellipse",{cx,cy,rx,ry,transform:"rotate("+angle+" "+cx+" "+cy+")",opacity:j%4===0?.93:.62},g);
    switch(i%7){
      case 0:
        for(let j=0;j<21;j++)path("M18 "+(78+j*7)+" Q62 "+(24+j*12+phase)+" 109 "+(120+j*5)+" T202 "+(87+j*7),j);
        break;
      case 1:
        for(let j=0;j<23;j++)ellipse(110+(j-11)*.87,164,9+j*3,98-j*.8,-34+j*(.9+phase*.06),j);
        break;
      case 2:
        for(let j=0;j<18;j++)path("M"+(25+j*4)+" 242l25 "+(-125+j*2)+" "+(38+j*2)+" "+(-42+phase)+" 47 "+(50+j*1.1)+" "+(-34-j*2)+" 95Z",j);
        break;
      case 3:
        for(let j=0;j<20;j++)path("M"+(25+j*3.1)+" 249V"+(102+j*2)+"l"+(82-j*3)+" "+(-58+j*1.5)+" "+(85-j*3.2)+" "+(58-j*1.1)+"v"+(147-j*4.2),j);
        break;
      case 4:
        for(let j=0;j<24;j++)path("M"+(20+j*3.1)+" 262 Q"+(53+j*6.9)+" "+(23+j*.5+phase)+" "+(194-j*.8)+" "+(102+j*5),j);
        break;
      case 5:
        for(let j=0;j<21;j++){
          const r=13+j*3.3;ellipse(111,157,r,r,-20,j);
          if(j%3===0)path("M110 157 L"+(110+Math.cos(j*.46)*r)+" "+(157+Math.sin(j*.46)*r)+" l"+(16-j*.6)+" 12",j);
        }
        break;
      default:
        for(let j=0;j<19;j++)ellipse(49+j*6.65,137+j*2.7,11+j*.75,63-j*1.45,-23+j*2.1,j);
    }
    sv("path",{d:"M23 52h12m-6-6v12m155 218h12m-6-6v12M23 291h174",stroke:ink,"stroke-width":.6,"stroke-dasharray":"2 4",opacity:.54},svg);
    return svg;
  }
  const triggers=new WeakMap();
  function open(d){triggers.set(d,document.activeElement);d.showModal();document.documentElement.style.overflow="hidden";d.scrollTop=0;}
  document.querySelectorAll("dialog").forEach(d=>{d.querySelector(".dismiss").addEventListener("click",()=>d.close());d.addEventListener("close",()=>{document.documentElement.style.overflow="";const b=triggers.get(d);if(b?.isConnected)b.focus({preventScroll:true});else (shelf?$("tab-shelf"):$("tab-all")).focus({preventScroll:true});});});
  function setShelf(value){shelf=value;explorer?.onShelf(value);$("tab-all").setAttribute("aria-pressed",String(!shelf));$("tab-shelf").setAttribute("aria-pressed",String(shelf));render();}
  function reset(){for(const id of ["query","genre"])$(id).value="";$("sort").value="curated";render();}
  function render(){const q=norm($("query").value.trim()),genre=$("genre").value,sort=$("sort").value,recs=state.records;let rows=all().filter(b=>(shelf?!!recs[b.id]||accountEditions.has(b.id)||accountBooks.has(b.id):!b.custom&&!b.catalog)&&(!genre||b.genre===genre)&&(!q||norm([b.title,b.author,b.themes,b.genre,b.year].join(" ")).includes(q)));
    if(sort==="az")rows.sort((a,b)=>a.title.localeCompare(b.title,"ru"));if(sort==="recent"||sort==="early")rows.sort((a,b)=>a.year==null?Number(b.year!=null):b.year==null?-1:(sort==="recent"?b.year-a.year:a.year-b.year));
    $("grid").replaceChildren();$("shelf-n").textContent=String(new Set([...Object.keys(recs),...accountBooks.keys(),...accountEditions.keys()]).size);$("count").textContent="ЗАПИСЕЙ: "+String(rows.length).padStart(2,"0");$("local-notice").hidden=!shelf&&state.ok;$("local-notice").textContent=state.ok?"Личные заметки и оценки формуляра хранятся в этом браузере. Отметки чтения в аккаунте доступны и на других устройствах.":"Локальное хранилище недоступно. Каталог работает; сохранить запись сейчас не получится.";
    if(!rows.length){const p=el("div","empty");const filtering=Boolean(q||genre);p.append(el("strong","",filtering?"Совпадений нет":shelf?"Формуляр пока пуст":"Опись пуста"),el("p","",filtering?"Попробуй другой запрос или сбрось фильтры.":"Открой книгу в каталоге и оставь первую читательскую отметку."));const b=el("button","outline",filtering?"Сбросить фильтры":"Открыть каталог");b.type="button";b.onclick=()=>filtering?reset():setShelf(false);p.append(b);$("grid").append(p);return;}
    rows.forEach(b=>{
      const card=el("button","book");
      card.type="button";card.setAttribute("aria-label","Открыть: "+b.title);
      const poster=el("span","book-poster cinema-frame");poster.setAttribute("aria-hidden","true");
      const selected=editionToken===accountToken()?accountEditions.get(b.id)?.edition:null;archiveEditionCover.art(poster,b.id,b.title,true,selected);
      coverOverlay(poster,b.id,selected,()=>poster.isConnected);
      const caption=el("span","book-caption"), f=el("span","book-bot"), arrow=el("span","","↗");
      arrow.setAttribute("aria-hidden","true");
      f.append(el("span","",recs[b.id]?statuses[recs[b.id].status]:b.genre),arrow);
      caption.append(el("strong","book-title",b.title),el("span","book-author",b.author),f);
      card.append(poster,caption);card.onclick=()=>show(b);$("grid").append(card);
    });
  }
  // Touch does not reliably generate CSS :active in mobile browsers. Color the
  // poster on actual contact, keep native scrolling/clicks, and never require a
  // second tap to open the dossier.
  let touchPoster=null,touchPointer=null;
  function releasePoster(){touchPoster?.classList.remove("touch-color");touchPoster=null;touchPointer=null;}
  $("catalog").addEventListener("pointerdown",e=>{
    if(!e.isPrimary||!(e.pointerType==="touch"||e.pointerType==="pen"))return;
    releasePoster();touchPoster=e.target.closest(".book");touchPointer=e.pointerId;touchPoster?.classList.add("touch-color");
  },{passive:true});
  for(const name of ["pointerup","pointercancel"])window.addEventListener(name,e=>{if(e.pointerId===touchPointer)releasePoster();},{capture:true,passive:true});
  window.addEventListener("blur",releasePoster);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)releasePoster();});
  // Account circulation is deliberately separate from both the local notes and public reviews.
  const readingButtons=[...$("lending-options").querySelectorAll("[data-reading-state]")];
  const labelFor=s=>statuses[s]||"Без отметки";
  let slip=null,linkRun=0;
  const saves=new Set();
  function accountToken(){try{return localStorage.getItem("rated_token")||null;}catch{return null;}}
  async function shelfAPI(token,id,payload,suffix=""){
    const headers={Accept:"application/json",Authorization:"Bearer "+token};
    if(payload)headers["Content-Type"]="application/json";
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch("/api/bookshelf"+(id?"/"+encodeURIComponent(id):"")+suffix,{
        method:payload?"PUT":"GET",headers,cache:"no-store",redirect:"error",credentials:"same-origin",
        ...(payload?{body:JSON.stringify(payload)}:{}),signal:controller.signal
      });
      if(!response.ok){
        const error=new Error("shelf");error.status=response.status;
        if(response.status===400){const detail=await response.json().catch(()=>null);error.hint=trim(detail?.error,220);}
        throw error;
      }
      const page=await response.json();
      if(!Array.isArray(page.entries)||!Number.isSafeInteger(page.revision)||page.revision<0)throw new Error("shelf format");
      return page;
    }finally{clearTimeout(timer);}
  }
  async function readAccount(token){
    // Reopening a book while its previous write is still in flight must show the committed state.
    await Promise.allSettled([...saves].filter(x=>x.token===token).map(x=>x.promise));
    return shelfAPI(token);
  }
  function installEditions(page,token){
    if(token!==accountToken())return;
    const next=new Map((Array.isArray(page.editions)?page.editions:[]).filter(e=>e&&e.bookId&&e.edition).map(e=>[e.bookId,e]));
    const nextBooks=new Map(page.entries.map(e=>[e.bookId,e]));
    const changed=editionToken!==token||JSON.stringify([...accountBooks.values()])!==JSON.stringify([...nextBooks.values()])||JSON.stringify([...accountEditions.values()])!==JSON.stringify([...next.values()]);
    ++editionRun;accountBooks=nextBooks;accountEditions=next;editionToken=token;if(changed)render();

  }
  async function refreshEditions(){
    const token=accountToken(),run=++editionRun;
    if(editionToken!==token){accountBooks.clear();accountEditions.clear();editionToken=token;render();}
    if(!token)return;
    try{const page=await readAccount(token);if(run===editionRun&&token===accountToken())installEditions(page,token);}catch{}
  }
  async function changeEdition(book,proof,showCover){
    const token=accountToken();if(!token)throw Error("Войди через киноархив, чтобы сохранить издание.");
    const page=await readAccount(token);if(token!==accountToken())throw Error("Сеанс изменился.");
    const payload={proof,showCover,revision:page.revision};
    if(book.custom){payload.title=book.title;payload.author=book.rawAuthor??book.author??"";}
    const task={token,promise:shelfAPI(token,book.id,payload,"/edition")};saves.add(task);
    try{
      const changed=await task.promise;
      if(token!==accountToken())throw Error("Сеанс изменился.");
      installEditions(changed,token);
      if(current?.id===book.id&&slip?.token===token){applySlipPage(slip,changed);paintEdition(book,true);}
      return changed;
    }catch(error){if(error.status===409){await refreshEditions();throw Error("Библиотека изменилась в другом окне. Обнови выбранное издание.");}throw Error("Сохранение не подтверждено.");}
    finally{saves.delete(task);}
  }
  async function coverOverlay(host,id,edition,live,credit=null){
    const helper=window.archivePhysicalBinding;if(!helper)return;
    try{
      const bundle=await helper.bundled?.(id,edition),local=await (credit?helper.load(id,edition):helper.preview(id,edition));
      if(!live())return;
      const image=local?.front||bundle?.front;
      if(image)helper.overlay(host,image,"front",!credit);
      if(credit&&bundle?.front&&!local?.front)archiveEditionCover.credit(credit,id,edition,bundle);
      if(credit&&local?.front){
        const note=el("small","edition-credit-by","Лицевая сторона: твоё локальное фото экземпляра. На другом устройстве оно не появится.");
        // Defer this addition until the ordinary edition credit has rendered.
        archiveEditionCover.credit(credit,id,edition,null,note);
      }
    }catch{}
  }
  let paintedEdition=null,paintedId="",paintedToken=null;
  function paintEdition(book,force=false){
    const t=accountToken(),e=editionToken===t?accountEditions.get(book.id)?.edition||null:null;
    if(!force&&paintedEdition?.key===e?.key&&paintedEdition?.showCover===e?.showCover&&paintedId===book.id&&paintedToken===t)return;
    paintedEdition=e;paintedId=book.id;paintedToken=t;
    archiveEditionCover.art($("dossier-cover"),book.id,book.title,false,e||(book.catalog?archiveBookCatalog.workCover(book):null));
    archiveEditionCover.credit($("record-edition"),book.id,e||(book.catalog?archiveBookCatalog.workCover(book):null));
    coverOverlay($("dossier-cover"),book.id,e,()=>current?.id===book.id&&accountToken()===t&&paintedEdition===e,$("record-edition"));
    const helper=window.archivePhysicalBinding;
    if(helper)helper.mountEditor($("book-binding-editor"),book.id,()=>{if(current?.id===book.id){archiveEditionCover.art($("dossier-cover"),book.id,book.title,false,e||(book.catalog?archiveBookCatalog.workCover(book):null));coverOverlay($("dossier-cover"),book.id,e,()=>current?.id===book.id&&t===accountToken()&&paintedEdition===e,$("record-edition"));render();}},e);
  }
  function editionPicker(book){
    $("book-edition-panel").open=false;
    archiveEditionSearch.mount($("book-edition-search"),{initial:[book.title,book.rawAuthor??book.author].filter(Boolean).join(" ").slice(0,180),canSave:()=>!!accountToken(),
      onChoose:async(e,proof,showCover)=>{if(current?.id!==book.id)throw Error("Карточка закрыта.");await changeEdition(book,proof,showCover);},
      onClear:()=>changeEdition(book,null,false)});
  }
  const liveSlip=c=>slip===c&&current?.id===c.book.id&&accountToken()===c.token;
  function paintSlip(c,mode,message){
    if(!liveSlip(c))return;
    c.mode=mode;
    $("lending-status").textContent=message;
    $("lending-login").hidden=mode!=="guest"&&mode!=="expired";
    $("lending-retry").hidden=mode!=="error"&&mode!=="expired";
    $("lending-options").hidden=mode!=="ready"&&mode!=="saving";
    for(const button of readingButtons){
      button.disabled=mode!=="ready";
      button.setAttribute("aria-pressed",String((c.entry?.status||"none")===button.dataset.readingState));
    }
  }
  function applySlipPage(c,page,prefix=""){
    if(!liveSlip(c))return;
    installEditions(page,c.token);c.entry=page.entries.find(e=>e.bookId===c.book.id);c.revision=page.revision;paintEdition(c.book);
    paintSlip(c,"ready",prefix+(c.entry?"В аккаунте: "+labelFor(c.entry.status)+".":"В аккаунте нет отметки об этой книге."));
  }
  function slipFailure(c,error,writing=false){
    if(!liveSlip(c))return;
    if(error.status===401||error.status===403){paintSlip(c,"expired","Сеанс завершён. Войди снова, затем обнови отметку.");return;}
    paintSlip(c,"error",writing?"Не удалось подтвердить сохранение. Обнови отметку и проверь её перед повтором.":"Не удалось загрузить отметку из аккаунта. Личный формуляр по-прежнему доступен.");
  }
  async function openSlip(book,existingPage=null,prefix=""){
    const c=slip={book,token:accountToken(),entry:null,mode:"loading"};
    $("lending-caption").textContent=book.custom?"В аккаунт уйдут только название, автор и выбранная отметка. Личные заметки и оценка формуляра не переносятся.":"Прочитанная книга займёт место на твоей 3D-полке. Ставить оценку не обязательно.";
    if(!c.token){paintSlip(c,"guest","Войди, чтобы добавить книгу в профиль. Формуляр на устройстве работает без входа.");return;}
    paintSlip(c,"loading","Открываем библиотеку…");
    try{applySlipPage(c,existingPage||await readAccount(c.token),prefix);}catch(error){slipFailure(c,error);}
  }
  async function setReadingStatus(status){
    const c=slip;
    if(!c||!liveSlip(c)||c.mode!=="ready"||(c.entry?.status||"none")===status)return;
    const payload={status,revision:c.revision};
    if(c.book.custom&&status!=="none"){
      payload.title=c.book.title;
      payload.author=c.book.rawAuthor??state.records[c.book.id]?.author??"";
    }
    paintSlip(c,"saving","Сохраняем отметку…");
    const op={token:c.token,promise:shelfAPI(c.token,c.book.id,payload)};
    saves.add(op);
    try{
      const page=await op.promise;
      if(!liveSlip(c))return;
      applySlipPage(c,page,status==="read"?"Книга на полке. ":status==="none"?"Отметка снята. ":"Сохранено. ");
    }catch(error){
      if(!liveSlip(c))return;
      if(error.status===400){paintSlip(c,"ready",error.hint||"Отметка не принята. Проверь данные книги.");return;}
      if(error.status===409){saves.delete(op);await openSlip(c.book,null,"Библиотека изменилась в другом окне. Проверь отметку. ");return;}
      slipFailure(c,error,true);
    }finally{saves.delete(op);}
  }
  for(const button of readingButtons)button.addEventListener("click",()=>setReadingStatus(button.dataset.readingState));
  $("lending-retry").onclick=()=>{if(current)openSlip(current);};
  $("go-slip").onclick=()=>goTo($("lending-slip"),$("lending-title"));
  const dossier=$("record"), publicId=/^#book=(L00[1-9]|L01[0-4]|OL[1-9]\d{0,13}W)$/;
  let paperTimer;
  function show(b, fromReader=true,accountPage=null){
    if(fromReader)linkRun++;
    $("book-link-msg").hidden=true;
    if(dossier.open&&current?.id===b.id)return;
    const rating=window.archiveBookRating,r=state.records[b.id], userUrl="#book="+b.id;
    current=b;paintedId="";paintEdition(b);editionPicker(b);openSlip(b,accountPage);
    $("record-title").textContent=b.title;
    $("record-code").textContent=b.custom?"PRIVATE / EX LIBRIS":"ARCHIVE / "+b.id;
    $("record-byline").textContent=[b.author,b.year,b.genre].filter(Boolean).join(" · ");
    $("record-copy").textContent=b.copy;$("record-links").replaceChildren();
    $("book-reports").hidden=b.custom;$("book-public-summary").hidden=b.custom;$("go-rating").hidden=b.custom;
    $("dossier-private").open=false;
    if(!b.custom){
      const src=el("a","",b.catalog?"Запись в Open Library ↗":"Книга в Project Gutenberg ↗");
      src.href=b.catalog?b.source:"https://www.gutenberg.org/ebooks/"+b.pg;src.target="_blank";src.rel="noopener noreferrer";
      const diary=el("a","","В личную хронологию →");
      diary.href="personal-wing.html#"+new URLSearchParams({kind:"book",title:b.title,ref:b.id}).toString();
      $("record-links").append(src,diary);
      if(fromReader&&location.hash!==userUrl){
        try{history.pushState({literatureDossier:true},"",userUrl);}catch{}
      }
    }
    $("status").value=r?.status||"want";$("day").value=r?.day||today();
    $("score").value=r?.score??"";$("note").value=r?.note||"";
    $("form-msg").textContent="";$("remove-box").hidden=true;$("remove").hidden=!r;
    if(!dossier.open)open(dossier);
    dossier.scrollTop=0;$("record-title").focus({preventScroll:true});
    clearTimeout(paperTimer);dossier.classList.remove("turning");
    if(fromReader&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
      dossier.classList.add("turning");
      paperTimer=setTimeout(()=>dossier.classList.remove("turning"),800);
    }
    if(b.custom)rating?.close();
    else rating?.open(b.id);
  }
  function linkedId(){
    const match=location.hash.match(publicId);
    return match?match[1]:new URL(location.href).searchParams.get("book");
  }
  function unavailableLink(message,login=false,retry=false){
    $("book-link-text").textContent=message;
    $("book-link-login").hidden=!login;$("book-link-retry").hidden=!retry;
    $("book-link-msg").hidden=false;
    $("book-link-msg").scrollIntoView({block:"center",behavior:"instant"});
  }
  async function followBook(){
    const run=++linkRun,id=linkedId();
    if(!id){$("book-link-msg").hidden=true;if(dossier.open&&!current?.custom)dossier.close();return;}
    const local=all().find(b=>b.id===id);
    if(local){show(local,false);return;}
    if(archiveBookCatalog.valid(id)){
      try{const b=await explorer.resolve(id);if(run!==linkRun)return;if(!b){unavailableLink("Такой карточки нет в мировом каталоге.");return;}show(b,false);}
      catch(e){if(run===linkRun)unavailableLink(e.status===404?"Произведение не найдено в мировом каталоге.":"Не удалось открыть карточку из мирового каталога.",false,e.status!==404);}
      return;
    }
    if(!/^U[0-9a-z-]{1,63}$/.test(id)){unavailableLink("Такой карточки нет в описи.");return;}
    const token=accountToken();
    if(!token){unavailableLink("Войди в свой аккаунт, чтобы открыть личную книгу.",true);return;}
    try{
      const page=await readAccount(token);
      if(run!==linkRun||token!==accountToken())return;
      installEditions(page,token);const item=page.entries.find(e=>e.bookId===id)||accountEditions.get(id);
      if(!item){unavailableLink("Этой книги нет в твоей библиотеке. Возможно, отметка уже снята.");return;}
      show({id,title:item.title,author:item.author||"Автор не указан",rawAuthor:item.author||"",i:14,year:null,genre:"Своя книга",custom:true,remote:true,themes:"",copy:"Экземпляр твоей библиотеки. Здесь можно изменить отметку чтения или завести отдельный формуляр в этом браузере."},false,page);
    }catch(e){if(run!==linkRun||token!==accountToken())return;const expired=e.status===401||e.status===403;unavailableLink(expired?"Войди снова, чтобы открыть личную книгу.":"Не удалось загрузить книгу из аккаунта.",expired,true);}
  }
  $("book-link-retry").onclick=followBook;

  dossier.addEventListener("close",()=>{
    if(dossier.open)return;
    const closedId=current?.id,needsClear=Boolean(closedId&&linkedId()===closedId);
    slip=null;paintedId="";$("book-binding-editor").replaceChildren();$("book-edition-search").replaceChildren();
    current=null;window.archiveBookRating?.close();clearTimeout(paperTimer);dossier.classList.remove("turning");
    if(needsClear){
      try{
        if(history.state?.literatureDossier)history.back();
        else {
          const url=new URL(location.href);
          if(url.searchParams.get("book")===closedId)url.searchParams.delete("book");
          if(url.hash==="#book="+closedId)url.hash="";
          history.replaceState(null,"",url);
        }
      }catch{}
    }
  });
  function goTo(section,heading){
    section.scrollIntoView({block:"start"});if(heading.tagName!=="SUMMARY")heading.tabIndex=-1;heading.focus({preventScroll:true});
  }
  $("go-private").onclick=()=>{$("dossier-private").open=true;goTo($("dossier-private"),$("private-summary"));};
  $("go-rating").onclick=()=>{const h=$("book-rating-mount").querySelector("h3");if(h)goTo($("book-rating-mount"),h);};
  window.addEventListener("hashchange",followBook);
  $("reading").addEventListener("submit",e=>{e.preventDefault();if(!current)return;const b=current, day=$("day").value,score=$("score").value===""?null:Number($("score").value);if(!validDay(day))return;const r={status:$("status").value,day,score,note:$("note").value.trim()};if(b.catalog)Object.assign(r,{catalog:true,title:b.title,author:b.rawAuthor||"",coverId:b.coverId,year:b.year});if(b.custom)Object.assign(r,{custom:true,title:b.title,author:b.rawAuthor??state.records[b.id]?.author??""});if(!change(records=>{records[b.id]=r;})){$("form-msg").textContent=unavailable;return;}render();$("remove").hidden=false;$("remove-box").hidden=true;$("form-msg").textContent="Сохранено в этом браузере.";$("form-msg").scrollIntoView({block:"nearest"});});
  $("remove").onclick=()=>{$("remove-box").hidden=false;$("remove-no").focus();};$("remove-no").onclick=()=>{$("remove-box").hidden=true;$("remove").focus();};$("remove-yes").onclick=()=>{if(!current)return;if(!change(rs=>{delete rs[current.id];})){$("form-msg").textContent=unavailable;return;}render();$("record").close();};
  $("new-book").onclick=()=>{$("custom-form").reset();$("own-msg").textContent="";open($("custom"));$("own-title").focus();};
  $("custom-form").addEventListener("submit",e=>{e.preventDefault();const title=trim($("own-title").value,160),author=trim($("own-author").value,120);if(!title){$("own-msg").textContent="Введи название книги.";$("own-title").focus();return;}
    const r={title,author,custom:true,status:$("own-status").value,day:today(),note:"",score:null};
    let id="U"+Date.now().toString(36);if(!change(rs=>{while(Object.hasOwn(rs,id))id+="-1";rs[id]=r;})){$("own-msg").textContent=unavailable;return;}
    $("custom").close();reset();setShelf(true);$("catalog").scrollIntoView();
    // Opening the newly created card still makes no account change until a status is explicitly chosen.
    requestAnimationFrame(()=>{const b=all().find(x=>x.id===id);if(b&&!dossier.open)show(b);});});
  [...new Set(books.map(b=>b.genre)),"Своя книга"].sort((a,b)=>a.localeCompare(b,"ru")).forEach(k=>{const o=el("option","",k);o.value=k;$("genre").append(o);});
  $("tab-all").onclick=()=>{reset();setShelf(false);};$("tab-shelf").onclick=()=>{reset();setShelf(true);};$("sort").onchange=render;$("genre").onchange=render;$("featured").onclick=()=>show(books[0]);
  // These are reading invitations, not ratings or simulated visitor activity.
  const routes=[
    {name:"Двойники",n:"I",q:"Кого мы видим в отражении?",books:["L013","L014","L002"]},
    {name:"Дома",n:"II",q:"Когда дом перестаёт быть своим?",books:["L009","L010","L004"]},
    {name:"Улики",n:"III",q:"Кому можно верить в этой истории?",books:["L006","L008","L011"]}
  ];
  function renderRoute(i,announce=false){
    const tour=routes[i],items=tour.books.map(id=>books.find(b=>b.id===id)),leaf=$("spread-art");
    leaf.replaceChildren(mark(items[0].i),el("span","folio-num",tour.n),el("span","folio-cap","EX LIBRIS   /   "+tour.name.toLocaleUpperCase("ru")));
    $("route-suptitle").textContent="РАЗВОРОТ "+tour.n+"  /  03 КНИГИ";
    $("route-question").textContent=tour.q;
    $("route-books").replaceChildren(...items.map((b,j)=>{const a=el("button","route-book");a.type="button";const title=el("span","route-name");
      title.append(el("strong","",b.title),el("small","",b.author+" · "+b.year));
      a.append(el("span","route-no","0"+(j+1)),title,el("span","route-arr","↗︎"));
      a.addEventListener("click",()=>show(b));return a;}));
    document.querySelectorAll("[data-reading-route]").forEach((b,j)=>b.setAttribute("aria-pressed",String(j===i)));
    if(announce)$("route-change").textContent=tour.name+". "+tour.q+" "+items.map(b=>b.title).join("; ")+".";
  }
  document.querySelectorAll("[data-reading-route]").forEach(b=>b.addEventListener("click",()=>renderRoute(Number(b.dataset.readingRoute),true)));
  renderRoute(0);
  function accountChanged(){
    if(editionToken!==accountToken()){accountBooks.clear();accountEditions.clear();editionToken=accountToken();render();refreshEditions();if(current&&!current.remote){paintEdition(current,true);editionPicker(current);}}
    if(current&&slip?.token!==accountToken()){
      if(current.remote){dossier.close();return;}
      openSlip(current);
    }else if(!current&&!$("book-link-msg").hidden)followBook();
  }
  window.addEventListener("storage",e=>{if(e.key===key||e.key===null){state=load();render();}
    if(e.key==="rated_token"||e.key===null)accountChanged();
  });
  window.addEventListener("focus",accountChanged);
  window.addEventListener("pageshow",e=>{if(e.persisted){accountChanged();if(current&&!current.remote)openSlip(current);else if(current?.remote)location.reload();}});
  archiveEditionSearch.mount($("global-edition-search"),{canSave:()=>!!accountToken(),onChoose:async(e,proof,showCover)=>{
    const existing=[...accountEditions.values()].find(x=>x.edition?.key===e.key&&x.bookId.startsWith("U"));
    const book=existing?accountBook(existing):accountBook({bookId:"U"+crypto.randomUUID().toLowerCase(),title:e.title,author:e.author||""});
    const page=await changeEdition(book,proof,showCover);
    if(!current){reset();setShelf(true);show(book,true,page);}
  }});
  explorer=archiveBookCatalog.mount({show,localSearch:render,localReset:reset,localMatches:q=>{const words=norm(q).split(/\s+/).filter(Boolean);return books.filter(b=>words.every(w=>norm([b.title,b.author,b.themes].join(" ")).includes(w)));},isShelf:()=>shelf});
  whale();render();refreshEditions();explorer.fromUrl();followBook();
})();
