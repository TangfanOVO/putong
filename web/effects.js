// Accents are in screen space, attached to the projected wrist or head.
// Their phase is the animation frame, so scrubbing and slow playback agree.
const isPat=k=>k==='left'||k==='right'||k==='both';
const ease01=t=>{t=clip(t,0,1);return t*t*(3-2*t)};
function accents(r,u,cx,cy,m,march){
 if(bones&&!isPlay())return;
 const unit=Math.max(44,m),sky='#5eb8d2',ink='white';
 function project(i,p){
   const w=bentPoint(point(i,p),p),z=w[2],d=morph[3],a=Math.min(.095,d);
   if(a>0)w[2]-=Math.min(.92*z,d)-Math.max(0,a-Math.abs(.92*z-d))**2/(4*a);
   return [cx+m*dot(r,w),cy-m*dot(u,w)]
 }
 function spray(x,y,dir,t,size,behind=false){
   if(t<0||t>=1)return;
   ctx.save();
   if(behind&&!renderGPU)ctx.globalCompositeOperation='destination-over';
   ctx.translate(x,y);ctx.scale(dir*size,size);
   ctx.globalAlpha=1-ease01((t-.45)/.55);
   ctx.beginPath();ctx.ellipse(0,0,.10+.35*t,.031+.095*t,0,0,2*pi);
   ctx.strokeStyle=ink;ctx.lineWidth=.037*(1-.6*t);ctx.stroke();
   for(let i=0;i<4;i++){
     const a=-1.36+i*.47,len=.18+.5*t-.065*(i%2);
     const px=len*Math.cos(a),py=len*Math.sin(a)+.38*t*t;
     ctx.save();ctx.translate(px,py);ctx.rotate(a+.7*t);
     ctx.beginPath();ctx.ellipse(0,0,(.093-.014*i)*(1-.7*t),.03,0,0,2*pi);
     ctx.lineWidth=.028;ctx.strokeStyle=ink;ctx.stroke();ctx.fillStyle=i%2?sky:ink;ctx.fill();ctx.restore()
   }
   ctx.restore();
   if(behind&&renderGPU){
     // Knock out only the pixels occluded by the rendered seal.
     ctx.save();ctx.globalCompositeOperation='destination-out';
     ctx.drawImage(canvas,0,0,W,H);ctx.restore()
   }
 }
 ctx.save();ctx.lineJoin=ctx.lineCap='round';
 if(key==='sleep'||key==='down'||key==='wake')snore(r,u,cx,cy,m);
 if(rest&&!rest.returning){
   const {t,sign,side}=rest;
   for(const beat of beats){
     const phase=(t-beat)/7;
     if(phase<0||phase>=1)continue;
     const [x,y]=project(sign>0?9:11,patLandmark([.64,sign*1.115,.066]));
     const dir=sign*(r[1]>=0?1:-1);
     ctx.save();ctx.translate(x,y);
     ctx.globalAlpha=1-ease01(phase);
     for(let j=-1;j<=1;j++){
       const a=(side?1.12:-1.14)+j*.79;
       const dx=-dir*Math.cos(a),dy=Math.sin(a);
       const b=unit*(.069+.25*phase),l=b+unit*(.115-.043*Math.abs(j));
       ctx.beginPath();ctx.moveTo(dx*b,dy*b);ctx.lineTo(dx*l,dy*l);
       ctx.lineWidth=.063*unit;ctx.strokeStyle='rgba(79,102,134,.42)';ctx.stroke();
       ctx.lineWidth=.038*unit;ctx.strokeStyle=ink;ctx.stroke()
     }
     ctx.restore()
   }
 }
 if(isPat(key)){
   const again=key==='both'&&frame>14,t=frame-(again?21:11);
   for(const sign of [1,-1]){
     if(sign===1&&key==='right'||sign===-1&&key==='left')continue;
     const i=sign===1?9:11,p=[sign===1?.62:.7,sign*1.13,.055];
     const [x,y]=project(i,p),dir=sign*(r[1]>=0?1:-1);
     // A flipper on the far side can disappear behind the body. Keep
     // its splash below the visible belly rather than drawing on the fur.
     const hidden=sign*r[0]>.42&&Math.abs(x-cx)<1.55*m;
     if(t>=-6&&t<0&&!hidden){
       ctx.globalAlpha=ease01((t+6)/2)*ease01(-t);
       for(let j=0;j<2;j++){
         const a=dir*(.12+.09*j)*unit,dy=(.21-.072*j)*unit;
         ctx.beginPath();ctx.moveTo(x+a,y+dy*.6);
         ctx.quadraticCurveTo(x+1.85*a,y-.1*dy,x+a*.86,y-dy);
         ctx.strokeStyle=j?sky:ink;ctx.lineWidth=unit*(j?.025:.041);ctx.stroke()
       }
       ctx.globalAlpha=1
     }
     if(hidden)spray(x,Math.max(y,cy+.295*m),dir,t/6.7,unit*.83,true);
     else spray(x,y,dir,t/6.7,unit)
   }
 }
 if(isMove()){
   const t=march?(phase%121<91?phase%13:0):frame/clips[key].n*13;
   if(t>=9.7){
     const a=(t-9.7)/3.3;
     for(let s of [-1,1]){
       const [x,y]=project(0,[-.94,s*.72,0]),dir=Math.sign(-r[0]*.94+s*r[1]*.72)||s;
       ctx.globalAlpha=.94*(1-ease01(a));
       for(let j=0;j<3;j++){
         const dx=unit*dir*(.16+.19*j+a*.34),dy=unit*(.045-j*.042-a*(.15+j*.047));
         line([x+dx,y+dy],[x+dx+dir*unit*(.13-.031*j),y+dy-unit*.044*j],j===1?sky:ink,unit*.045)
       }
     }
   }
 }
 if(key==='dizzy'&&frame>16){
   const t=frame,show=ease01((t-16)/12)*ease01((89-t)/12);
   const [x,y]=project(6,[1.37,0,.88]);
   const x0=clip(x,unit*.83,W-unit*.83),y0=clip(Math.min(y-m*.83,cy-m*1.88)-.15*unit,.34*unit,H-.34*unit);
   ctx.globalAlpha=show;
   for(let j=0;j<5;j++){
     const a=(mirrorMotion?1:-1)*t*.139+2*pi*j/5,b=Math.sin(a);
     ctx.save();ctx.translate(x0+unit*.66*Math.cos(a),y0+unit*.17*b);
     ctx.rotate(a*.53);
     const h=show*unit*(.107+.021*b+.015*(j%2));ctx.beginPath();
     for(let k=0;k<10;k++){
       const q=k*pi/5,len=k%2?h*.5:h;
       ctx.lineTo(len*Math.sin(q),-len*Math.cos(q))
     }
     ctx.closePath();ctx.strokeStyle=ink;ctx.lineWidth=unit*.043;ctx.stroke();
     ctx.fillStyle=j%2?'#ffb444':'#ffd368';ctx.fill();ctx.restore()
   }
 }
 ctx.restore()
}

// Four little breaths overlap in a 72-frame cycle. Anchor to the projected
// skull, but draw in screen space so the letters never turn away with it.
function snore(r,u,cx,cy,m){
 const asleep=key==='down'?ease01((frame-18)/9):key==='wake'?1-ease01(frame/7):1;
 if(!asleep)return;
 const clock=key==='down'?frame-27:frame;
 const size=clip(m*.32,14,30);
 const side=r[0]<-.05?-1:1;
 const face=dot(r,point(6,[1.42,0,.96]));
 const origin=cx+m*face+side*Math.max(m*.18,size*.5);
 const dir=origin+side*size*3.3>W||origin+side*size*3.3<0?-side:side;
 const x0=clip(origin,size*.65,W-size*.65);
 const cheek=.46*ease01(Math.abs(r[0])/.55)*ease01(.68-u[0]*3);
 const y0=cy-m*(1.51*Math.abs(u[2])+1.27*Math.abs(u[0])-cheek)-size*.36;
 const rise=clip(y0-size*.65,size*1.35,size*2.25);
 const y=clip(y0,rise+size*.65,H-size*.65);
 for(let i=0;i<4;i++){
   const t=((clock/72+i*.25+1.13)%1);
   const h=size*(.53+.52*t);
   const a=asleep*ease01(t/.14)*ease01((1-t)/.25);
   const x=x0+dir*size*(2.78*t+.08*Math.sin(t*pi*2));
   if(a<.01)continue;
   ctx.save();
   ctx.translate(x,y-rise*t-size*.085*Math.sin(t*3*pi));
   ctx.rotate(dir*(.22*Math.sin(3*pi*t)-.15));
   ctx.globalAlpha=a;
   ctx.beginPath();ctx.moveTo(-.32*h,-.36*h);ctx.lineTo(.32*h,-.36*h);
   ctx.lineTo(-.32*h,.36*h);ctx.lineTo(.32*h,.36*h);
   ctx.strokeStyle='white';ctx.lineWidth=.225*h+2*clip(h*.102,1.2,3);ctx.stroke();
   const shade=Math.round(26+120*t*t);
   ctx.strokeStyle='rgb('+shade+','+(shade+4)+','+(shade+10)+')';ctx.lineWidth=.225*h;
   ctx.stroke();ctx.restore()
 }
}

const ringShades=['#d0d0d0','#b8b8b8','#9d9d9d','#828282','#666666','#494949','#303030','#131313'];
// The marker lives in the screen plane, above the highest visible point
// of the entire seal. Reserve its diameter even at the top of the stage.
function thinking(r,u,cx,cy,m){
 const f=clip(frame/3,0,meta.crest.length-1),i=Math.floor(f);
 const height=j=>Math.max(...meta.crest[j].map(p=>dot(u,p)));
 const top=m*(height(i)*(1-f+i)+height(Math.ceil(f))*(f-i));
 const radius=clip(m*.18,8.8,24),rim=clip(radius*.125,1.1,2.8),outer=radius*1.41+rim;
 const gap=clip(m*.107,5.6,15)+clip(m*.047,1.85,6.8);
 const x=clip(cx+.59*m*dot(r,point(6,[1.38,0,1.25])),outer+2,W-outer-2);
 const y=cy-top-outer-gap,dy=Math.max(0,outer+2-y);
 ctx.save();ctx.translate(x,y+dy);ctx.lineCap='round';
 const px=ctx.getTransform().a;
 ctx.shadowBlur=px*rim*.8;ctx.shadowOffsetY=px*rim*.25;
 for(let j=0;j<8;j++){
   const a=2*pi*(frame/24+j/8),lead=j/7;
   const x=Math.cos(a)*radius,y=Math.sin(a)*radius;
   const half=.135+.075*lead;
   const a0=[x*(1-half),y*(1-half)],a1=[x*(1+half),y*(1+half)];
   const width=radius*(.33+.075*lead);
   ctx.shadowColor='rgba(0,0,0,.12)';
   line(a0,a1,'#fff',width+2*rim);
   ctx.shadowColor='transparent';
   line(a0,a1,ringShades[j],width)
 }
 ctx.restore();return dy
}
