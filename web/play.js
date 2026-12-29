'use strict';
const $=id=>document.getElementById(id),clips=meta.clips,keys=Object.keys(clips);
const pi=Math.PI,rad=pi/180,clip=(x,a,b)=>Math.min(Math.max(x,a),b),wrap=a=>((a+540)%360+360)%360-180;
const stage=$('stage'),space=$('space'),view=$('view'),canvas=$('world'),overlay=$('overlay'),ctx=overlay.getContext('2d');
const winPanel=location.protocol==='file:'&&window.chrome?.webview&&window.putongPanel;
const desktop=winPanel?window.chrome.webview:window.webkit?.messageHandlers?.putong;
if(winPanel){
 document.documentElement.classList.add('desktop');
 desktop.addEventListener('message',e=>{if(Array.isArray(e.data))desktopInput(...e.data)})
}
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const icons={
 play:'M7 4V20L20 12Z',pause:'M8 5v14M16 5v14',prev:'M6 5v14M18 5l-9 7 9 7',next:'M18 5v14M6 5l9 7-9 7',
 mute:'M3 9h4l6-5v16l-6-5H3Zm14 1 5 5m0-5-5 5',sound:'M3 9h4l6-5v16l-6-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
 small:'M4 4l6 16 2-7 8-2ZM16 3h5v5',large:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 arrow:'M12 20V4m-7 7 7-7 7 7',reset:'M3 12a9 9 0 1 1 9 9M3 5v7h7',bones:'M4 7a2 2 0 1 1 3-3l10 10a3 3 0 1 1 3 4 3 3 0 1 1-5 1L5 9Q1 10 4 7Z'
};
function icon(id,angle=0){return '<svg aria-hidden="true" viewBox="0 0 24 24" style="transform:rotate('+angle+'deg)"><path d="'+icons[id]+'"/></svg>'}
function press(e,v){e.setAttribute('aria-pressed',!!v)}
function button(parent,text,fn,cl='chip'){
 const b=document.createElement('button');b.className=cl;b.textContent=text;b.onclick=fn;$(parent).appendChild(b);return b;
}
// PARTNERS
function thumb(el,j){el.style.backgroundPosition=(j%30*100/29)+'% '+(Math.floor(j/30)*100/28)+'%'}

const morePets=$('morePets');
function showPartners(show){morePets.setAttribute('aria-expanded',String(show))}
morePets.onclick=()=>showPartners(morePets.getAttribute('aria-expanded')!=='true');
$('partners').addEventListener('focusout',e=>{
 if(e.relatedTarget&&!$('partners').contains(e.relatedTarget))showPartners(false)
});
let bound=meta.bound?new Float32Array(Uint8Array.from(atob(meta.bound),c=>c.charCodeAt(0)).buffer):null;
const rig=new Float32Array(14*16),morph=new Float32Array(4);
let poses,expression,renderGPU,gl,upload;
// PUP
// MUZZLE

// HOSTED_PLAYER
async function unpackScene(stream,starter){
 const buf=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 let pointer=0;
 function read(T,count){const a=new T(buf,pointer,count);pointer=(pointer+a.byteLength+3)&~3;return a}
 const [n,ic,nf,bodyCount,lowCount,details]=read(Uint32Array,6);
 const attrs=[[Int16Array,3],[Int8Array,3],[Uint8Array,4],[Int16Array,4],[Uint8Array,4],[Uint16Array,4],[Uint16Array,1],[Int16Array,3],[Int16Array,3]].map(([T,d])=>[read(T,n*d),d]);
 const index=read(Uint32Array,ic);for(let j=1;j<ic;j++)index[j]+=index[j-1];
 const pose=starter?decodeTracks(read,nf,224):read(Float32Array,224*nf);
 const face=starter?decodeTracks(read,nf,4):read(Float32Array,4*nf);
 if(starter)bound=decodeTracks(read,243,208);
 if(pointer!==buf.byteLength)throw Error('Data length');
 return {attrs,index,bodyCount,lowCount,details,pose,face}
}
async function setup(){
 const packed=$('packed').textContent.trim();
 const stream=new Blob([Uint8Array.from(atob(packed),c=>c.charCodeAt(0))]).stream();
 const coat=new Image();
 if(meta.coat)coat.src=meta.coat;
 const [scene]=await Promise.all([unpackScene(stream,!!meta.revision),meta.coat?coat.decode():null]);
 poses=scene.pose;expression=scene.face;
 gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!gl){
   loadAtlas();
   directions=new Image();directions.src=directionsFor(harp);
   await Promise.all([atlas.decode(),directions.decode()]);return
 }
 const prog=gl.createProgram();
 function shader(kind,source,target=prog){
  const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(target,s);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec4 col;
 layout(location=3) in vec4 delta;
 layout(location=4) in vec4 joints;
 layout(location=5) in vec4 w;
 layout(location=6) in float fifth;
 layout(location=7) in vec3 bulge;
 layout(location=8) in vec3 bulgeNormal;
 uniform mat4 rig[14];
 uniform bool floorPass;
 uniform vec3 right,up,viewDir;
 uniform vec2 scale,offset;
 uniform vec4 expr;
 uniform vec4 bend,ridge;
 out vec3 P,N,base;
 out vec3 restPos;
 flat out int tag;
 void main(){
   restPos=pos/13000.;
   if(floorPass){
    P=vec3(float((gl_VertexID<<1)&2)-.5,float(gl_VertexID&2)-.5,0.)*55.;P.z=-.004;
    N=vec3(0.,0.,1.);tag=0;base=vec3(0.);
   }else{
    float f=mod(fifth,2048.);
    ivec4 i=ivec4(joints);
    mat4 skin=(rig[i.x]*w.x+rig[i.y]*w.y+rig[i.z]*w.z+rig[i.w]*w.w+rig[int(fifth/2048.)]*f)/(dot(w,vec4(1.))+f);
    float mouth=col.w==6.?max(-expr.y,0.):max(expr.y,0.);
    vec3 p=pos/13000.+delta.xyz*(delta.w>0.?expr.x:mouth)/20000.;
    p+=bulge*(expr.z/20000.);
    P=(skin*vec4(p,1.)).xyz;
    N=mat3(skin)*(normal+bulgeNormal*(expr.z/15000.));
    if(bend.w>0. && restPos.x>0. && P.x>ridge.x && P.z>.76 && col.w==0.){
      // Round the shortening nape from the posed back to the crown.
      float t=(P.x-ridge.x)/ridge.z,y=P.y-bend.z;
      float end=max(t-.80,0.);
      float top=ridge.y+ridge.w*t+.121*t-.045*t*t-3.1*end*end-y*y*(.69+.68*y*y);
      vec2 grad=vec2((ridge.w+.121-.09*t-6.2*end)/ridge.z,-y*(1.38+2.72*y*y));
      float gap=top-P.z,blend=clamp(.5+gap/.26,0.,1.);
      float rise=max(gap,0.)+.13*min(blend,1.-blend)*min(blend,1.-blend);
      float v=clamp((P.z-.76)/.57,0.,1.);
      float b=clamp((P.x-ridge.x)/.50,0.,1.);
      float arch=.9*bend.w*b*b*(3.-2.*b);
      float k=arch*v*v*(3.-2.*v);
      N.z/=1.-k*blend+rise*arch*6.*v*(1.-v)/.57;
      N.xy-=N.z*k*blend*grad;
      N.x-=N.z*rise*.9*bend.w*v*v*(3.-2.*v)*6.*b*(1.-b)/.50;
      P.z+=rise*k;
    }
    if(bend.y!=0. && restPos.x>0. && P.x>ridge.x && col.w!=4.){
      vec2 arm=P.xy-bend.xz;
      float y=sqrt(arm.y*arm.y+.025);
      float theta=atan(y,arm.x);
      float t=clamp((2.87-theta)/2.15,0.,1.);
      // Keep the transition equally wide from shoulder to jaw. Narrowing
      // it under a lowered cheek can fold the inside of a turn over itself.
      float v=clamp((P.z-.07+.32*(P.x-.68))/.65,0.,1.);
      if(col.w==2.)v=1.; // The ends of the whiskers follow the muzzle.
      float q=min(t,1.-t);
      float edge=q<.2?2.5*q*q:q-.1;
      float w=t<.5?edge/.8:1.-edge/.8,k=v*v*(3.-2.*v);
      float f=clamp((P.x-ridge.x)/.93,0.,1.);
      float front=f*f*(3.-2.*f);
      float angle=bend.y*w*k*front;
      float c=cos(angle),s=sin(angle);
      mat2 turn=mat2(c,s,-s,c);
      // Inverse transpose of the local twist, including both falloffs.
      vec2 dt=vec2(y,-arm.x*arm.y/y)/((dot(arm,arm)+.025)*2.15);
      vec3 g=bend.y*front*vec3(min(1.,q*5.)/.8*k*dt,6.*v*(1.-v)*w/.65);
      g.x+=g.z*.32;
      g.x+=bend.y*w*k*6.*f*(1.-f)/.93;
      vec2 tangent=vec2(-arm.y,arm.x);
      N-=g*dot(N.xy,tangent)/(1.+dot(g.xy,tangent));
      N.xy=turn*N.xy;
      P.xy=bend.xz+turn*arm;
      // Let the mass of the upper chest follow the gaze. This shear
      // preserves cross-section area and fades on either side of the shoulder.
      float u=clamp((P.x-ridge.x-.10)/1.28,0.,1.);
      float high=clamp((P.z-1.08)/.43,0.,1.);
      float pad=4.*u*(1.-u),push=.15*bend.y;
      float taper=1.-high*high*(3.-2.*high);
      float chest=clamp((P.z-.10)/.70,0.,1.);
      float padZ=chest*chest*(3.-2.*chest);
      float mask=padZ*taper;
      float slope=6.*(chest*(1.-chest)*taper/.70-high*(1.-high)*padZ/.43);
      float r=clamp((P.x-ridge.x-.26)/.63,0.,1.),b=4.*r*(1.-r);
      float fullness=.044*bend.y*bend.y;
      float lift=fullness*b*b*(P.y-bend.z)+push*pad*pad*pad;
      float dx=fullness*8.*b*(1.-2.*r)*(P.y-bend.z)/.63+push*12.*pad*pad*(1.-2.*u)/1.28;
      P.y+=lift*mask;
      N.y/=1.+fullness*b*b*mask;
      N.x-=N.y*dx*mask;
      N.z-=N.y*lift*slope;
    }
    if(expr.w>.0000001 && col.w!=4.){
      float width=min(expr.w,.095);
      float h=max(0.,width-abs(P.z*.92-expr.w));
      float deriv=.08+.92*clamp(.5+.5*(P.z*.92-expr.w)/width,0.,1.);
      P.z-=min(expr.w,.92*P.z)-h*h/(4.*width);
      N.z/=deriv;
    }
    tag=int(col.w+.5);base=col.rgb/255.;
   }
   gl_Position=vec4(offset+scale*vec2(dot(P,right),dot(P,up)),-dot(P,viewDir)*.13,1.);
   if(tag==4&&rig[13][3].z<0.)gl_Position=vec4(3.);
 }`);
 shader(gl.FRAGMENT_SHADER,`SHADER_TEXT`);
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 const U=Object.fromEntries(['rig[0]','right','up','viewDir','scale','offset','floorPass','expr','bend','ridge','patTip','patHeel'].map(k=>[k,gl.getUniformLocation(prog,k)]));
 const painted=gl.getUniformLocation(prog,'painted'),whitecoat=gl.getUniformLocation(prog,'whitecoat');
 if(meta.coat){
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,coat);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.uniform1i(gl.getUniformLocation(prog,'coat'),1);
   gl.activeTexture(gl.TEXTURE0)
 }
 // Reuse the program, buffers, camera and animation time when refining.
 const buffers=scene.attrs.map(()=>gl.createBuffer()),elements=gl.createBuffer();
 let ic,bodyCount,lowCount,details,parts;
 let original,spotted,pup;
 upload=source=>{original=source;spotted=pup=null;applyCoat()};
 applyCoat=()=>{
   const next=harp?(pup??=makePup(original)):(spotted??=makeSpotted(original));
   gl.useProgram(prog);
   gl.uniform1i(whitecoat,harp?1:0);
   gl.uniform1i(painted,!harp&&meta.coat&&!next.lowCount?1:0);
   next.attrs.forEach(([data,d],i)=>{
     gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
     const type=data instanceof Int16Array?gl.SHORT:data instanceof Uint16Array?gl.UNSIGNED_SHORT:data instanceof Int8Array?gl.BYTE:gl.UNSIGNED_BYTE;
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,d,type,i===1,0,0);
   });
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,next.index,gl.STATIC_DRAW);
   ic=next.index.length;bodyCount=next.bodyCount;lowCount=next.lowCount;details=next.details;
   parts=bodyCount+lowCount;poses=next.pose;expression=next.face
 };
 upload(scene);
 const rim=gl.createProgram(),mask=gl.createTexture();
 shader(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}`,rim);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D skin;
 uniform float radius;
 out vec4 color;
 void main(){
   vec2 px=1./vec2(textureSize(skin,0)),uv=gl_FragCoord.xy*px;
   if(texture(skin,uv).a>=.999)discard;
   float a=0.;
   vec2 v=vec2(radius,0.);
   for(int i=0;i<12;i++){
     a=max(a,texture(skin,uv+v*px).a);
     v=mat2(.8660254,.5,-.5,.8660254)*v;
   }
   color=vec4(smoothstep(.05,.95,a));
 }`,rim);
 gl.linkProgram(rim);if(!gl.getProgramParameter(rim,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(rim));
 const radius=gl.getUniformLocation(rim,'radius');
 gl.bindTexture(gl.TEXTURE_2D,mask);
 for(let axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 let mw=0,mh=0;
 gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
 renderGPU=(r,u,d,cx,cy,mag)=>{
   gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniformMatrix4fv(U['rig[0]'],false,rig);gl.uniform4fv(U.expr,morph);
   if(rest){
     const sign=rest.sign,id=sign>0?9:11;
     const opacity=ease01(Math.min(rest.t,restLength-rest.t)/15)*(1-rest.exit);
     gl.uniform4f(U.patTip,...point(id,patLandmark([.64,sign*1.11,.068])),opacity);
     gl.uniform3fv(U.patHeel,point(id,patLandmark([.72,sign*.83,.185])))
   }else gl.uniform4f(U.patTip,0,0,0,0);
   gl.uniform4fv(U.bend,bend);gl.uniform4fv(U.ridge,ridge);
   gl.uniform3fv(U.right,r);gl.uniform3fv(U.up,u);gl.uniform3fv(U.viewDir,d);
   gl.uniform2f(U.offset,2*cx/W-1,1-2*cy/H);gl.uniform2f(U.scale,2*mag/W,2*mag/H);
   const cw=canvas.width,ch=canvas.height,px=cw/W;
   if(cw!==mw||ch!==mh){
     mw=cw;mh=ch;gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mw,mh,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   }
   const x=Math.max(0,Math.floor((cx-mag*3.6)*px)),y=Math.max(0,Math.floor((H-cy-mag*3.6)*px));
   const width=Math.min(cw-x,Math.ceil((cx+mag*3.6)*px)-x),height=Math.min(ch-y,Math.ceil((H-cy+mag*4.1)*px)-y);
   if(width<=0||height<=0)return;
   gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,width,height);
   const low=lowCount>0&&isPlay()&&(small||slowGPU);
   gl.uniform1i(U.floorPass,0);
   gl.drawElements(gl.TRIANGLES,low?lowCount:bodyCount,gl.UNSIGNED_INT,low?bodyCount*4:0);
   gl.copyTexSubImage2D(gl.TEXTURE_2D,0,x,y,x,y,width,height);
   gl.drawElements(gl.TRIANGLES,rig[222]>0?ic-parts:details,gl.UNSIGNED_INT,parts*4);
   // Composite the white edge behind the seal, then the soft shadow last.
   gl.enable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
   // Leave a clear margin inside the copied rectangle so a long throw
   // cannot sample a stale silhouette just outside this frame's mask.
   const rad=clip(mag*.047,1.85,6.8)*px,pad=Math.ceil(rad)+1;
   const ax=x?pad:0,ay=y?pad:0;
   gl.scissor(x+ax,y+ay,Math.max(0,width-ax-(x+width<cw?pad:0)),Math.max(0,height-ay-(y+height<ch?pad:0)));
   gl.useProgram(rim);gl.uniform1f(radius,rad);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.scissor(x,y,width,height);
   gl.useProgram(prog);
   if(d[2]>0){gl.uniform1i(U.floorPass,1);gl.drawArrays(gl.TRIANGLES,0,3)}
   gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);
 }
}
let mirrorMotion=false,tipActive=false,tipCooldown=0;
function sample(key,f){
 const obj=clips[key],s=obj.off+clip(f,0,obj.n),j=Math.floor(s),t=s-j;
 const a=j*224,b=a+(t>0?224:0);
 for(let i=0;i<224;i++)rig[i]=poses[a+i]*(1-t)+poses[b+i]*t;
 if(mirrorMotion){
   // Reflect each bone transform about the seal's sagittal plane (S M S).
   // Swap the paired wrists and hind flippers so the tucked side changes
   // too. The skin, spots, eye highlights and camera stay in place.
   for(let j=0;j<208;j+=16){
     for(const i of [1,4,6,7,9,13])rig[j+i]*=-1
   }
   for(let i=144;i<176;i++){
     const tmp=rig[i];rig[i]=rig[i+32];rig[i+32]=tmp
   }
 }
 for(let i=0;i<4;i++)morph[i]=expression[j*4+i]*(1-t)+expression[j*4+i+(t>0?4:0)]*t;
}
function point(idx,p){let i=idx*16;return [0,1,2].map(k=>rig[i+k]*p[0]+rig[i+4+k]*p[1]+rig[i+8+k]*p[2]+rig[i+12+k])}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function line(a,b,color,width){
 ctx.lineWidth=width;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()
}
function circle(p,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(p[0],p[1],r,0,pi*2);ctx.fill()}
function skeleton(r,u,cx,cy,mag){
 const screen=(i,p)=>{const w=point(i,p);return [cx+mag*dot(r,w),cy-mag*dot(u,w)]};
 let pts={};ctx.lineCap='round';
 meta.bones.forEach(([name,parent,a,b],i)=>{
   if(i===13&&rig[220+2]<0)return;
   pts[name]=[screen(i,a),screen(i,b)];
 });
 const edges=[];let ds=clip(mag/100,.7,1.35);
 for(let [name,parent] of meta.bones){
   if(!pts[name])continue;
   let [a,b]=pts[name];
   let color=['胸腹支点','骨盆支点','腹底'].includes(name)?'#fbb65a':'#65f5da';
   if(pts[parent])edges.push([pts[parent][1],a,color]);
   edges.push([a,b,color])
 }
 for(let [a,b] of edges)line(a,b,'#173b46',5*ds);
 for(let [a,b,c] of edges)line(a,b,c,2.45*ds);
 for(let [a,b] of Object.values(pts))for(let p of [a,b]){circle(p,4.35*ds,'#163642');circle(p,2.56*ds,'white')}
}
let W,H,ready=false,tab='play',key='ball',frame=0,rate=1,playing=!reduced.matches,landing=false;
let yaw=62,pitch=13,zoom=1,bones=false,small=false,dirty=true,prevTime=0,raf=0;
let centerX=0,centerY=0,goalX=0,goalY=0,manual=true,hop=null,quiet=0,queue=[],inputDrag=null;
let fixed=false,holdUntil=0,ballFollow=false,phase=0;
const isPlay=()=>tab==='play',isMove=()=>key==='walk'||key==='run';
function avail(){
 if(!isPlay()||$('file').hidden)return [W,H,0,0];
 const box=$('file').getBoundingClientRect(),top=space.getBoundingClientRect().top;
 if(W>780){
   if(box.left>W-box.right)return [Math.max(290,box.left),H,0,0];
   return [Math.max(290,W-box.right),H,box.right,0]
 }
 const cut=Math.min(H*.58,box.bottom-top);
 return [W,H-cut,0,cut]
}
function scale(){
 if(desktop)return petSize;
 if(landing)return Math.min(W/5.22,H/(key==='ball'?4.52:3.58),185);
 if(isPlay()&&small)return Math.min(28,W/13,H/6.8);
 const [w,h]=avail();
 const span=isPlay()?(manual&&key==='walk'?(harp?6.96:6.45):w<620?5.03:6.72):5.58;
 return Math.min(w/span,h/(isPlay()?4.64:key==='ball'?4.71:3.43))*zoom
}
function home(){resetSteering();centerX=goalX=W*(landing?.53:.5);centerY=goalY=H*(landing?.428:.5);hop=null;quiet=0;phase=0}
function layout(){
 W=stage.clientWidth;H=stage.clientHeight;
 if(!W||!H)return;
 const dpr=Math.min(2,window.devicePixelRatio||1,2150/Math.max(W,H));
 for(let el of [canvas,overlay]){el.width=Math.round(W*dpr);el.height=Math.round(H*dpr)}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 if(!desktop)home();repaint()
}
function poseStep(id,t){
 const f=clips[id].off+clips[id].n*t,j=Math.floor(f)*224,u=f%1;
 const read=i=>poses[j+i]*(1-u)+poses[j+i+224]*u;
 return .46*read(12)+.19*read(28)+.35*read(44)
}
function walkWithBall(){
 // Keep the neck and ball on the juggling take. Layer the planted belly,
 // hip, tail and wrist tracks below it, with the same arc on the head and ball.
 let f=clips.walk.off+13*hop.t,i=Math.floor(f)*224,t=f%1;
 let x=poseStep('walk',hop.t);
 const get=k=>poses[i+k]*(1-t)+poses[i+224+k]*t;
 // A shallower shared arc keeps the juggling height and contact timing.
 const trim=get(14)*.66,lift=get(14)-trim;
 for(let b=0;b<14;b++){
   let j=b*16;
   if([0,1,2,7,8,10,12].includes(b)){
     for(let c=0;c<16;c++)rig[j+c]=get(j+c);
     rig[j+12]-=x;rig[j+14]-=trim
   }else if([9,11].includes(b)){
     rig[j+12]+=get(j+12)-x;rig[j+14]+=get(j+14)-trim
   }else rig[j+14]+=lift;
 }
}
// EFFECTS
// STEERING
// REST
function drawAtlas(x,y,m,march){
 const large=['ball','roll','dizzy'].includes(key),width=m*(large?5.7:harp?5.24:4.52);
 const ix=clips[key].off+Math.floor(frame);
 let img=atlas,col=ix%30,row=Math.floor(ix/30);
 if(isPlay()&&(isMove()||isPat(key)||(!manual&&key==='idle'))){
   img=directions;
   const heading=march?Math.atan2(rig[0],rig[1])/rad:yaw;
   const angle=(Math.round(heading/22.5)+16)%16;
   let f=march?(phase%121>=91?0:Math.floor(phase%13)):isMove()?Math.round(13*frame/clips[key].n)%13:0;
   if(isPat(key))f=clips.walk.n+clips[key].off-clips.left.off-['left','right','both'].indexOf(key)+Math.floor(frame);
   if(harp&&key==='idle'&&tipActive&&frame>=62&&frame<73){
     const first=clips.walk.n+clips.left.n+clips.right.n+clips.both.n;
     f=first+Math.round(frame-62)
   }
   col=angle+16*(f%2);row=Math.floor(f/2);
   x+=m*rig[12]
 }
 const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,'rgba(37,63,75,'+(.34/(1+4*Math.max(0,rig[14])))+')');
 shadow.addColorStop(1,'rgba(37,63,75,0)');
 ctx.save();ctx.translate(x,y);ctx.scale(m*1.68,m*.32);
 ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
 ctx.drawImage(img,144*col,112*row,144,112,x-width/2,y-width*56/144-m*(large?1.4:.86),width,width*112/144)
}
let displayedHeading=0,marchAnchor=null,patStart=null;
// Rebase the visible pose into the new local space before lifting a wrist.
// This includes a hop or an interrupted turn whose rotation lives in the rig.
function savePatPose(){
 if(rest)return {rest:{...rest}};
 if(!renderGPU||rig[10]<.12)return null;
 const a=Math.atan2(rig[1],rig[0]),c=Math.cos(a),s=Math.sin(a);
 const start=rig.slice(0,208);
 for(let i=0;i<208;i+=4){
   const x=rig[i]-rig[12]*rig[i+3],y=rig[i+1]-rig[13]*rig[i+3];
   start[i]=c*x+s*y;start[i+1]=c*y-s*x
 }
 return {start,face:morph.slice()}
}
function draw(){
 if(!ready||!W||!H)return;
 const fromAtlas=!renderGPU&&isPlay()&&(isMove()||isPat(key)||(!manual&&key==='idle'));
 const mag=scale(),a=(renderGPU?yaw:fromAtlas?Math.round(yaw/22.5)*22.5:meta.thumbYaw[key]??47)*rad,e=renderGPU?pitch*rad:.265;
 const c=Math.cos(a),s=Math.sin(a),z=Math.cos(e),v=Math.sin(e);
 const r=[s,c,0],u=[-c*v,s*v,z],d=[c*z,-s*z,v];
 sample(key,frame);
 if(harp&&key==='idle'&&isPlay()&&!manual&&!tipActive)morph[1]=0;
 const march=isPlay()&&manual&&key==='walk';
 if(march){
   const f=phase%242,i=Math.floor(f)*208,t=f%1;
   for(let k=0;k<208;k++)rig[k]=bound[i+k]*(1-t)+bound[i+k+208]*t
 }
 if(ballFollow&&hop)walkWithBall();
 if(rest)restPose(rest);
 poseGaze();
 if(patStart&&isPlay()&&!manual&&isPat(key)&&frame<4){
   if(patStart.rest){
     // Unroll first so interpolating into a click cannot flatten the belly.
     const {exit}=patStart.rest;
     const end=rig.slice(0,208),face=morph.slice();
     restPose({...patStart.rest,exit:exit+(1-exit)*Math.min(1,frame/3)});
     const mix=ease01((frame-2)/2);
     for(let j=0;j<208;j++)rig[j]+=mix*(end[j]-rig[j]);
     for(let j=0;j<4;j++)morph[j]+=mix*(face[j]-morph[j])
   }else{
     const mix=1-ease01(frame/4);
     for(let j=0;j<208;j++)rig[j]+=mix*(patStart.start[j]-rig[j]);
     for(let j=0;j<4;j++)morph[j]+=mix*(patStart.face[j]-morph[j])
   }
 }
 // A swivel or the seven-hop demo can carry its own heading inside the
 // pelvis transform. Use the visible heading when a click interrupts it.
 displayedHeading=wrap(a/rad+Math.atan2(rig[1],rig[0])/rad);
 // The approved stride already contains its root displacement. Remove it
 // once before applying the committed two-dimensional ground displacement.
 const root=renderGPU&&isMove()&&!march?(.46*rig[12]+.19*rig[28]+.35*rig[44]):0;
 const [w,h,ox,oy]=avail();
 const direction=key==='ball'?(isPlay()?1.52:1.61):isPlay()?.98:.88;
 const overhead=key==='ball'?2.32:key==='roll'||key==='dizzy'?1.73:1.47;
 const side=Math.min(w/2,mag*(march?(harp?3.4:3.05):(harp?2.46:2.16)));
 const low=Math.min(h*.64,mag*overhead),high=Math.max(low,h-mag*((key==='ball'?1.44:.98)+.53));
 let cx=ox+clip(w*centerX/W,side,w-side)-mag*s*root;
 let cy=oy+clip(h*centerY/H,low,high)+mag*(direction*z-c*v*root);
 marchAnchor=march?[W*(cx-ox+mag*(s*rig[12]+c*rig[13]))/w,H*(cy-oy-mag*(direction*z+u[0]*rig[12]+u[1]*rig[13]))/h]:null;
 if(desktop){
   cx=W*.5-mag*s*root;
   cy=H*.655-mag*c*v*root;
   movePanel()
 }
 ctx.clearRect(0,0,W,H);
 if(key==='load'&&!bones){
   const shift=thinking(r,u,cx,cy,mag);
   if(isPlay())cy+=shift
 }
 if(renderGPU)renderGPU(r,u,d,cx,cy,mag);
 else if(mirrorMotion){
   ctx.save();ctx.translate(2*cx,0);ctx.scale(-1,1);drawAtlas(cx,cy,mag,march);ctx.restore()
 }else drawAtlas(cx,cy,mag,march);
 accents(r,u,cx,cy,mag,march);
 if(bones&&!isPlay())skeleton(r,u,cx,cy,mag);
 if(!isPlay())stamp();

}
// SOUND
let hintTimer,loadTimer;
function hint(s,ms=1600){$('feedback').textContent=s;$('feedback').classList.add('visible');clearTimeout(hintTimer);hintTimer=setTimeout(()=>$('feedback').classList.remove('visible'),ms)}
function sizeIcon(){
 $('size').innerHTML=icon(small?'large':'small');press($('size'),small);
 $('size').title=small?'放大查看':'切换到光标大小'
}
$('size').onclick=()=>{small=!small;sizeIcon();home();if(small&&!(manual&&key==='load'))follow();repaint()};
sizeIcon();
const macControls=/Mac/.test(navigator.platform);
// The names refer to the seal's own left/right in every camera view.
const actions=[
 ['walk','移动','移动鼠标或手指带路',7],
 ['left','左键','单击左键，拍左鳍',8],
 ['right','右键',macControls?'右键拍右鳍，触控板可双指点按':'单击右键，拍右鳍',8],
 ['both','中键','双鳍连拍，也可同时按左右键或双击左键',8],
 ['ball','拖选','按住拖动，或选中一段文字',10],['load','等待','打开右上角的文件',24],
 ['roll','滚轮','滚动滚轮或双指滑动，翻个身再滚回来',16],
 ['call','声音','点一下，听海豹叫一声',11],
 ['turn','轻晃','轻轻来回晃动',14],['dizzy','猛晃','快速摇动鼠标，或顺时针、逆时针画圈',57],['idle','待机','轮换挺胸和微微侧身拍肚皮',2],['sleep','睡觉','停下来，会自己睡着',15]
];
const defaults={idle:19,left:14,right:-14,both:0,call:12,walk:75,run:83,sleep:28,down:28,wake:28,roll:51,dizzy:19,load:17,ball:57};
const moves={},pills={},strips={},arrows=[];
function active(){
 Object.entries(moves).forEach(([id,b])=>press(b,(id==='idle'?!!rest:id===key)||(key==='run'&&id==='walk')||(['down','wake'].includes(key)&&id==='sleep')));
 for(let id of keys)press(pills[id],id===key);
 $('toy').hidden=key==='ball'||!isPlay();
 $('bar').max=clips[key].n-1;
}
function run(b){
 playing=b;
 $('toggle').innerHTML=icon(b?'pause':'play');$('toggle').setAttribute('aria-label',b?'暂停':'播放');
 prevTime=b?(prevTime||performance.now()-16):0;repaint()
}
function setClip(k,f=0,mirror=false){
 rest=null;
 tipActive=false;
 mirrorMotion=mirror;repeatRoll=0;
 key=k;frame=f;active();repaint()
}
function demo(k,once=false){
 trail.length=0;shakeUntil=0;
 manual=true;queue=[];hop=null;quiet=0;ballFollow=false;home();zoom=1;
 yaw=k==='walk'?90:defaults[k]??48;pitch=k==='walk'?9:13;holdUntil=0;
 fixed=!once;
 if(k==='sleep'){queue=['sleep'];setClip('down')}
 else setClip(k);
 run(true)
}
for(const [id,label,tip,f] of actions){
 let b=moves[id]=button('moves',label,()=>{if(id==='idle')restDemo();else demo(id);hint(tip)},'');
 b.title=tip;
 let i=document.createElement('i');i.className='thumb';thumb(i,clips[id].off+f);b.prepend(i)
}
function sheetClip(id,seek=0,play=true,reset=false){
 if(reset){yaw=defaults[id]??50;pitch=14;zoom=1;markDir()}
 setClip(id,seek);run(play)
}
let lastStamp='';
function stamp(){
 let k=Math.min(clips[key].n-1,Math.floor(frame));
 if(lastStamp===key+k)return;
 lastStamp=key+k;
 $('bar').value=k;$('stamp').textContent='第 '+(k+1)+' / '+clips[key].n+' 帧';
 let old=$('rows').querySelector('[aria-current=true]');
 if(old)old.removeAttribute('aria-current');
 let strip=strips[key],el=strip.children[k];
 if(el.hidden)el=strip.children[Math.round(Math.round(k*15/(clips[key].n-1))*(clips[key].n-1)/15)];
 el.setAttribute('aria-current','true')
}
for(let k of keys){
 const data=clips[k];
 pills[k]=button('clips',data.label,()=>sheetClip(k,0,true,true));
 let box=document.createElement('section');box.className='group';
 box.innerHTML='<h2><button>'+data.label+'</button><span>'+data.n+' 帧　'+ +(data.n/30).toFixed(2)+' 秒</span></h2><div class="strip"></div>';
 $('rows').append(box);
 let go=(f,p)=>{sheetClip(k,f,p,true);scrollTo(0,0)};
 box.querySelector('button').onclick=()=>go(0,true);
 let strip=strips[k]=box.lastElementChild;
 for(let f=0;f<data.n;f++){
    const b=document.createElement('button');b.title=data.label+' · 第 '+(f+1)+' 帧';b.setAttribute('aria-label',b.title);
    const i=document.createElement('i');i.className='thumb';thumb(i,data.off+f);b.append(i);b.onclick=()=>go(f,false);strip.append(b)
 }
}
for(let id of keys){
 const strip=strips[id],n=clips[id].n;
 const shots=new Set(Array.from({length:16},(_,i)=>Math.round(i*(n-1)/15)));
 const toggle=document.createElement('button');toggle.className='expand';
 function expand(show){
   strip.classList.toggle('compact',!show);
   Array.from(strip.children).forEach((b,i)=>b.hidden=!show&&n>16&&!shots.has(i));
   toggle.setAttribute('aria-expanded',show);
   toggle.textContent=show?'收起':'全部 '+n+' 帧';
   lastStamp='';repaint()
 }
 if(n>16){
   toggle.onclick=()=>expand(strip.classList.contains('compact'));
   strip.parentNode.querySelector('h2').append(toggle)
 }
 expand(false)
}
function markDir(){for(let [b,deg] of arrows)press(b,Math.abs(wrap(yaw-deg))<.2)}
function aim(deg){yaw=deg;pitch=deg%180===0?24:14;markDir();repaint()}
for(const [i,deg] of [225,180,135,-90,null,90,-45,0,45].entries()){
 let b=button('dirs','',()=>deg===null?resetCamera():aim(deg),'round');
 b.title=['左上','后方','右上','向左','复位','向右','左下','正面','右下'][i];b.setAttribute('aria-label',b.title);
 b.innerHTML=deg===null?icon('reset'):icon('arrow',180-deg);
 if(deg===null)b.id='center';else arrows.push([b,deg])
}
function resetCamera(){yaw=defaults[key]??50;pitch=14;zoom=1;markDir();repaint()}
for(let s of [.25,.5,1]){
 let b=button('speeds',s+'×',()=>{rate=s;for(const el of $('speeds').children)press(el,el===b);repaint()});press(b,s===1)
}
function bonesUI(){
 $('bones').innerHTML=icon('bones')+(bones?'隐藏骨架':'显示骨架');press($('bones'),bones)
}
$('bones').onclick=()=>{bones=!bones;bonesUI();repaint()};
function seek(n){const m=clips[key].n;run(false);frame=(Math.floor(n)+m)%m;repaint()}
$('prev').innerHTML=icon('prev');$('next').innerHTML=icon('next');
$('prev').onclick=()=>seek(frame-1);$('next').onclick=()=>seek(frame+1);
$('bar').oninput=e=>seek(+e.target.value);$('toggle').onclick=()=>run(!playing);
let look;
view.onpointerdown=e=>{look=[e.clientX,e.clientY];view.setPointerCapture(e.pointerId)};
view.onpointermove=e=>{if(!look)return;yaw=wrap(yaw-(e.clientX-look[0])*.52);pitch=clip(pitch+(e.clientY-look[1])*.4,-86,86);look=[e.clientX,e.clientY];markDir();repaint()};
view.onpointerup=view.onpointercancel=view.onlostpointercapture=()=>look=null;
view.ondblclick=resetCamera;
view.onwheel=e=>{e.preventDefault();zoom=clip(zoom*Math.exp(-e.deltaY*.0018),.61,2.45);repaint()};
function page(name,k){
 const was=isPlay();
 landing=name==='home';
 if(!landing&&meta.revision&&gl){
   loadControls();
   if(name!=='play')loadAtlas()
 }
 document.body.classList.toggle('landing',landing);
 document.body.classList.toggle('withDot',landing);
 document.body.classList.remove('tried');
 $('dot').style.cssText='';
 showPartners(false);
 clearTimeout(loadTimer);
 $('volume').hidden=$('file').hidden=true;
 tab=landing?'play':name;bones=tab==='rig';
 for(let id of ['play','sheet','rig'])press($(id+'Tab'),tab===id);
 $('play').hidden=!isPlay();$('sheet').hidden=isPlay();$('size').hidden=!isPlay();$('menu').hidden=true;
 (isPlay()?space:view).prepend(stage);
 inputDrag=null;queue=[];zoom=1;
 bonesUI();layout();
 if(isPlay()){
   demo(k||'idle');
   if(landing)yaw=-49;
   if(!k||k==='idle')follow();
   if(reduced.matches){frame=9;run(false)}
 }
 else if(was||k)sheetClip(k||key,0,!reduced.matches,true);
 else{markDir();repaint()}
 scrollTo(0,0)
}
function switchPage(id){if(location.hash!=='#'+id)location.hash=id;else page(id)}
for(const id of ['play','sheet','rig'])$(id+'Tab').onclick=()=>switchPage(id);
function route(){
 const [dest,k,at]=location.hash.slice(1).split('/');
 page(!dest||dest==='home'?'home':['rig','sheet'].includes(dest)?dest:'play',keys.includes(k)?k:undefined);
 if(!isPlay()&&Number.isInteger(+at)&&+at>=1&&+at<=clips[key].n)seek(+at-1)
}
window.onhashchange=route;
function follow(){
 if(!isPlay())return;
 manual=false;fixed=false;queue=[];hop=null;ballFollow=false;quiet=0;
 setClip('idle');run(true)
}
let lastInput=null,holdPoint=null,headingAtStart=0;
function eventClip(k,finish=true,mirror=false){
 if((key==='turn'||key==='dizzy')&&['turn','dizzy','roll'].includes(k))yaw=displayedHeading;
 if(isPat(k)){
   patStart=savePatPose();
   if(marchAnchor&&!desktop)[centerX,centerY]=marchAnchor;
   yaw=displayedHeading;
   goalX=centerX;goalY=centerY
 }
 releaseGaze();
 holdPoint=lastInput;headingAtStart=yaw;
 manual=false;fixed=false;queue=[];hop=null;quiet=0;ballFollow=false;
 setClip(k,0,mirror);run(true);holdUntil=performance.now()+(finish?clips[k].n/30*1000:220)
}
function localPoint(e){
 const box=space.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top]
}
function target(e){
 if(rest)rest.returning=true;
 if(desktop){aimPointer(e.clientX,e.clientY);goalX=e.clientX;goalY=e.clientY;quiet=0;return}
 const [x,y]=localPoint(e),m=scale();
 const gap=Math.min(W*.4,(harp?2.46:2.16)*m);
 aimPointer(x,y);
 goalX=clip(x,gap,W-gap);
 goalY=clip(y,Math.min(H*.53,(ballFollow?2.3:1.47)*m),H-(ballFollow?1.97:1.51)*m);
 quiet=0
}
// The pointer is a moving target, not a queue of 0.235-unit strides.
// Keep the rig's planting rhythm but let a long throw close the on-screen
// gap during the first impulse. Integration is independent of display Hz.
function walk(dt){
 if(updateRest(dt)){quiet+=dt;return}
 const m=scale(),dx=goalX-centerX,dy=goalY-centerY,d=Math.hypot(dx,dy);
 const fine=clip(m*.045,1.5,4),fastDistance=ballFollow?Math.max(11,m*.31):Math.max(39,m*2.28);
 const far=d>fastDistance;
 const launch=steer(dt,m,d,fine);
 if(launch&&!hop){
    hop={t:far?.10:0,fast:far};
    if(!ballFollow)setClip(far?'run':'walk')
 }
 if(hop){
    const h=hop,start=h.t;
    if(far)h.fast=true;
    const time=start+dt/(h.fast?.212:.29);
    h.t=Math.min(1,time);
    if(start<9.7/13&&h.t>=9.7/13)sound('land',ballFollow?.55:1);
    let gain;
    if(h.fast){
       // Integrate a short rear gather followed by a belly-driven launch.
       // Keep the feet nearly planted on the landing and take up any
       // remaining distance on the next bound if the target keeps moving.
       const travel=u=>.085*u+.018*ease01(u/.31)+.897*ease01((u-.288)/.485);
       gain=1-Math.exp(-(small?7.9:7.3)*(travel(h.t)-travel(start)));
       if(h.t>.79&&d<Math.max(8,.20*m))gain=1;
    }else{
       const track=ballFollow?'walk':key;
       const s=poseStep(track,start)/.235,t=poseStep(track,h.t)/.235;
       gain=s>.999?1:clip((t-s)/(1-s),0,1);
    }
    // A retarget in midair can point behind us. Finish this bounce
    // in place until the new course is in front of the chest.
    gain*=steering.forward;
    centerX+=dx*gain;centerY+=dy*gain;
    if(!ballFollow)frame=h.t*clips[key].n;
    if(h.t>=1){
      if(launch&&d*(1-gain)>fine){
        const fast=d*(1-gain)>fastDistance;
        hop={t:time-1,fast};
        const next=fast?'run':'walk';
        if(!ballFollow){
          if(key!==next)setClip(next);
          frame=hop.t*clips[next].n
        }
      }else{
        hop=null;
        if(!ballFollow){setClip('idle');quiet=0}
      }
    }
 }else if(!ballFollow){
    quiet+=dt;
    if(quiet>=restDelay&&quiet-dt<restDelay&&renderGPU&&!reduced.matches){
      startRest(nextSide);nextSide=!nextSide
    }
    if(quiet>5&&!reduced.matches){eventClip('down');queue=['sleep'];return}
    if(key!=='idle')setClip('idle');
    // The idle take loops every three seconds. Don't repeat the tiny
    // tongue gesture after every pointer pause or midway through a loop.
    const next=frame+dt*30;
    if(frame<60&&next>=60){
      tipActive=harp&&tipCooldown<=0&&quiet>1.5;
      if(tipActive)tipCooldown=12
    }
    frame=next%clips.idle.n
 }
}
let releaseAt=null;
function toss(e){
 if(!ballFollow){
    eventClip('ball',false);ballFollow=true;releaseAt=null;
 }
 target(e)
}
function release(){
 if(!ballFollow)return;
 goalX=centerX;goalY=centerY;releaseGaze();
 releaseAt=[30,57,90].find(f=>f>frame+.05)??90
}
function advance(dt){
 if(desktop)checkDesktopHold();
 tipCooldown=Math.max(0,tipCooldown-dt);
 if(isPlay()&&manual&&key==='walk'){
   const t=phase%121;
   if(t<91&&t%13<9.7&&t%13+30*dt>=9.7)sound('land');
   phase=(phase+30*dt)%242
 }
 if(isPlay()&&!manual&&!ballFollow&&(isMove()||key==='idle')){
   if(reduced.matches){centerX=goalX;centerY=goalY;resetSteering()}
   else walk(dt);
   return
 }
 if(isPlay()&&ballFollow)walk(dt);
 else if(isPlay()&&!manual)easeGaze(dt,0,0,0);
 const before=frame;
 const speed=desktop&&gameInput&&isPat(key)?1.65:!manual&&key==='roll'?1.5:1;
 frame+=dt*30*(isPlay()?speed:rate);
 if(isPlay()){
   if(!manual&&key==='dizzy'){
     const blend=ease01((frame-2)/51);
     const end=mirrorMotion?-defaults.dizzy:defaults.dizzy;
     yaw=wrap(headingAtStart+wrap(end-headingAtStart)*blend)
   }
   cueFrames(key,before,frame);
   if(desktop&&gameInput)finishGamePat();
   if(frame>=clips[key].n&&(fixed||ballFollow))cueFrames(key,0,frame-clips[key].n);
   if(ballFollow&&releaseAt!==null&&frame>=releaseAt){
      releaseAt=null;follow();return
   }
 }
 const n=clips[key].n;
 if(frame>=n){
   frame%=n;
   if(!isPlay())return;
   if(key==='roll'&&repeatRoll){eventClip('roll',true,repeatRoll<0);return}
   if(queue.length){setClip(queue.shift());return}
   if(ballFollow||fixed||key==='sleep')return;
   if(key==='down'){setClip('sleep');return}
   follow()
 }
}
let slowGPU=false,slowFrames=0;
function tick(ms){
 if(desktop&&playing&&!dirty&&prevTime&&ms-prevTime<(steering.busy?13:rest?28:key==='sleep'?80:key==='idle'?45:28)){
   raf=requestAnimationFrame(tick);return
 }
 raf=0;
 if(!ready||document.hidden)return;
 const dt=prevTime?clip((ms-prevTime)/1000,0,.07):0;prevTime=ms;
 if(!slowGPU&&playing&&isPlay()&&!small){
   slowFrames=dt>.046?slowFrames+1:Math.max(0,slowFrames-1);
   if(slowFrames>=5)slowGPU=true
 }
 if(playing&&dt>0)advance(dt);
 if(dirty||playing){draw();dirty=false}
 if(playing&&!raf)raf=requestAnimationFrame(tick)
}
function repaint(){dirty=true;if(!raf&&ready)raf=requestAnimationFrame(tick)}
document.onvisibilitychange=()=>{prevTime=0;if(!document.hidden)repaint()};
window.onresize=layout;
reduced.onchange=()=>{if(reduced.matches)run(false)};
// GESTURES
const touches=new Map();
function moveSpot(e){
 if(desktop||!ready||!isPlay())return;
 const [x,y]=localPoint(e);
 if(e.target.closest('button')||x<0||x>W||y<0||y>H){document.body.classList.remove('withDot');return}
 if(landing)document.body.classList.add('tried');
 document.body.classList.add('withDot');
 $('dot').style.left=x+'px';$('dot').style.top=y+'px'
}
space.addEventListener('pointermove',moveSpot);
space.addEventListener('pointerdown',moveSpot);
space.addEventListener('pointerleave',()=>{if(ready)document.body.classList.remove('withDot')});
// A chord sends pointermove instead of a second pointerdown in browsers.
// Consume it once, and suppress the pending single pat or drag on release.
let chord=false;
function bothPressed(e){
 if(e.pointerType!=='mouse'||(e.buttons&3)!==3)return false;
 if(!chord){
   chord=true;
   if(inputDrag)clearTimeout(inputDrag.long);
   inputDrag=null;eventClip('both')
 }
 return true
}
window.addEventListener('blur',()=>{chord=false});
space.onpointerdown=e=>{
 if(e.target.closest('#doc'))return;
 const toy=e.target.closest('#toy');
 trail.length=0;
 lastInput=[e.clientX,e.clientY];
 chord=false;
 if(bothPressed(e))return;
 if(e.pointerType==='touch')touches.set(e.pointerId,lastInput);
 if(touches.size>1){
   if(inputDrag)clearTimeout(inputDrag.long);
   inputDrag=null;
   if(!dizzyNow())eventClip(touches.size>2?'both':'roll');
   return
 }
 if(e.button!==0||(macControls&&e.ctrlKey)){
   eventClip(e.button===2||e.ctrlKey?'right':'both');e.preventDefault();return
 }
 space.setPointerCapture(e.pointerId);
 inputDrag={id:e.pointerId,x:e.clientX,y:e.clientY,held:false,drag:false};
 if(toy){inputDrag.drag=true;toss(e)}
 else if(e.pointerType==='touch')inputDrag.long=setTimeout(()=>{if(inputDrag&&!inputDrag.drag){inputDrag.held=true;eventClip('right')}},500)
};
space.onpointermove=e=>{
 if(e.target.closest('#doc'))return;
 if(inputDrag&&e.pointerType==='mouse'&&!(e.buttons&1))cancelDrag();
 if(bothPressed(e))return;
 if(chord){if(e.buttons)return;chord=false}
 if(touches.has(e.pointerId)){
    const [x,y]=touches.get(e.pointerId);
    touches.set(e.pointerId,[e.clientX,e.clientY]);
    if(touches.size===2&&key!=='both')scrollSeal(e.clientX-x,e.clientY-y)
 }
 if(touches.size>1)return;
 if(inputDrag){
    if(inputDrag.id!==e.pointerId||inputDrag.held)return;
    if(!inputDrag.drag&&Math.hypot(e.clientX-inputDrag.x,e.clientY-inputDrag.y)>5){
      clearTimeout(inputDrag.long);inputDrag.drag=true;
    }
    if(inputDrag.drag)toss(e);
    return
 }
 if(e.buttons||!isPlay())return;
 lastInput=[e.clientX,e.clientY];
 if(dizzyNow()){target(e);return}
 if(performance.now()<holdUntil&&holdPoint&&Math.hypot(e.clientX-holdPoint[0],e.clientY-holdPoint[1])<(isPat(key)?16:7))return;
 if(!reduced.matches&&shaken(e))return;
 if(!manual&&key==='turn'&&playing&&frame<52){target(e);return}
 if(key==='sleep'||key==='down'){
   target(e);if(Math.hypot(goalX-centerX,goalY-centerY)<scale()*.36){eventClip('wake');return}
 }
 if(manual||(!isMove()&&key!=='idle'))follow();
 target(e)
};
function lift(e){
 chord=false;
 touches.delete(e.pointerId);
 if(!inputDrag||e.pointerId!==inputDrag.id)return;
 const drag=inputDrag;inputDrag=null;clearTimeout(drag.long);
 if(drag.drag)release();
 else if(!drag.held&&e.type!=='pointercancel')eventClip('left')
}
space.onpointerup=space.onpointercancel=lift;
function cancelDrag(){
 if(desktop)return;
 clearTimeout(inputDrag?.long);
 inputDrag=moveFile=null;selecting=chord=false;touches.clear();
 if(ballFollow){releaseAt=null;holdUntil=0;releaseGaze();follow()}
}
space.onlostpointercapture=e=>{if(inputDrag?.id===e.pointerId)cancelDrag()};
window.addEventListener('blur',cancelDrag);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDrag()});
space.oncontextmenu=e=>e.preventDefault();space.onauxclick=e=>e.preventDefault();
space.ondblclick=e=>{if(!e.target.closest('button'))eventClip('both')};
space.onwheel=e=>{
 if(e.ctrlKey)return;
 e.preventDefault();
 const units=e.deltaMode===1?20:e.deltaMode===2?H:1;
 scrollSeal(e.deltaX*units,e.deltaY*units)
};
$('toy').onclick=e=>{if(e.detail===0)demo('ball')};
function openFile(){
 clearTimeout(loadTimer);eventClip('load');$('menu').hidden=true;
 loadTimer=setTimeout(()=>{$('file').hidden=false; if(isPlay()&&key==='load')follow()},650)
}
$('doc').onclick=openFile;
$('doc').oncontextmenu=e=>{
 e.preventDefault();eventClip('right');
 $('menu').style.right='3vw';$('menu').style.top='95px';$('menu').hidden=false
};
$('file').querySelector('.close').onclick=()=>{$('file').hidden=true;release()};
let selecting=false,moveFile=null;
$('text').onpointerdown=()=>selecting=true;
document.addEventListener('selectionchange',()=>{
 const sel=window.getSelection();
 if(!isPlay()||!selecting||!sel?.rangeCount||sel.isCollapsed||!$('text').contains(sel.anchorNode))return;
 const box=sel.getRangeAt(0).getBoundingClientRect();
 toss({clientX:box.left,clientY:box.bottom+80})
});
$('file').querySelector('.line').onpointerdown=e=>{
 if(e.target.tagName==='DIV'){
    const b=$('file').getBoundingClientRect();moveFile=[e.clientX-b.left,e.clientY-b.top];
    e.currentTarget.setPointerCapture(e.pointerId)
 }
};
document.addEventListener('pointermove',e=>{
 if((selecting||moveFile)&&e.pointerType==='mouse'&&!(e.buttons&1))cancelDrag();
 if(moveFile){
   $('file').style.left=clip(e.clientX-moveFile[0],0,W-$('file').offsetWidth)+'px';
   $('file').style.top=clip(localPoint(e)[1]-moveFile[1],0,H-44)+'px';
   toss(e)
 }else if(selecting&&ballFollow&&e.buttons)target(e)
});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{
 if(selecting||moveFile){selecting=false;moveFile=null;release()}
});
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#partners'))showPartners(false);
 if(!e.target.closest('#menu,#doc'))$('menu').hidden=true;
 if(!e.target.closest('#volume,#sound'))$('volume').hidden=true
});
$('menu').onclick=async e=>{
 const id=e.target.dataset.op;if(!id)return;
 $('menu').hidden=true;
 if(id==='open')openFile();
 if(id==='rename'){$('file').hidden=false;$('filename').select()}
 if(id==='copy'){try{await navigator.clipboard.writeText($('text').innerText);hint('已复制')}catch{hint('可在文本里选中并复制')}}
 if(id==='save'){let a=document.createElement('a');a.download=$('filename').value||'扑通.txt';a.href=URL.createObjectURL(new Blob([$('text').innerText],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
};
$('filename').onchange=()=>{$('doc').lastChild.textContent=$('filename').value||'扑通.txt'};
document.onkeydown=e=>{
 if(e.key==='Escape'&&morePets.getAttribute('aria-expanded')==='true'){showPartners(false);morePets.focus();return}
 if(e.key==='Escape'){$('volume').hidden=$('file').hidden=$('menu').hidden=true;if(isPlay()){home();follow()}else resetCamera();return}
 if(e.target.isContentEditable||e.target.tagName==='INPUT'||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();run(!playing)}
 if(!isPlay()&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();seek(frame+(e.key==='ArrowRight'?1:-1))}
};
// Render a new transparent atlas directly from the camera selected in
// the sheet. Do not include the skeleton overlay or any page graphics.
let exporting=false;
$('saveSheet').onclick=async()=>{
 if(exporting||!ready)return;
 const save=$('saveSheet'),id=key,{n,label,off}=clips[id],direction=yaw,el=pitch;
 const w=256,h=216,cols=Math.ceil(Math.sqrt(n*h/w)),rows=Math.ceil(n/cols);
 const surface=document.createElement('canvas');surface.width=cols*w;surface.height=rows*h;
 const dest=surface.getContext('2d');
 const resume=playing;run(false);exporting=true;save.disabled=true;
 try{
   for(let f=0;f<n;f++){
     if(key!==id||isPlay())return;
     const x=(f%cols)*w,y=Math.floor(f/cols)*h;
     if(!gl){
       const j=off+f;
       dest.drawImage(atlas,144*(j%30),112*Math.floor(j/30),144,112,x,y,w,h);
     }else{
       const prev=[W,H,canvas.width,canvas.height];
       const a=direction*rad,e=el*rad,c=Math.cos(a),s=Math.sin(a),v=Math.sin(e),z=Math.cos(e);
       sample(id,f);
       W=canvas.width=w;H=canvas.height=h;
       const m=w/(id==='ball'?5.5:4.85),root=isMove()?poseStep(id,f/n):0;
       const chest=id==='ball'?1.57:.91;
       try{
          renderGPU([s,c,0],[-c*v,s*v,z],[c*z,-s*z,v],.5*w-m*s*root,.5*h+m*(chest*z-c*v*root),m);
          dest.drawImage(canvas,x,y)
       }finally{[W,H,canvas.width,canvas.height]=prev;draw()}
     }
     if(f%4===0){save.textContent=f+1+' / '+n;await new Promise(requestAnimationFrame)}
   }
   const blob=await new Promise(ok=>surface.toBlob(ok));
   if(!blob)throw Error('PNG encoding');
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download='扑通·'+label+'·'+n+'帧·'+cols+'列.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 }finally{save.disabled=false;save.textContent='导出帧表';exporting=false;if(key===id&&!isPlay())run(resume)}
};
// DESKTOP_PLAYER
// PREVIEW_LINK
async function init(){
 if(location.pathname.includes('.app/Contents/Resources/')){
    $('macGet').hidden=$('winGet').hidden=true
 }
 if(/Win/.test(navigator.platform)){$('macGet').before($('winGet'));$('homeMac').before($('homeWin'))}
 try{
   if(!meta.revision&&!desktop)loadAtlas();
   await setup();
   markSpecies();
   $('status').hidden=true;ready=true;if(desktop){startDesktop();return}route();linkPreview();
   if(meta.revision){
     requestAnimationFrame(()=>$('poster')?.remove());
     if(gl)setTimeout(refine,650)
   }
   if(!gl)hint('正在用预渲染帧播放，三维旋转需要 WebGL 2',3500)
 }catch(err){if(desktop)desktop.postMessage({error:String(err)});console.error(err);$('status').textContent='载入失败 · '+err.message}
}
init()
