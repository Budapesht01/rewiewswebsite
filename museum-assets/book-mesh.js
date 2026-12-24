/* EX LIBRIS · miniature bindery. One indexed volume in hand, no WebGL library,
   network service, remote font or reader identifier. Positions are in book-heights.
   Only supplied, edition-matched faces become photographs. Blank faces are material. */
(() => {
'use strict';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), tau=Math.PI*2;
const faceList=['front','spine','back','fore','head','tail'];
const recycled=[]; // At most two GPU contexts for overlapping pickup / return. Never retain their textures.
const VS=`
attribute vec3 p,n; attribute vec2 uv;
uniform vec3 angles; uniform vec2 projection; uniform float hinge,hingeX,hingeZ;
varying vec3 N,P; varying vec2 U;
vec3 yturn(vec3 a,float t){return vec3(a.x*cos(t)+a.z*sin(t),a.y,-a.x*sin(t)+a.z*cos(t));}
vec3 joint(vec3 a){return yturn(a,-hinge);}
vec3 spin(vec3 a){
 a=yturn(a,angles.y);
 a=vec3(a.x,a.y*cos(angles.x)-a.z*sin(angles.x),a.y*sin(angles.x)+a.z*cos(angles.x));
 return vec3(a.x*cos(angles.z)-a.y*sin(angles.z),a.x*sin(angles.z)+a.y*cos(angles.z),a.z);
}
void main(){vec3 pivot=vec3(hingeX,0.,hingeZ);
 P=spin(joint(p-pivot)+pivot); N=spin(joint(n)); U=uv;
 float z=3.8-P.z;gl_Position=vec4(P.xy*projection,(z-1.6)*1.45-2.0,z);
}`;
const FS=`
precision mediump float;
varying vec3 N,P; varying vec2 U;
uniform sampler2D image;uniform vec3 cloth; uniform float mat,painted,detail,softCover,edgeFace;
void main(){
 vec3 n=normalize(N), l=normalize(vec3(-.44,.68,1.3)),v=normalize(vec3(0.,0.,3.8)-P);
 float nl=max(dot(n,l),0.),rim=pow(1.-max(dot(n,v),0.),2.);
 vec3 base=cloth;float gloss=.075;
 if(mat>1.5&&mat<2.5){ // the six exposed edges show paper, not a second cover print
    float cuts=sin(U.x*detail)*.033+sin(U.x*detail*.43+1.6)*.021;
    base=vec3(.90+cuts,.848+cuts,.72+cuts);gloss=.015;
 } else if(mat>2.5&&mat<3.5){base=vec3(.80,.75,.61);gloss=.017;}
 else if(mat>3.5){base=mix(cloth,vec3(.52,.38,.20),.55);gloss=.12;}
 else {float weave=sin(U.x*220.)*sin(U.y*310.)*.012; base+=vec3(weave);}
 if(painted>.5){base=texture2D(image,clamp(edgeFace>1.5?vec2(U.y,U.x):edgeFace>.5?vec2(U.y,1.-U.x):U,0.,1.)).rgb;gloss=.045+.033*softCover;}
 vec3 halfV=normalize(l+v);float spec=pow(max(dot(n,halfV),0.),36.)*gloss;
 float bounce=.105*max(dot(n,normalize(vec3(.86,-.25,-.28))),0.);
 gl_FragColor=vec4(base*(.54+.46*nl+bounce)+vec3(.99,.88,.72)*(spec+rim*.025),1.);
}`;
// grid() derives normals independently per patch. Tiny boards have true thickness,
// rounded outer corners and a working hinge. The pageblock is inset behind the boards.
function build(width,depth,soft){
 const verts=[],parts=[],idx=[];const b=soft?.0028:.009, pin=-width/2+.022;
 function grid(key,material,hinged,nu,nv,fn,normal){
  const first=verts.length/8,offset=idx.length;
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
   const u=i/nu,v=j/nv,pt=fn(u,v),eps=.00015;
   const pu=fn(Math.min(1,u+eps),v),mu=fn(Math.max(0,u-eps),v),pv=fn(u,Math.min(1,v+eps)),mv=fn(u,Math.max(0,v-eps)),a=pu.map((x,k)=>x-mu[k]),c=pv.map((x,k)=>x-mv[k]);
   let nn=[a[1]*c[2]-a[2]*c[1],a[2]*c[0]-a[0]*c[2],a[0]*c[1]-a[1]*c[0]],nom=normal(u,v);
   if(nn.reduce((s,x,k)=>s+x*nom[k],0)<0)nn=nn.map(x=>-x);
   const length=Math.hypot(...nn);nn=length>1e-14?nn.map(x=>x/length):nom;
   verts.push(...pt,...nn,u,v);
  }
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){let a=first+j*(nu+1)+i;idx.push(a,a+1,a+nu+1,a+1,a+nu+2,a+nu+1)}
  parts.push({key,material,hinged,count:idx.length-offset,offset:offset*2});
 }
 const up=()=>[0,1,0],down=()=>[0,-1,0],front=()=>[0,0,1],back=()=>[0,0,-1],right=()=>[1,0,0],left=()=>[-1,0,0];
 const x0=-width/2+.005,x1=width/2,r=soft?.008:.015,z=depth/2;
 function trim(x){const t=Math.min((x-x0)/r,(x1-x)/r);return r*(1-Math.sqrt(Math.max(0,1-(1-clamp(t,0,1))**2)))}
 // Columns distributed non-uniformly to resolve cover corners and the cloth joint.
 const xs=[x0,x0+r*.13,x0+r*.4,x0+r,pin,pin+.006,pin+.012,pin+.023,x1-r,x1-r*.4,x1-r*.13,x1].filter((v,i,a)=>v>=x0&&v<=x1).sort((a,b)=>a-b);
 function at(t){const f=clamp(t,0,1)*(xs.length-1),i=Math.min(xs.length-2,Math.floor(f));return xs[i]+(xs[i+1]-xs[i])*(f-i)}
 function boardZ(x,sg){const groove=soft?0:.0045*Math.exp(-((x-pin-.007)**2)/.000052);return sg*(z-groove)}
 for(const sg of [1,-1]){
  const outer=sg>0?'front':'back',hinge=sg>0;
  // override U with actual position: the dense joint samples must not distort cover art.
  const start=verts.length/8;
  grid(outer,0,hinge,xs.length-1,2,(u,v)=>{const x=at(sg>0?u:1-u);return[x,(.5-trim(x))*(1-2*v),boardZ(x,sg)]},sg>0?front:back);
  for(let i=start;i<verts.length/8;i++){const u=(verts[i*8]-x0)/(x1-x0);verts[i*8+6]=sg>0?u:1-u}
  const lining=verts.length/8;
  grid(hinge?'endpaper':null,3,hinge,xs.length-1,1,(u,v)=>{const x=at(u);return[x,(.5-trim(x))*(1-2*v),boardZ(x,sg)-sg*b]},sg>0?back:front);
  if(hinge)for(let i=lining;i<verts.length/8;i++)verts[i*8+6]=1-(verts[i*8]-x0)/(x1-x0);
  for(const yy of [-1,1])grid(null,1,hinge,xs.length-1,1,(u,v)=>{const x=at(u);return[x,yy*(.5-trim(x)),boardZ(x,sg)-sg*v*b]},yy>0?up:down);
  for(const xx of [x0,x1])grid(null,1,hinge,1,1,(u,v)=>[xx,(.5-trim(xx))*(1-2*v),boardZ(xx,sg)-sg*u*b],xx===x0?left:right);
 }
 const py=.5-(soft?.0035:.011),pz=z-b-.001,p0=x0+.006,p1=x1-(soft?.0035:.011);
 const foreX=u=>p1-.006*Math.sin(Math.PI*u);
 grid('titleLeaf',3,false,1,1,(u,v)=>[p0+(p1-p0)*u,py*(1-2*v),pz],front);
 grid(null,3,false,1,1,(u,v)=>[p0+(p1-p0)*u,py*(1-2*v),-pz],back);
 grid('fore',2,false,12,1,(u,v)=>[foreX(u),py*(1-2*v),pz*(1-2*u)],right);
 for(const yy of [-1,1])grid(yy>0?'head':'tail',2,false,12,1,(u,v)=>[p0+(foreX(u)-p0)*v,yy*py,pz*(1-2*u)],yy>0?up:down);
 // UV on head & tail photos respects top-down camera orientation; neutral
 // materials use the depth axis to show distinct leaves.
 for(const part of parts.filter(p=>p.key==='head'||p.key==='tail'))part.top=true;
 const arc=(u,v)=>{const a=(u-.5)*Math.PI;return [-width/2+.007-(soft?.009:Math.min(.045,depth*.23))*Math.cos(a),(.5-.002)*(1-2*v),z*Math.sin(a)]};
 grid('spine',0,false,24,1,arc,(u)=>[-Math.cos((u-.5)*Math.PI),0,Math.sin((u-.5)*Math.PI)]);
 for(const yy of [-1,1]){
  grid(null,1,false,24,1,(u,v)=>{const q=arc(u,0);return[q[0]*(1-v)+(x0+.003)*v,yy*.498,q[2]]},yy>0?up:down);
  if(!soft)grid(null,4,false,12,1,(u,v)=>[p0+.003+v*.013,yy*(py+.0014),pz*(1-2*u)],yy>0?up:down);
 }
 return {vertices:new Float32Array(verts),indices:new Uint16Array(idx),parts,pin,pivotZ:z-b};
}
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(msg)}return s}
function gpu(){
 let dev;while((dev=recycled.pop()))if(!dev.gl.isContextLost())return dev;
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(!gl)return null;
 const vs=compile(gl,gl.VERTEX_SHADER,VS),fs=compile(gl,gl.FRAGMENT_SHADER,FS),prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('link');
 const a={},un={};for(const k of ['p','n','uv'])a[k]=gl.getAttribLocation(prog,k);for(const k of ['angles','projection','hinge','hingeX','hingeZ','mat','painted','cloth','detail','softCover','image','edgeFace'])un[k]=gl.getUniformLocation(prog,k);return {canvas,gl,prog,a,un};
}
function pigment(color){
 if(!/^#[a-f0-9]{6}$/i.test(color||''))return [.235,.267,.25];
 return [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
}
function pickColor(img,fallback){
 try{const c=document.createElement('canvas');c.width=c.height=20;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,20,20);const pixels=ctx.getImageData(0,0,20,20).data,bins=new Map();
  for(let y=0;y<20;y++)for(let x=0;x<20;x++){let k=(y*20+x)*4,r=pixels[k],g=pixels[k+1],b=pixels[k+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);if(hi<24||lo>228)continue;const key=(r>>5)*64+(g>>5)*8+(b>>5),w=(x<4||x>15||y<3||y>16?1.7:1)*(1+(hi-lo)/180),p=bins.get(key)||[0,0,0,0];p[0]+=w;p[1]+=w*r;p[2]+=w*g;p[3]+=w*b;bins.set(key,p)}
  const m=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];return m?m.slice(1).map(x=>clamp(x/m[0]/255*.86+.035,.07,.82)):fallback;
 }catch{return fallback}
}
function permitted(src){
 if(typeof src!=='string')return false;if(src.startsWith('data:image/jpeg;base64,'))return true;
 try{const u=new URL(src,document.baseURI);return u.origin===location.origin||(u.protocol==='https:'&&u.hostname==='covers.openlibrary.org'&&/^\/b\/id\/\d+-[LMS]\.jpg$/.test(u.pathname))}catch{return false}
}
// Right-hand front leaf; UV goes left-to-right and top-to-bottom. Render only
// when the hinge first opens. Texture stays on the page block as the cover moves.
function leafArtwork(data,ratio){
 const c=document.createElement('canvas');c.height=1024;c.width=Math.round(1024*clamp(ratio,.28,1.35));
 const g=c.getContext('2d'),W=c.width,H=c.height,margin=Math.round(W*.10),max=W-margin*2;
 const paper=g.createLinearGradient(0,0,W,0);paper.addColorStop(0,'#baab8b');paper.addColorStop(.042,'#eadfc3');paper.addColorStop(.15,'#f3ead4');paper.addColorStop(1,'#eee4c9');g.fillStyle=paper;g.fillRect(0,0,W,H);
 g.textAlign='left';g.textBaseline='top';
 // Fit by measuring each line. Keep long unbroken titles/graphemes inside the
 // type area; the accessible large-print version always has the complete text.
 function block(str,y,preferred,font,limit,height,color){
  let sz=preferred,rows=[];const words=String(str||'').trim().split(/\s+/u).filter(Boolean);
  // Shrink before splitting a natural word: a one-letter orphan on a title page
  // is far more distracting than a slightly quieter display size. Truly long
  // custom strings still break anywhere and have a full-size transcript.
  for(;sz>Math.max(20,preferred*.48);sz-=2){g.font=font.replace('{s}',sz);if(words.every(w=>g.measureText(w).width<=max))break}
  for(;sz>=14;sz-=2){g.font=font.replace('{s}',sz);rows=[];let line='';
   for(const word of words){
    const cand=line?line+' '+word:word;if(g.measureText(cand).width<=max){line=cand;continue}
    if(line){rows.push(line);line=''}
    for(const ch of Array.from(word)){if(line&&g.measureText(line+ch).width>max){rows.push(line);line=''}line+=ch}
   }if(line)rows.push(line);if(rows.length<=limit&&rows.length*sz*1.12<=height)break;
  }
  g.font=font.replace('{s}',Math.max(14,sz));g.fillStyle=color;
  rows.slice(0,limit).forEach((ln,j)=>g.fillText(ln,margin,y+j*Math.max(14,sz)*1.12,max));return y+Math.min(rows.length,limit)*Math.max(14,sz)*1.12;
 }
 function rule(y,len,width=2){g.fillStyle='#8c805e';g.fillRect(margin,y,len,width)}
 block('EX  LIBRIS',62,28,'600 {s}px monospace',1,46,'#67583b');rule(119,max);
 let at=block(data.title,188,88,'600 {s}px Georgia, serif',4,274,'#27251e');
 if(data.author)block(data.author,at+16,43,'italic {s}px Georgia, serif',2,96,'#574d3d');
 rule(613,Math.min(83,max*.24),3);block('ЗАМЕТКА АРХИВА',643,23,'600 {s}px monospace',1,37,'#775f42');
 block(data.note,703,43,'{s}px Georgia, serif',6,215,'#332e23');rule(943,max);
 block(data.edition||'ЛИЧНАЯ БИБЛИОТЕКА',966,21,'{s}px Georgia, serif',1,42,'#665b48');
 return c;
}
function liningArtwork(){
 const c=document.createElement('canvas');c.width=512;c.height=768;const g=c.getContext('2d');
 // A printed ownership plate, not an imitation of a photographed endpaper.
 const f=g.createLinearGradient(0,0,512,0);f.addColorStop(0,'#cabf9d');f.addColorStop(.83,'#d7cdb1');f.addColorStop(1,'#b2a581');g.fillStyle=f;g.fillRect(0,0,512,768);
 g.strokeStyle='#9f9474';g.lineWidth=1.6;g.strokeRect(29,30,454,708);g.strokeRect(36,37,440,694);
 g.translate(256,351);g.strokeStyle='#807751';g.lineWidth=3.5;g.beginPath();g.ellipse(0,0,74,95,0,0,tau);g.stroke();
 g.beginPath();g.moveTo(-26,49);g.quadraticCurveTo(8,9,24,-55);g.moveTo(-3,15);g.quadraticCurveTo(-40,10,-40,-27);g.quadraticCurveTo(-6,-18,-3,15);g.moveTo(6,-6);g.quadraticCurveTo(32,-6,42,-40);g.quadraticCurveTo(13,-34,6,-6);g.stroke();
 g.textAlign='center';g.fillStyle='#665f44';g.font='600 25px Georgia, serif';g.fillText('EX LIBRIS',0,165);return c;
}
function mount(host,opts={},onFallback){
 let dev;try{dev=gpu()}catch{}if(!dev){onFallback?.();return null}
 const {canvas,gl,prog,a,un}=dev;const ratio=clamp(+opts.ratio||.67,.18,2.6),depth=clamp(+opts.depthRatio||.12,.025,.69),soft=/paperback|soft|мягк|broch/i.test(opts.binding||'');
 const mesh=build(ratio,depth,soft),vbo=gl.createBuffer(),ibo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
 const textures={},sources={},pending={},failed=new Set(),blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 let live=true,frame=0,dims=null,ink=pigment(opts.color),pose=[24,-8,0,0],spineMark=null,frontMark=null;
 canvas.className='binding-mesh-canvas';canvas.setAttribute('aria-hidden','true');canvas.dataset.renderer='webgl';canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none';host.append(canvas);
 function imageTexture(img){
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  // Mip chains prevent thin strokes from flickering while a book rotates. WebGL1
  // needs POT textures; stretching into the upload buffer is undone by normalized UV.
  const tw=img.naturalWidth||img.width,th=img.naturalHeight||img.height,pot=v=>2**clamp(Math.round(Math.log2(v)),4,10),w=pot(tw),h=pot(th);let source=img;
  if(w!==tw||h!==th){source=document.createElement('canvas');source.width=w;source.height=h;const c=source.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(img,0,0,w,h)}
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}catch(err){gl.deleteTexture(t);throw err}
  for(const v of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,v,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);const ax=gl.getExtension('EXT_texture_filter_anisotropic');if(ax)gl.texParameterf(gl.TEXTURE_2D,ax.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ax.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t;
 }
 function inscriptions(){ // legible neutral catalogue lettering, never a purported scan
  if(spineMark)gl.deleteTexture(spineMark);if(frontMark)gl.deleteTexture(frontMark);
  const c=document.createElement('canvas'),css=ink.map(x=>Math.round(x*255)).join(','),light=ink.reduce((s,x,i)=>s+x*[.213,.715,.072][i],0)>.55;
  function ground(ctx){ctx.fillStyle='rgb('+css+')';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle=light?'#282524':'#e0cba6';ctx.strokeStyle=ctx.fillStyle}
  c.width=100;c.height=620;let ctx=c.getContext('2d');ground(ctx);ctx.translate(50,310);ctx.rotate(Math.PI/2);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 33px Georgia, serif';ctx.fillText(String(opts.title||'EX LIBRIS').slice(0,160),0,0,502);ctx.lineWidth=2;for(const x of [-274,274]){ctx.beginPath();ctx.moveTo(x,-27);ctx.lineTo(x,27);ctx.stroke()}spineMark=imageTexture(c);
  c.width=384;c.height=544;ctx=c.getContext('2d');ground(ctx);ctx.textAlign='center';ctx.font='15px monospace';ctx.fillText('EX  LIBRIS',192,75);ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.9;ctx.strokeRect(17,17,350,510);const words=String(opts.title||'').slice(0,160).split(/\s+/);let lines=[],line='';ctx.font='30px Georgia, serif';for(const w of words){if(line&&ctx.measureText(line+' '+w).width>292){lines.push(line);line=''}line+=(line?' ':'')+w}if(line)lines.push(line);lines=lines.slice(0,5);lines.forEach((s,i)=>ctx.fillText(s,192,273+(i-(lines.length-1)/2)*37,300));ctx.font='12px monospace';ctx.fillText('КАТАЛОЖНЫЙ МАКЕТ',192,474);frontMark=imageTexture(c);
 }
 function draw(){
  if(live&&pose[3]>0&&opts.leaf&&!textures.titleLeaf&&!gl.isContextLost()){try{textures.titleLeaf=imageTexture(leafArtwork(opts.leaf,ratio));textures.endpaper=imageTexture(liningArtwork())}catch{/* CSS large-print text remains available. */}}
  frame=0;if(!live||gl.isContextLost())return;const W=Math.max(1,host.clientWidth),H=Math.max(1,host.clientHeight),dpr=clamp(devicePixelRatio||1,1,1.75),pw=Math.round(W*dpr),ph=Math.round(H*dpr);
  if(!dims||pw!==dims[0]||ph!==dims[1]){canvas.width=pw;canvas.height=ph;dims=[pw,ph]}
  gl.viewport(0,0,pw,ph);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);for(const [k,size,off] of [['p',3,0],['n',3,12],['uv',2,24]]){gl.enableVertexAttribArray(a[k]);gl.vertexAttribPointer(a[k],size,gl.FLOAT,false,32,off)}
  const fraction=clamp(+opts.fitHeight||.73,.1,.97),zin=7.6*(1-.15*clamp(pose[3]/78,0,1))*Math.min(fraction,W/H/(ratio*1.14));gl.uniform2f(un.projection,zin*H/W,zin);const [ry,rx,rz,open]=pose,rad=Math.PI/180;gl.uniform3f(un.angles,-rx*rad,ry*rad,-rz*rad);gl.uniform1f(un.hingeX,mesh.pin);gl.uniform1f(un.hingeZ,mesh.pivotZ);gl.uniform3fv(un.cloth,ink);gl.uniform1f(un.detail,Math.min(320,Math.max(52,(+opts.pageCount||220)*.92)));gl.uniform1f(un.softCover,soft?1:0);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(un.image,0);
  for(const part of mesh.parts){const t=textures[part.key]||(part.key==='spine'?spineMark:part.key==='front'?frontMark:null);gl.bindTexture(gl.TEXTURE_2D,t||blank);gl.uniform1f(un.painted,t?1:0);gl.uniform1f(un.mat,part.material);gl.uniform1f(un.edgeFace,part.key==='head'?1:part.key==='tail'?2:0);gl.uniform1f(un.hinge,part.hinged?open*rad:0);gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,part.offset)}
 }
 function schedule(){if(live&&!frame)frame=requestAnimationFrame(draw)}
 let listeners=[];function allImages(){opts.onMaterial?.({loaded:faceList.filter(k=>textures[k]),failed:[...failed]});if(!Object.keys(pending).length){for(const go of listeners)go();listeners=[]}}
 function setFaces(map){
  if(!live||!map)return;for(const key of faceList){const src=map[key];if(!permitted(src)||sources[key]===src)continue;sources[key]=src;const img=new Image();pending[key]=img;img.referrerPolicy='no-referrer';img.crossOrigin='anonymous';img.decoding='async';
   img.onload=()=>{if(!live||pending[key]!==img||gl.isContextLost())return;delete pending[key];try{const t=imageTexture(img);if(textures[key])gl.deleteTexture(textures[key]);textures[key]=t;failed.delete(key);if(key==='front'){ink=pickColor(img,ink);inscriptions()}canvas.dataset.faces=faceList.filter(k=>textures[k]).join(' ');schedule()}catch{failed.add(key)}allImages()};
   img.onerror=()=>{if(pending[key]===img){delete pending[key];failed.add(key)}allImages()};img.src=src;
  }
 }
 function lost(e){e.preventDefault();if(!live)return;dispose();onFallback?.()}
 function dispose(){if(!live)return;live=false;for(const done of listeners)done();listeners=[];cancelAnimationFrame(frame);ro?.disconnect();canvas.removeEventListener('webglcontextlost',lost);canvas.remove();for(const img of Object.values(pending)){img.onload=img.onerror=null}for(const t of [blank,spineMark,frontMark,...Object.values(textures)])if(t)gl.deleteTexture(t);gl.deleteBuffer(vbo);gl.deleteBuffer(ibo);delete canvas.dataset.faces;canvas.width=canvas.height=1;if(!gl.isContextLost()){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(recycled.length<2)recycled.push(dev);else gl.getExtension('WEBGL_lose_context')?.loseContext()}}
 const ro=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;ro?.observe(host);
 canvas.addEventListener('webglcontextlost',lost);inscriptions();setFaces(opts.faces);draw();
 return {pose(ry=0,rx=0,rz=0,opening=0){if(!live)return;pose=[ry,rx,rz,clamp(opening,0,95)];schedule()},setFaces,dispose,
   // Visible bookshelf miniatures are render-to-texture impostors of THIS mesh;
   // only the two interactions in flight need a live GPU context.
   ready(){return Object.keys(pending).length?new Promise(r=>listeners.push(r)):Promise.resolve()},
   photograph(target,ry=84,rx=-5){if(!live)return false;pose=[ry,rx,0,0];cancelAnimationFrame(frame);draw();const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(canvas,0,0);const rgba=g.getImageData(0,0,c.width,c.height).data;
    let x1=c.width,y1=c.height,x2=-1,y2=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){if(rgba[(y*c.width+x)*4+3]<10)continue;if(x<x1)x1=x;if(x>x2)x2=x;if(y<y1)y1=y;if(y>y2)y2=y}if(x2<x1||y2<y1)return false;
    target.width=x2-x1+1;target.height=y2-y1+1;target.getContext('2d').drawImage(c,x1,y1,target.width,target.height,0,0,target.width,target.height);return true}
  };
}
window.ArchiveBookMesh=Object.freeze({mount});
})();
