'use strict';

// The same catalogue supplies exhibit reviews and the private shelf. Private titles never
// become public exhibits. IDs and author credits match the published Literature catalogue.
const {bookId:externalBook}=require('./discovery-catalog.cjs');
const {selection}=require('./book-editions.cjs');
const catalogue = new Map([
  ['L001','Моби Дик, или Белый Кит','Герман Мелвилл'], ['L002','Франкенштейн','Мэри Шелли'],
  ['L003','Гордость и предубеждение','Джейн Остин'], ['L004','Превращение','Франц Кафка'],
  ['L005','Алиса в Стране чудес','Льюис Кэрролл'], ['L006','Приключения Шерлока Холмса','Артур Конан Дойл'],
  ['L007','Машина времени','Герберт Уэллс'], ['L008','Дракула','Брэм Стокер'],
  ['L009','Джейн Эйр','Шарлотта Бронте'], ['L010','Грозовой перевал','Эмили Бронте'],
  ['L011','Преступление и наказание','Фёдор Достоевский'], ['L012','Анна Каренина','Лев Толстой'],
  ['L013','Портрет Дориана Грея','Оскар Уайльд'], ['L014','Странная история доктора Джекила и мистера Хайда','Роберт Льюис Стивенсон']
].map(([id,title,author]) => [id, {title,author}]));
const bookTitles = new Map(Array.from(catalogue, ([id, book]) => [id, book.title]));
const MAX_ENTRIES = 1000;
const customId = id => typeof id === 'string' && /^U[0-9a-z-]{1,63}$/.test(id);
const validId = id => catalogue.has(id) || customId(id) || externalBook(id);
const validRevision = rev => Number.isSafeInteger(rev) && rev >= 0;
const validStatus = status => ['none','want','reading','read'].includes(status);
const read = e => e.status === 'read';
function problem(code, message, revision) { return Object.assign(new Error(message), {code, revision, client: true}); }
function fields(body, keys) {
  return body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).every(k => keys.includes(k));
}
function textField(s, max) {
  return typeof s === 'string' && s.length <= max && !/[\u0000-\u001f\u007f-\u009f]/u.test(s);
}
function mark(entries, id, body, external) {
  const old = entries.find(e => e.bookId === id);
  if (body.status === 'none') return old ? entries.filter(e => e !== old) : null;
  const e = {bookId:id, status: body.status, readAt: body.status === 'read' ? (old?.readAt || new Date()) : null};
  if (customId(id)) {
    e.title = (body.title ?? old?.title ?? '').trim();
    e.author = (body.author ?? old?.author ?? '').trim();
    if (!e.title) throw problem(400,'Укажите название своей книги.');
  }
  if(externalBook(id)){
    const info=old||external;
    if(!info?.title)throw problem(404,'Книга не найдена в каталоге.');
    Object.assign(e,{title:info.title,author:info.author||'',coverId:info.coverId||null,year:info.year||null,source:'https://openlibrary.org/works/'+id});
  }
  if (old && old.status === e.status) {
    if (e.title === old.title && e.author === old.author) return null;
    return entries.map(x => x === old ? e : x);
  }
  if (!old && entries.length >= MAX_ENTRIES) throw problem(400,`В библиотеке может быть не более ${MAX_ENTRIES} книг.`);
  // Changing a book to read appends it to the last shelf instead of moving other books.
  return [...entries.filter(x => x !== old), e];
}
function rearrange(entries, ids) {
  const byId = new Map(entries.filter(read).map(e => [e.bookId, e]));
  if (ids.length !== byId.size || ids.some(id => !byId.has(id)))
    throw problem(400,'Передайте порядок всех прочитанных книг, по одному разу.');
  if (Array.from(byId.keys()).every((id, i) => ids[i] === id)) return null;
  return [...ids.map(id => byId.get(id)), ...entries.filter(e => !read(e))];
}

function installBookshelf(app, {mongoose, auth, User, Review, discovery}) {
  const entrySchema = new mongoose.Schema({bookId:String, status:String, title:String, author:String, year:Number, coverId:Number, source:String, readAt:Date}, {_id:false});
  // One bounded document per account: both book changes and a complete rearrangement
  // are atomic on standalone MongoDB as well as a replica set. Keep empty rows for CAS.
  const Shelf = mongoose.model('PersonalBookshelf', new mongoose.Schema({
    _id: mongoose.Schema.Types.ObjectId, revision: Number, entries: [entrySchema],
    editions:[new mongoose.Schema({bookId:String,title:String,author:String,edition:mongoose.Schema.Types.Mixed},{_id:false})]
  }, {versionKey:false}));
  const stateOf = async id => (await Shelf.findById(id).select('revision entries editions').lean()) || {revision:0, entries:[],editions:[]};
  const conflict = revision => problem(409,'Полка изменилась в другом окне. Обновите её и повторите действие.',revision);
  async function change(id, expected, transform, target='entries') {
    for (let i=0; i<5; i++) {
      const state = await stateOf(id);
      if (expected !== undefined && expected !== state.revision) throw conflict(state.revision);
      const items = await transform(state[target]||[], state);
      if (items === null) return state; // idempotent; no synthetic extra revision
      const revision = state.revision + 1;
      const updated={revision,entries:state.entries||[],editions:state.editions||[],[target]:items};
      if (state.revision === 0) {
        try { await Shelf.create({_id:id,...updated}); return updated; }
        catch (err) { if (err.code !== 11000) throw err; }
      } else {
        const result = await Shelf.updateOne({_id:id, revision:state.revision}, {$set:{[target]:items,revision}});
        if (result.matchedCount === 1) return updated;
      }
      // Fresh lookup validates a supplied revision or merges a single unconditional edit.
    }
    throw conflict((await stateOf(id)).revision);
  }
  async function display(userId, {entries,revision,editions=[]}) {
    const canonicalIds = entries.map(e => e.bookId).filter(id => catalogue.has(id)||externalBook(id));
    // Ratings never imply that the reader finished a book. Only use their own signed review.
    const scores = canonicalIds.length ? await Review.find({userId, mediaType:'book',
      exhibitId:{$in:canonicalIds}, signatureData:{$type:'string',$ne:''}}).select('exhibitId totalScore -_id').lean() : [];
    const byId = new Map(scores.filter(r => Number.isFinite(r.totalScore) && r.totalScore >= 0 && r.totalScore <= 110)
      .map(r => [r.exhibitId, r.totalScore]));
    const ordered = [...entries.filter(read), ...entries.filter(e => !read(e))];
    const selected=new Map(editions.map(e=>[e.bookId,e.edition]));
    return {revision,...(editions.length?{editions}:{}), entries:ordered.map((e, i) => {
      const book = catalogue.get(e.bookId) || e;
      return {...(externalBook(e.bookId)?{year:e.year||null,coverId:e.coverId||null,source:'https://openlibrary.org/works/'+e.bookId}:{}),bookId:e.bookId, title:book.title, author:book.author || '', status:e.status,
        position:read(e)? i : -1, readAt:read(e)? e.readAt : null, score:byId.get(e.bookId) ?? null,...(selected.has(e.bookId)?{edition:selected.get(e.bookId)}:{})};
    })};
  }
  const endpoint = handler => async (req, res, next) => {
    try {
      const id = req.user?.id;
      if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id) || !(await User.exists({_id:id})))
        throw problem(401,'Войдите в свой аккаунт.');
      res.json(await display(id, await handler(req, id)));
    } catch (e) {
      if (!e.client) return next(e);
      res.status(e.code).json(e.revision === undefined? {error:e.message} : {error:e.message,revision:e.revision});
    }
  };
  app.get('/api/bookshelf', auth, endpoint((req, id) => stateOf(id)));
  // Register before the parameterised status route.
  app.put('/api/bookshelf/order', auth, endpoint((req, id) => {
    const b = req.body;
    if (!fields(b,['ids','revision']) || !validRevision(b.revision) || !Array.isArray(b.ids) ||
        b.ids.length > MAX_ENTRIES || !b.ids.every(validId) || new Set(b.ids).size !== b.ids.length)
      throw problem(400,'Нужны версия полки и список книг без повторов.');
    return change(id,b.revision,entries => rearrange(entries,b.ids));
  }));
  // Edition selection does not imply a reading mark and does not change order.
  app.put('/api/bookshelf/:bookId/edition',auth,endpoint((req,id)=>{
    const bookId=req.params.bookId,b=req.body;
    if(!validId(bookId))throw problem(404,'Книга не найдена.');
    if(!fields(b,['proof','showCover','revision','title','author'])||!validRevision(b.revision)||
       (b.title!==undefined&&!textField(b.title,160))||(b.author!==undefined&&!textField(b.author,120)))
      throw problem(400,'Некорректные данные издания.');
    const chosen=b.proof===null?null:selection(b.proof,b.showCover);
    if(b.proof!==null&&!chosen)throw problem(400,'Найди издание и подтверди его выбор.');
    return change(id,b.revision,(records,state)=>{
      const old=records.find(e=>e.bookId===bookId);
      if(!chosen)return old?records.filter(e=>e!==old):null;
      const previous=state.entries.find(e=>e.bookId===bookId);
      const book=catalogue.get(bookId)||previous||old||{title:b.title||chosen.title,author:b.author||chosen.author};
      const next={bookId,title:book.title,author:book.author||'',edition:chosen};
      if(old&&JSON.stringify(old)===JSON.stringify(next))return null;
      if(!old&&records.length>=MAX_ENTRIES)throw problem(400,'Достигнут предел сохранённых изданий.');
      return [...records.filter(e=>e!==old),next];
    },'editions');
  }));
  app.put('/api/bookshelf/:bookId', auth, endpoint((req, id) => {
    const bookId = req.params.bookId, b = req.body;
    if (!validId(bookId)) throw problem(404,'Книга не найдена.');
    if (!fields(b,['status','title','author','revision']) || !validStatus(b.status) ||
      (b.revision !== undefined && !validRevision(b.revision)) ||
      (b.title !== undefined && !textField(b.title,160)) || (b.author !== undefined && !textField(b.author,120)))
      throw problem(400,'Укажите статус чтения и корректные данные книги.');
    return change(id,b.revision,async entries => {
      // Render, reordering and removal never call a third party about a private shelf.
      const meta=externalBook(bookId)&&b.status!=='none'&&!entries.some(e=>e.bookId===bookId)
        ? await discovery.get('books',bookId) : null;
      return mark(entries,bookId,b,meta);
    });
  }));
}
module.exports = {installBookshelf, bookTitles};
