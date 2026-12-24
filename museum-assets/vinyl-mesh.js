/* THE ARCHIVE · pressing study.
 * A hollow board jacket and an indexed annular pressing; the spindle hole goes all
 * the way through. No image, sound, font, or analytics requests. Optional decoded
 * artwork belongs on the FRONT of the jacket only, never on a conjectural reverse.
 * Authorised display art must be provided by the caller; this is not a pressing ID.
 */
(() => {
'use strict';
const TAU=Math.PI*2, deg=Math.PI/180, clip=(x,l,h)=>Math.max(l,Math.min(h,x));
const num=(x,d)=>typeof x==='number'&&Number.isFinite(x)?x:d;
const cssColors=['#be6947','#c8ae77','#77a89c','#ae7293','#819abd','#d39462','#afb383','#8b9b9f'];
const fitText=(s,max)=>String(s==null?'':s).replace(/[\u0000-\u001f]/g,' ').slice(0,max);
const stamp=s=>Array.from(s).reduce((a,c)=>Math.imul(a^c.codePointAt(0),16777619)>>>0,2166136261);
function album(raw={}){
 const title=fitText(raw.title,160)||'Без названия', artist=fitText(raw.artist,120)||'Исполнитель не указан';
 const id=fitText(raw.id,100), key=stamp(id+'|'+artist+'|'+title);
 const color=/^#[0-9a-f]{6}$/i.test(raw.color||'')?raw.color:cssColors[key%cssColors.length];
 return {artist,title,year:fitText(raw.year,16),color,key,id:id.match(/^[a-z]\d{2,6}$/i)?id.toUpperCase():'EX'};
}
function canv(w,h=w){ const c=document.createElement('canvas');c.width=w;c.height=h;return c }
function letters(c,s,x,y,spacing){for(const char of s){c.fillText(char,x,y);x+=c.measureText(char).width+spacing}}
function lines(c,s,max,count){
 let result=[],rest=s.trim();
 while(rest && result.length<count){
   let i=Array.from(rest).length, arr=Array.from(rest);
   while(i>1 && c.measureText(arr.slice(0,i).join('')).width>max)i--;
   if(i<arr.length){
    const space=arr.slice(0,i+1).lastIndexOf(' ');
    if(space>i*.45)i=space;
   }
   let line=arr.slice(0,i).join('').trim();rest=arr.slice(i).join('').trim();
   if(rest&&result.length===count-1){while(line.length>1&&c.measureText(line+'…').width>max)line=line.slice(0,-1);line+='…';}
   result.push(line);
 }return result;
}
// Original rosette engraving; built once per album, not once per animation frame.
function engrave(c,cx,cy,r,key,color){
 c.save();c.translate(cx,cy);c.rotate(-.30);c.strokeStyle=color;
 const lobes=3+key%5,phase=(key%31)*.045;
 for(let j=0;j<68;j++){
  const q=j/67;c.beginPath();c.globalAlpha=.30+.56*Math.sin(Math.PI*q);c.lineWidth=.85+(1-q)*.50;
  for(let i=0;i<=230;i++){
   const a=TAU*i/230,b=(1+.125*Math.sin(lobes*a+phase+q*1.6)+.06*Math.cos((lobes+1)*a-q*2.7));
   const rr=r*(.20+.80*q)*b;
   const x=rr*Math.cos(a)+r*.11*Math.sin(q*2.5), y=rr*Math.sin(a)*.75;
   if(i)c.lineTo(x,y);else c.moveTo(x,y);
  }c.stroke();
 }c.restore();
}
function archiveArt(d,face,low){
 const size=low?256:512, c=canv(size),p=c.getContext('2d');p.scale(size/512,size/512);
 if(face==='label'){
  // Two-colour circular letterpress label, with the geometry punching out its centre.
  p.fillStyle=d.color;p.fillRect(0,0,512,512);p.strokeStyle='#191920';p.lineWidth=2;
  for(const r of [241,230,92,84,29]){p.beginPath();p.arc(256,256,r,0,TAU);p.stroke();}
  p.fillStyle='#242123';p.fillRect(30,249,139,3);p.fillRect(344,249,138,3);
  p.textAlign='center';p.font='bold 30px Georgia, serif';p.fillText('EX DISCO',256,121);
  p.font='17px monospace';p.fillText('THE ARCHIVE',256,154);
  p.font='bold 24px Georgia, serif';lines(p,d.artist,320,1).forEach(s=>p.fillText(s,256,370));
  p.font='16px monospace';p.fillText(d.id+(d.year?'  /  '+d.year:''),256,398);
  return c;
 }
 const back=face==='back';p.fillStyle=back?'#dcd3bd':'#202428';p.fillRect(0,0,512,512);
 // A fine ink border and a few purposeful registration ticks make the object legible in silhouette.
 p.strokeStyle=back?'#9b917e':'#57534e';p.lineWidth=1;p.strokeRect(12.5,12.5,487,487);
 p.fillStyle=back?'#35312d':'#e9dfc7';p.font='11px monospace';
 letters(p,'THE ARCHIVE',28,40,1.9);p.textAlign='right';p.fillText('PHONOTHECA  /  '+d.id,484,40);p.textAlign='left';
 p.strokeStyle=back?'#796d5e':'#ada38f';p.beginPath();p.moveTo(28,53);p.lineTo(484,53);p.stroke();
 if(!back){
   engrave(p,258,233,163,d.key,d.color);
   p.fillStyle='#e7e1d3';p.font='bold 35px Georgia,serif';const titles=lines(p,d.title,452,2);
   titles.forEach((s,i)=>p.fillText(s,29,395+i*35));
   p.font='16px Georgia,serif';p.fillStyle='#ebe3d5';lines(p,d.artist,452,1).forEach(s=>p.fillText(s,30,462));
 }else{
   p.save();p.globalAlpha=.45;engrave(p,442,267,95,d.key,d.color);p.restore();
   p.fillStyle='#312e29';p.font='12px monospace';letters(p,'ARCHIVAL SLEEVE',29,103,2);
   p.font='36px Georgia,serif';lines(p,d.title,416,2).forEach((s,i)=>p.fillText(s,28,165+40*i));
   p.font='20px Georgia,serif';lines(p,d.artist,406,1).forEach(s=>p.fillText(s,29,257));
   p.font='14px monospace';p.fillText(d.year||'—',30,290);
   p.strokeStyle='#837566';p.beginPath();p.moveTo(28,370.5);p.lineTo(484,370.5);p.stroke();
   p.font='15px Georgia,serif';p.fillText('Визуальная реконструкция',29,408);
   p.font='12px monospace';p.fillText('Не идентификатор физического издания',29,435);
 }
 p.fillStyle=back?'#504639':'#a29e94';p.font='9px monospace';letters(p,'ARCHIVE OBJECT  /  VINYL STUDY',29,485,1.25);
 return c;
}
const VERT=`
attribute vec3 aPos,aNormal;attribute vec2 aUV;
uniform mat3 orientation;uniform vec2 projection;uniform float pull,moving,phase;
varying vec3 N,P;varying vec2 U;varying vec3 tangentX,tangentY;
void main(){
 float c=cos(phase*moving),s=sin(phase*moving);mat3 spin=mat3(c,s,0., -s,c,0., 0.,0.,1.);
 vec3 loc=spin*aPos;loc.x+=(moving-.5)*pull*2.065;
 P=orientation*loc;N=orientation*spin*aNormal;U=aUV;
 tangentX=orientation*spin*vec3(1.,0.,0.);tangentY=orientation*spin*vec3(0.,1.,0.);
 float w=7.5-P.z;
 gl_Position=vec4(P.xy*projection,(w-5.)*1.35-2.7,w);
}`;
const FRAG=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 N,P;varying vec2 U;varying vec3 tangentX,tangentY;
uniform sampler2D ink;uniform float kind,px,side;
void main(){
 vec3 n=normalize(N),v=normalize(vec3(0.,0.,7.5)-P),key=normalize(vec3(-.6,.85,1.6)),halfv=normalize(v+key);
 float lam=.69+.31*max(0.,dot(n,key)),rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 vec3 col;
 if(kind<.5){// outer jacket surfaces and centre labels
  vec3 pigment=texture2D(ink,U).rgb;col=pigment*lam+vec3(.048)*pow(max(0.,dot(n,halfv)),34.);
 }else if(kind<1.5){// pressed tracks: directional grain from circular tangents, no costly texture
  vec2 q=U*2.-1.;float r=length(q);
  vec2 rad=vec2(q.x,-q.y)/max(r,.0001);vec3 t=normalize(-tangentX*rad.y+tangentY*rad.x);
  float aa=clamp(px/350.,.14,1.);float wave=.5+.5*cos(r*333.+.15*sin(r*75.));
  float bands=.5+.5*cos(r*92.+.8*sin(r*21.));
  vec3 ls=normalize(vec3(-.78,.57,.76)+v),rs=normalize(vec3(.33,-.80,.53)+v);
  float beam=pow(max(0.,1.-abs(dot(t,ls))*2.45),2.);
  float beam2=pow(max(0.,1.-abs(dot(t,rs))*2.95),2.6);
  float land=smoothstep(.35,.395,r)*(1.-smoothstep(.963,.985,r)); // quiet run-out/lead-in bands
  float gap=1.-.55*pow(.5+.5*cos(r*63.+1.7),25.)*land;
  float cg=land*(.015+.043*wave*aa+.023*bands)*gap;
  col=vec3(.046,.052,.061)+vec3(.67,.77,.89)*beam*(.17+.12*land)+vec3(.87,.75,.66)*beam2*.18;
  col=col*(.91+.09*bands)*gap+vec3(cg)+vec3(.016)*rim;
  col*=.81+.19*abs(dot(n,v));
 }else if(kind<2.5){// black vinyl bevel and bore
  col=mix(vec3(.035,.041,.046),vec3(.38,.41,.42),.59*pow(max(0.,dot(n,halfv)),8.)+.16*rim);
 }else{// exposed paper and dark interior of the sleeve
  col=side>.5?vec3(.22,.203,.171)*lam:vec3(.69,.64,.53)*lam;
 }
 gl_FragColor=vec4(col,1.);
}`;
// unit radius: disc .973; board dimensions 2.034 × 2.034; slot lies on +X.
function geometry(){
 const vertices=[],indices=[],parts=[];
 const vert=(p,n,uv)=>{vertices.push(...p,...n,...uv);return vertices.length/8-1;};
 function piece(kind,moving,tex,inside,fn){const i=indices.length;fn();parts.push({kind,moving,tex,inside,offset:i*2,count:indices.length-i});}
 const quad=(p,n,uv)=>{const a=p.map((v,i)=>vert(v,n[i]||n,uv[i]));indices.push(a[0],a[1],a[2],a[0],a[2],a[3]);};
 const rectUV=[[0,1],[1,1],[1,0],[0,0]],quadN=n=>[n,n,n,n];
 const k=1.017, z=.023,h=.006,steps=32;
 const mouth=(y,front)=> k-(front?.044:.010)*Math.pow(Math.max(0,1-y*y/.053),2);
 const curl=y=>.011*Math.pow(Math.max(0,1-y*y/.18),2);
 for(const sign of [1,-1]){
  const dir=[0,0,sign],front=sign===1,frontUV=x=>front?x:1-x;
  for(const inside of [false,true])piece(inside?3:0,0,front?'front':'back',inside,()=>{
   for(let j=0;j<steps;j++){
    const a=-k+2*k*j/steps,b=-k+2*k*(j+1)/steps, xa=mouth(a,front),xb=mouth(b,front);
    const za=sign*(z+curl(a)-(inside?h:0)),zb=sign*(z+curl(b)-(inside?h:0)), zl=sign*(z-(inside?h:0));
    const ps=[[-k,a,zl],[xa,a,za],[xb,b,zb],[-k,b,zl]];
    quad(ps,quadN(inside?dir.map(x=>-x):dir),ps.map(([x,y])=>[frontUV((x+k)/(2*k)),(k-y)/(2*k)]));
   }
  });
  piece(3,0,null,false,()=>{
   for(let j=0;j<steps;j++){
    const a=-k+2*k*j/steps,b=-k+2*k*(j+1)/steps,x=mouth(a,front),xx=mouth(b,front),za=sign*(z+curl(a)),zb=sign*(z+curl(b));
    quad([[x,a,za],[xx,b,zb],[xx,b,zb-sign*h],[x,a,za-sign*h]],quadN([1,0,0]),rectUV);
   }
  });
 }
 // Three closed seams with real paper edges; leave the fourth side OPEN.
 piece(3,0,null,false,()=>{
  for(const sy of [-1,1])quad([[-k,sy*k,-z],[k,sy*k,-z],[k,sy*k,z],[-k,sy*k,z]],quadN([0,sy,0]),rectUV);
  quad([[-k,-k,-z],[-k,k,-z],[-k,k,z],[-k,-k,z]],quadN([-1,0,0]),rectUV);
 });
 // Lathed pairs of radii and heights: label surface, grooves, convex rolled outer
 // rim, both faces and spindle bore are separate triangles, not a cropped circle.
 const R=.973,R2=.968,H=.009,HOLE=.023,LAB=.317,stepsDisc=144;
 const ring=(r1,z1,r2,z2,normal,mirrored=false,label=false)=>{
  const ids=[];
  for(let i=0;i<=stepsDisc;i++){
    const a=TAU*i/stepsDisc,ca=Math.cos(a),sa=Math.sin(a),arr=[];
    for(const [r,zz] of [[r1,z1],[r2,z2]]){
     const x=r*ca,y=r*sa;
     arr.push(vert([x,y,zz],normal(ca,sa),[(mirrored?-x:x)/(2*(label?LAB:R))+.5,.5-y/(2*(label?LAB:R))]));
    }
    ids.push(arr);
   }
  for(let i=0;i<stepsDisc;i++)indices.push(ids[i][0],ids[i][1],ids[i+1][1],ids[i][0],ids[i+1][1],ids[i+1][0]);
 };
 for(const s of [-1,1]){
  piece(0,1,'label',false,()=>ring(HOLE,s*(H+.0006),LAB,s*(H+.0006),()=>[0,0,s],s<0,true));
  piece(1,1,null,false,()=>ring(LAB,s*H,R2,s*H,()=>[0,0,s],false));
  piece(2,1,null,false,()=>ring(R2,s*H,R,s*.004,(x,y)=>[x*.72,y*.72,s*.69]));
 }
 piece(2,1,null,false,()=>{
  ring(R,.004,R,-.004,(x,y)=>[x,y,0]);
  ring(HOLE,-H-.0006,HOLE,H+.0006,(x,y)=>[-x,-y,0]);
 });
 return {v:new Float32Array(vertices),i:new Uint16Array(indices),parts};
}
let spare=null;const G=geometry();
function device(){
 if(spare){const d=spare;spare=null;if(!d.gl.isContextLost())return d;}
 const canvas=canv(1),gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(!gl)return null;
 const shaders=[];let prog=null,buf=null,idx=null;
 try{
  for(const [src,ty] of [[VERT,gl.VERTEX_SHADER],[FRAG,gl.FRAGMENT_SHADER]]){
   const shader=gl.createShader(ty);shaders.push(shader);gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('vinyl shader');
  }
  prog=gl.createProgram();shaders.forEach(s=>gl.attachShader(prog,s));gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('vinyl link');
  gl.useProgram(prog);buf=gl.createBuffer();idx=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,G.v,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,G.i,gl.STATIC_DRAW);
  for(const [attrib,n,offset] of [['aPos',3,0],['aNormal',3,12],['aUV',2,24]]){const a=gl.getAttribLocation(prog,attrib);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,32,offset);}
  const u={};for(const key of ['orientation','projection','pull','moving','phase','ink','kind','px','side'])u[key]=gl.getUniformLocation(prog,key);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);gl.uniform1i(u.ink,0);
  return {canvas,gl,u,prog,buf,idx};
 }catch(_){if(buf)gl.deleteBuffer(buf);if(idx)gl.deleteBuffer(idx);if(prog)gl.deleteProgram(prog);return null;}
 finally{shaders.forEach(s=>gl.deleteShader(s));}
}
function unit(y,x,z){
 const cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x),cz=Math.cos(z),sz=Math.sin(z);
 // Rz * Rx * Ry, column-major.
 return [cz*cy-sz*sx*sy,sz*cy+cz*sx*sy,-cx*sy, -sz*cx,cz*cx,sx,cz*sy+sz*sx*cy,sz*sy-cz*sx*cy,cx*cy];
}
function release(dev){
 if(dev.gl.isContextLost())return;
 // One pooled device maximum. Deleting buffers does not leak per-album textures.
 if(!spare){dev.canvas.width=dev.canvas.height=1;spare=dev;return;}
 const g=dev.gl;g.deleteBuffer(dev.buf);g.deleteBuffer(dev.idx);g.deleteProgram(dev.prog);
 g.getExtension('WEBGL_lose_context')?.loseContext();
}
function mount(host,raw={},options={}){
 if(!host||typeof host.appendChild!=='function')return null;
 let dev;try{dev=device()}catch(_){return null;}if(!dev)return null;
 const {canvas,gl,u}=dev,d=album(raw),images={},low=!!options.thumbnail;
 let alive=true, raf=0,spinning=false,lastT=0,ro=null,io=null, visible=true;
 let yaw=-14,pitch=6,roll=-3,pull=.54,phase=0;
 canvas.className='vinyl-mesh-canvas';canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none;background:transparent';
 function upload(key,source){
  const old=images[key],t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);
  try{
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
   if(gl.isContextLost())throw Error('lost');
   images[key]=t;if(old)gl.deleteTexture(old);return true;
  }catch(_){gl.deleteTexture(t);return false;}
 }
 function decoded(source){
  // No URL or fetch API accepted. Upload only an already decoded, origin-clean
  // image. Resample to a capped POT texture; never stretch a non-square jacket.
  if(!source || typeof source!=='object')return false;
  const w=num(source.naturalWidth,source.width||0),h=num(source.naturalHeight,source.height||0);
  if(!(w>0&&h>0))return false;
  const c=canv(low?256:512),p=c.getContext('2d'),f=Math.min(c.width/w,c.height/h);
  try{p.fillStyle='#232426';p.fillRect(0,0,c.width,c.height);p.drawImage(source,(c.width-w*f)/2,(c.height-h*f)/2,w*f,h*f);return upload('front',c);}
  catch(_){return false;}
 }
 function draw(){
  if(!alive||gl.isContextLost())return;
  const cw=options.width||host.clientWidth,ch=options.height||host.clientHeight;
  if(cw<1||ch<1)return;
  const dpr=low?1:Math.min(2,window.devicePixelRatio||1),scale=Math.min(dpr,1152/Math.max(cw,ch)),w=Math.max(1,Math.round(cw*scale)),h=Math.max(1,Math.round(ch*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const a=w/h,angle=unit(yaw*deg,pitch*deg,roll*deg),xx=1.017+pull*1.0325,yy=1.017;
  // Fit every vertex after rotation, including the perspective denominator. This
  // keeps an extended disc entirely in the viewport when the user rolls the sleeve.
  let bx=0,by=0;for(const x of [-xx,xx])for(const y of [-yy,yy])for(const z of [-.045,.045]){
   const X=angle[0]*x+angle[3]*y+angle[6]*z,Y=angle[1]*x+angle[4]*y+angle[7]*z,Z=angle[2]*x+angle[5]*y+angle[8]*z;
   bx=Math.max(bx,Math.abs(X)/(7.5-Z));by=Math.max(by,Math.abs(Y)/(7.5-Z));
  }
  // Do not magnify an edge-on view; hold a stable sense of physical size.
  const f=Math.min(.91*a/Math.max(bx,.08),.91/Math.max(by,.08),.93*a*7.5/xx,.93*7.5/yy);
  gl.uniformMatrix3fv(u.orientation,false,angle);gl.uniform2f(u.projection,f/a,f);gl.uniform1f(u.pull,pull);gl.uniform1f(u.phase,phase*deg);gl.uniform1f(u.px,Math.min(w,h));
  let prev=null;for(const p of G.parts){
   const tex=images[p.tex]||images.label;
   if(tex!==prev){gl.bindTexture(gl.TEXTURE_2D,tex);prev=tex;}
   gl.uniform1f(u.kind,p.kind);gl.uniform1f(u.moving,p.moving);gl.uniform1f(u.side,p.inside?1:0);gl.drawElements(gl.TRIANGLES,p.count,gl.UNSIGNED_SHORT,p.offset);
  }
 }
 function frame(t){
  raf=0;if(!alive||document.hidden||!visible){lastT=0;return;}
  if(spinning){if(lastT)phase=(phase+Math.min(80,t-lastT)*.2)%360;lastT=t;}else lastT=0;
  draw();if(spinning)schedule();
 }
 function schedule(){if(alive&&!raf&&!document.hidden&&visible)raf=requestAnimationFrame(frame);}
 function wake(){lastT=0;if(document.hidden){cancelAnimationFrame(raf);raf=0;}else schedule();}
 function dispose(){
  if(!alive)return;alive=false;spinning=false;cancelAnimationFrame(raf);ro?.disconnect();io?.disconnect();
  document.removeEventListener('visibilitychange',wake);window.removeEventListener('resize',schedule);canvas.removeEventListener('webglcontextlost',lost);
  Object.values(images).forEach(t=>gl.deleteTexture(t));canvas.remove();release(dev);
 }
 function lost(e){e.preventDefault();dispose();if(typeof raw.onFallback==='function')raw.onFallback();}
 try{
  for(const key of ['front','back','label'])if(!upload(key,archiveArt(d,key,low)))throw Error('texture');
  if(raw.artwork)decoded(raw.artwork);
  host.appendChild(canvas);canvas.addEventListener('webglcontextlost',lost);
  if(!low){
   if(typeof ResizeObserver==='function'){ro=new ResizeObserver(schedule);ro.observe(host);}else window.addEventListener('resize',schedule);
   if(typeof IntersectionObserver==='function'){io=new IntersectionObserver(entries=>{visible=!!entries[entries.length-1]?.isIntersecting;lastT=0;if(visible)schedule();else{cancelAnimationFrame(raf);raf=0;}});io.observe(host);}
   document.addEventListener('visibilitychange',wake);
  }
  draw();
 }catch(_){dispose();return null;}
 return {
  pose(o={}){yaw=num(o.yaw,yaw)%360;pitch=num(o.pitch,pitch)%360;roll=num(o.roll,roll)%360;pull=clip(num(o.pull,pull),0,1);phase=num(o.phase,phase)%360;low?draw():schedule();},
  setSpin(on){spinning=!!on;lastT=0;schedule();},
  setArtwork(source){if(!alive)return false;const ok=source?decoded(source):upload('front',archiveArt(d,'front',low));if(ok)schedule();return ok;},
  dispose
 };
}
// One shared temporary context can render a row of stills on demand. No WebGL
// context per album. The returned small transparent 2D canvas has no RAF or events.
function thumbnail(meta={},opt={}){
 const w=clip(num(opt.width,240),16,512),h=clip(num(opt.height,184),16,512),host=document.createElement('div');
 const v=mount(host,meta,{thumbnail:true,width:w,height:h});if(!v)return null;
 try{v.pose({yaw:-19,pitch:9,roll:-6,pull:.46,...opt});const out=canv(w,h);out.getContext('2d').drawImage(host.firstChild,0,0);out.setAttribute('aria-hidden','true');return out;}
 finally{v.dispose();}
}
window.ArchiveVinylMesh=Object.freeze({mount,thumbnail});
})();
