'use strict';

// These are the ten public exhibit IDs used by the existing signed album reviews.
// Neither a listening mark nor shelf order changes a review. The collection stores
// no artwork, audio, title overrides, journals, scores or third-party account data.
const releases = new Map([
  ['kiasmos','Kiasmos','Kiasmos'], ['pastel-blues','Nina Simone','Pastel Blues'],
  ['in-rainbows','Radiohead','In Rainbows'], ['donuts','J Dilla','Donuts'],
  ['esja','Hania Rani','Esja'], ['black-sands','Bonobo','Black Sands'],
  ['shadow-work','Mammal Hands','Shadow Work'], ['crush','Floating Points','Crush'],
  ['every-day','The Cinematic Orchestra','Every Day'],
  ['art-automation','Portico Quartet','Art in the Age of Automation']
].map(([id,artist,title])=>[id,{artist,title}]));
const musicTitles = new Map(Array.from(releases, ([id,{title}])=>[id,title]));
const statuses = ['want','listening','listened'];
const onShelf = e=>e.status==='listened';
const max = releases.size;
const validRevision = n=>Number.isSafeInteger(n) && n>=0 && n<Number.MAX_SAFE_INTEGER;
const problem = (code,message,revision)=>Object.assign(new Error(message), {client:true,code,revision});
const conflict = rev=>problem(409,'Фонотека изменилась в другом окне. Обновите коллекцию и повторите действие.',rev);
const exactFields = (b,fields)=>b && typeof b==='object' && !Array.isArray(b) && Object.keys(b).length===fields.length &&
  fields.every(key=>Object.hasOwn(b,key));

// Nested field is excluded from all normal account/profile queries and automatically
// removed with its owner. No collection document or migration is needed for old users.
function privateVinylField(mongoose) {
  const entry = new mongoose.Schema({
    albumId:{type:String,enum:[...releases.keys()],required:true},
    status:{type:String,enum:statuses,required:true}, listenedAt:{type:Date,default:null}
  },{_id:false});
  return {type:new mongoose.Schema({
    revision:{type:Number,required:true,min:0}, entries:{type:[entry],default:undefined}
  },{_id:false}), default:undefined, select:false};
}
function mark(entries,albumId,status) {
  const old=entries.find(e=>e.albumId===albumId);
  if(status==='none') return old ? entries.filter(e=>e.albumId!==albumId) : null;
  if(old?.status===status) return null;
  if(!old && entries.length>=max) throw problem(400,'Достигнут предел пластинок каталога.');
  return [...entries.filter(e=>e.albumId!==albumId),{albumId,status,listenedAt:status==='listened' ? new Date() : null}];
}
function reorder(entries,ids) {
  const items = new Map(entries.filter(onShelf).map(e=>[e.albumId,e]));
  if(ids.length!==items.size || ids.some(id=>!items.has(id)))
    throw problem(400,'Передайте все прослушанные пластинки без повторов.');
  if([...items.keys()].every((id,i)=>id===ids[i])) return null;
  return [...ids.map(id=>items.get(id)),...entries.filter(e=>!onShelf(e))];
}
function installVinylCollection(app,{auth,User,Review}) {
  const denied=()=>problem(401,'Войдите в свой аккаунт.');
  async function load(id) {
    const row=await User.findOne({_id:id},{vinylCollection:1}).lean();
    if(!row) throw denied();
    return row.vinylCollection || {revision:0,entries:[]};
  }
  async function update(id,expected,edit) {
    const current=await load(id);
    if(expected!==current.revision)throw conflict(current.revision);
    const entries=edit(current.entries);
    if(entries===null)return current; // no change, no extra revision
    const next={revision:current.revision+1,entries};
    const query=expected===0 ? {_id:id,$or:[{'vinylCollection.revision':0},{vinylCollection:{$exists:false}}]} :
      {_id:id,'vinylCollection.revision':expected};
    // Never upsert. If the owner was removed, do not resurrect their collection.
    const result=await User.updateOne(query,{$set:{vinylCollection:next}},{runValidators:true});
    if(result.matchedCount!==1)throw conflict((await load(id)).revision);
    return next;
  }
  async function display(userId,state) {
    const ordered=[...state.entries.filter(onShelf),...state.entries.filter(e=>!onShelf(e))];
    const ratings=ordered.length ? await Review.find({userId,mediaType:'music',exhibitId:{$in:ordered.map(e=>e.albumId)},
      signatureData:{$type:'string',$ne:''}},{exhibitId:1,totalScore:1,_id:0}).lean() : [];
    const scores=new Map(ratings.filter(r=>Number.isFinite(r.totalScore)&&r.totalScore>=0&&r.totalScore<=110)
      .map(r=>[r.exhibitId,r.totalScore]));
    return {revision:state.revision,entries:ordered.map((e,i)=>({
      albumId:e.albumId,...releases.get(e.albumId),status:e.status,listenedAt:onShelf(e)?e.listenedAt:null,
      position:onShelf(e)?i:-1,score:scores.get(e.albumId)??null
    }))};
  }
  const route=fn=>async(req,res)=>{
    try{
      const id=req.user?.id;
      if(typeof id!=='string'||!/^[a-f0-9]{24}$/i.test(id))throw denied();
      res.json(await display(id,await fn(req,id)));
    }catch(e){
      if(!e.client)return res.status(503).json({error:'Фонотека временно недоступна. Попробуйте позже.'});
      res.status(e.code).json(e.revision===undefined?{error:e.message}:{error:e.message,revision:e.revision});
    }
  };
  const path='/api/vinyl-collection';
  app.get(path,auth,route((req,id)=>load(id)));
  app.put(path+'/order',auth,route((req,id)=>{
    const b=req.body;
    if(!exactFields(b,['revision','ids'])||!validRevision(b.revision)||!Array.isArray(b.ids)||b.ids.length>max||
      !b.ids.every(k=>releases.has(k))||new Set(b.ids).size!==b.ids.length)
      throw problem(400,'Нужны версия коллекции и список пластинок без повторов.');
    return update(id,b.revision,entries=>reorder(entries,b.ids));
  }));
  app.put(path+'/:albumId',auth,route((req,id)=>{
    const {albumId}=req.params,b=req.body;
    if(!releases.has(albumId))throw problem(404,'Пластинка не найдена в каталоге.');
    if(!exactFields(b,['status','revision'])||!validRevision(b.revision)||!(b.status==='none'||statuses.includes(b.status)))
      throw problem(400,'Укажите статус прослушивания и версию коллекции.');
    return update(id,b.revision,entries=>mark(entries,albumId,b.status));
  }));
}
module.exports={installVinylCollection,privateVinylField,musicTitles};
