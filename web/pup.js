// Rest-space sculpt shared by the player, the thumbnail baker and Blender.
// Apply to the lids, eyeballs and muzzle as well as their expression targets.
const pupFalloff=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
// Smooth offsets from the authored dorsal stations (one every 0.1 units).
// The crown, nape and back have one continuous tangent even when the head lifts.
const pupDorsal=[
 // Tail root to haunch. The original spotted back rises more abruptly.
  -.008,-.017,-.023,-.021,-.019,-.005,-.103,-.197,-.237,-.269,-.262,
  -.251,-.231,-.213,-.193,-.169,-.143,-.12,-.099,-.083,-.069,
 // Belly through shoulders and crown.
  -.062,-.057,-.048,-.04,-.033,-.02,-.013,-.008,-.010,-.014,
  -.024,-.039,-.056,-.070,-.082,-.099,-.105,-.073,-.022,0,0
];
const pupFaceShift=.195,pupFaceDrop=.072;
function pupLift(x){
 const r=Math.max(1,Math.min(pupDorsal.length-2.001,x*10+20.5)),j=Math.floor(r),t=r-j;
 const a=pupDorsal[j-1],b=pupDorsal[j],c=pupDorsal[j+1],d=pupDorsal[j+2];
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
// Ease the brow and chin towards a shared ellipsoid. Leave the eye
// sockets and whisker pads in relief along the middle of the face.
function pupRound(x,y,z,tag=6){
 if(x<=1.08)return [x,y,z];
 const s=pupFalloff,front=s(1.08,1.63,x);
 const dx=x-1.21,dz=z-.678,upper=dz>0;
 const rx=upper ? .745 : .825,rz=upper ? .607 : .586;
 const temple=s(.32,.52,Math.abs(y));
 const ry=upper ? .726 : .746;
 const r=Math.sqrt((dx/rx)**2+(y/ry)**2+(dz/rz)**2);
 const cap=upper ? s(.822-.091*temple,.936-.032*temple,z) : s(.534,.321,z);
 // The whiskers follow the pads, but keep their free ends curved.
 const k=tag===2 ? 0 : .94*front*cap*(1/Math.max(.75,r)-1);
 // Nearly rigid translation throughout each orbit, including the lids.
 const brow=.035*s(.485,.605,z)+.056*s(.195,0,Math.abs(y))*s(.62,.805,z);
 const snout=.036*s(1.877,2.04,x);
 return [x+dx*k+front*(1-cap)*(brow-snout),y*(1+k),z+dz*k]
}
function pupShape(x,y,z,tag){
 if(tag===4)return [x,y,z];
 const s=pupFalloff,u=Math.abs(y),side=Math.sign(y);
 const head=s(.43,1.59,x),mask=s(1.38,1.68,x),neck=s(.54,1.48,x);
 const face=s(1.48,1.80,x);
 const cheek=s(.085,.59,z)*s(1.45,.89,z);
 const orbit=mask*s(.774,.865,z)*s(1.33,1.03,z)*s(.06,.145,u)*s(.445,.30,u);
 const lip=s(.525,.675,z)*s(.89,.727,z)*s(.396,.226,u)*face;
 const p=(u-.119)/.113,t=(z-.742)/.107;
 const pads=Math.exp(-p*p-t*t)*face;
 const hip=s(-.10,-1.74,x),shoulder=s(.03,1.42,x);
 const extension=pupFaceShift*shoulder-.108*hip;
 const throat=s(.79,1.60,x)*s(.035,.55,z)*s(.845,.51,z);
 let px=x+extension-.068*head-.075*face+.025*s(.9,1.24,z)*s(1.07,1.53,x)+.025*pads+.092*throat+.014*mask*cheek;
 // Draw the flank in before the tail, keeping the two blades distinct.
 const hipTrim=.22*s(-.18,-1.54,x)*s(-1.7,-1.21,x);
 const width=.906-.084*neck-hipTrim;
 const preserve=s(1.2,1.65,x)*s(.655,.291,u);
 const taper=width+(1-width)*preserve;
 let py=y*(1+.024*s(.01,.38,z)+neck*(.164+.191*cheek))*taper;
 py+=side*(.003+.127*(u-.226))*orbit;
 // Keep the upper face round where the sloping back meets the brow.
 const rear=s(-1.91,-1.34,x)*s(-.12,-.93,x);
 const top=s(.07,Math.max(.32,1.37*s(-1.94,-.64,x)),z);
 const back=pupLift(x)*top+.015*s(1.33,1.62,x)*s(1.93,1.72,x)*s(.61,.89,z)*s(1.28,.99,z);
 const base=(.048*rear+.016*s(-.15,-1.13,x)*s(-1.79,-1.15,x))*s(.54,.04,z);
 let pz=z+back+base-.069*throat-.117*head*s(.14,.71,z)*s(1.38,1.01,z)
   +(.537*(z-.945)+.179*(u-.226)+.030)*orbit
   +(.052-.029*s(.842,.787,z))*lip*s(.076,.198,u)-.006*pads+.022*lip;
 // Bury the ends of the lip seam in the pads, leaving a short mouth.
 if(tag===3)px-=.014*s(.022,.088,u)*s(.73,.714,z)*face;
 if(tag===5){
   // Keep the tongue just in front of the lower jaw as the chin rounds.
   const line=.693+.017*Math.exp(-((u/.055)**2))+.014*(u/.183)**4;
   const arch=1-s(.005,.144,u);
   const depth=Math.max(0,line-z-.002);
   px+=.012*arch+(.20+.17*arch)*depth;
   py*=.55+.26*s(.005,.13,depth);
   pz+=.022*s(.00,.131,u)
 }
 if(tag===2){
   const h=Math.max(0,u-.18);py-=side*.33*h;pz-=.23*h*h;
   if(z<.89){
     // Let the free ends follow the natural arc of each whisker.
     const arc=z-.111+.051*s(.072,.24,u)-.096*h-.16*h*h;
     pz+=(arc-pz)*s(.187,.359,u)
   }
 }
 return pupRound(px,py,pz-pupFaceDrop*shoulder*s(.105,.61,z),tag)
}
function pupTint(x,y,z,tag,p){
 const s=pupFalloff,u=Math.abs(y),a=s(1.36,1.717,x);
 if(tag===1)return [16,16,23];
 if(tag===2){
   const light=z>.93?1:s(.106,.39,u);
   return [113+102*light,109+102*light,111+95*light]
 }
 if(tag===3){
   if(x<0||u>.64)return [182,169,154];
   if(z>.78&&u<.10)return [10,11,17];
   if(z>.835)return z>.94?[50,46,49]:[93,92,93];
   if(z<.715&&x>1.8){
     const fade=s(.010,.070,u);
     return [37+43*fade,33+45*fade,40+43*fade]
   }
   if(z>.715&&u>.034)return [69,65,68];
   return [76,69,75]
 }
 const g=(p,q)=>Math.exp(-p*p-q*q);
 const ice=(1-s(.04,.84,z))*.71+s(1.6,2.18,-x)*.24;
 let r=252-ice*16,b=236+ice*5,h=248-ice*11;
 if(a>0){
   const tint=(v,R,G,B)=>{v*=a;r+=(R-r)*v;h+=(G-h)*v;b+=(B-b)*v};
   const orbit=g((u-.226)/.110,(z-.946)/.097);
   tint(.57*orbit+.095*g((u-.227)/.167,(z-.95)/.147),117,113,112);
   tint(.42*g((u-.115)/.024,(z-1.073+.20*(u-.115))/.023),96,91,86);
   tint(.36*g((u-.296)/.119,(z-.821)/.058),242,193,176);
   // A continuous grey muzzle beneath the nose, with a pair of fuller
   // whisker pads and a softer lower lip. Work in the sculpted rest pose.
   const d=Math.sqrt(p[1]*p[1]+.00018),height=p[2];
   const pad=Math.hypot((d-.114)/.12,(height-.55)/.107);
   const bridge=Math.hypot(d/.11,(height-.599)/.117);
   const chin=Math.hypot(d/.106,(height-.49)/.043);
   const fur=Math.min(pad,bridge,chin);
   tint(.48*s(1.48,.58,fur),158,153,153);
   tint(.84*s(1.21,.51,fur),113,111,114);
   tint(.65*g(d/.154,(height-.58)/.083),74,71,78);
   tint(.43*g(d/.114,(height-.473)/.031),162,157,154);
   const mouth=.693+.017*Math.exp(-((u/.055)**2));
   tint(.74*g(u/.080,(z-mouth)/.012),37,31,37);
   tint(.80*g(u/.038,(z-mouth+.005)/.010),28,25,31);
   tint(.39*g(u/.072,(z-.834)/.056),87,85,87);
   const nose=Math.hypot(y/(.026+.055*s(.771,.865,z)),(z-.829)/.055);
   tint(s(1.09,.815,nose),32,31,37);
   tint(.53*s(1,.65,nose)*g(y/.051,(z-.85)/.010),101,104,111)
 }
 return [r,h,b]
}
function sculptNormal(shape,x,y,z,nx,ny,nz,tag,p){
 // Inverse transpose of the local sculpt Jacobian.
 const h=.0004,A=shape(x+h,y,z,tag),B=shape(x,y+h,z,tag),C=shape(x,y,z+h,tag);
 const a=A[0]-p[0],b=B[0]-p[0],c=C[0]-p[0],
       d=A[1]-p[1],e=B[1]-p[1],f=C[1]-p[1],
       g=A[2]-p[2],j=B[2]-p[2],k=C[2]-p[2];
 const X=(e*k-f*j)*nx+(f*g-d*k)*ny+(d*j-e*g)*nz,
       Y=(c*j-b*k)*nx+(a*k-c*g)*ny+(b*g-a*j)*nz,
       Z=(b*f-c*e)*nx+(c*d-a*f)*ny+(a*e-b*d)*nz;
 const m=Math.sqrt(X*X+Y*Y+Z*Z)||1;
 return [X/m,Y/m,Z/m]
}
// The tongue has its own small rounded mesh on the head joint. Positive
// jaw control opens the mouth, negative travel extends only the tongue.
function pupTongue(){
 const base=[],tip=[],normals=[],colors=[],indices=[];
 const rows=14,cols=28;
 for(let i=0;i<=rows;i++){
   const phi=Math.PI*(i/rows-.5),radius=Math.cos(phi),nz=Math.sin(phi);
   for(let j=0;j<cols;j++){
     const a=j*2*Math.PI/cols,nx=radius*Math.cos(a),ny=radius*Math.sin(a);
     const groove=Math.exp(-((ny/.11)**2))*pupFalloff(-.93,.1,nz);
     base.push(pupRound(pupFaceShift+1.747+.027*nx,.045*ny,.583-pupFaceDrop+.008*nz));
     tip.push(pupRound(pupFaceShift+1.801+.029*nx-.041*nz-.001*groove,.053*ny,.565-pupFaceDrop+.032*nz));
     const v=1/Math.hypot(nx,ny*.8,nz*1.13+nx*1.4);
     normals.push([nx*v,ny*.8*v,(nz*1.13+nx*1.4)*v]);
     const light=1-.042*groove-.52*pupFalloff(-.21,.45,nz);
     colors.push([218*light,123*light,127*light]);
     if(i<rows){
       const m=i*cols+j,k=i*cols+(j+1)%cols;
       if(i>0)indices.push(m,k,k+cols);
       if(i<rows-1)indices.push(m,k+cols,m+cols)
     }
   }
 }
 return {base,tip,normals,colors,indices}
}
function makePup(source){
 const tongue=pupTongue();
 const attrs=source.attrs.map(([a,n])=>{
   const data=new a.constructor(a.length+n*tongue.base.length);
   data.set(a);return [data,n]
 });
 const [[pos],[norm],[col],[delta]]=attrs;
 const count=source.attrs[0][0].length/3;
 for(let i=0,v=0,t=0;i<count;i++,v+=3,t+=4){
   const tag=col[t+3];if(tag===4)continue;
   const x=pos[v]/13000,y=pos[v+1]/13000,z=pos[v+2]/13000;
   const p=pupShape(x,y,z,tag),n=sculptNormal(pupShape,x,y,z,norm[v],norm[v+1],norm[v+2],tag,p);
   const rgb=tag===5?null:pupTint(x,y,z,tag,p);
   const target=delta[t]||delta[t+1]||delta[t+2]?pupShape(x+delta[t]/20000,y+delta[t+1]/20000,z+delta[t+2]/20000,tag):null;
   for(let j=0;j<3;j++){
     pos[v+j]=Math.round(p[j]*13000);norm[v+j]=Math.round(n[j]*127);
     if(rgb)col[t+j]=Math.round(rgb[j]);
     if(target)delta[t+j]=Math.round((target[j]-p[j])*20000)
   }
 }
 for(let i=0;i<tongue.base.length;i++){
   const j=count+i;
   for(let k=0;k<3;k++){
     pos[3*j+k]=Math.round(tongue.base[i][k]*13000);
     norm[3*j+k]=Math.round(tongue.normals[i][k]*127);
     col[4*j+k]=Math.round(tongue.colors[i][k]);
     delta[4*j+k]=Math.round((tongue.tip[i][k]-tongue.base[i][k])*20000)
   }
   col[4*j+3]=6;
   attrs[4][0][4*j]=6;attrs[5][0][4*j]=1024
 }
 // Preserve the two body LODs and put the tongue before the optional ball.
 const end=source.bodyCount+source.lowCount+source.details;
 const index=new Uint32Array(source.index.length+tongue.indices.length);
 index.set(source.index.subarray(0,end));
 index.set(tongue.indices.map(i=>i+count),end);
 index.set(source.index.subarray(end),end+tongue.indices.length);
 const pose=source.pose.slice();
 // Ease the nod as the rounded underside reaches the floor. The chin
 // reference is in head-bone space, before applying this correction.
 for(const {off,n} of [clips.down,clips.sleep,clips.wake]){
   for(let frame=0;frame<=n;frame++){
     const m=(off+frame)*224+6*16;
     const chin=pose[m+2]*1.69+pose[m+6]*.35+pose[m+10]*.26+pose[m+14];
     pose[m+14]+=.104*pupFalloff(.23,-.052,chin)
   }
 }
 fitPupBall(attrs,pose,clips.ball.off);
 const face=source.face.slice();
 // A brief peek between two blinks, with a slightly slower withdrawal.
 for(let f=60;f<=74;f++){
   face[4*(clips.idle.off+f)+1]=-pupFalloff(60,65,f)*pupFalloff(74,68,f)
 }
 return {...source,attrs,index,details:source.details+tongue.indices.length,pose,face}
}
// The ball has a new tangent at the higher forehead. Preserve the flight arcs.
function fitPupBall(attrs,pose,offset){
 const [[pos],,[col],,[joints],[weights],[last]]=attrs;
 const contact=[];
 for(const frame of [0,30,57,90]){
   const o=(offset+frame)*224;
   const cx=pose[o+220]+pupFaceShift-.058,cy=pose[o+221];let height=0;
   for(let v=0,t=0,i=0;v<pos.length;v+=3,t+=4,i++){
     if(col[t+3]!==0||pos[v]<12000||pos[v+2]<11000||Math.abs(pos[v+1])>6700)continue;
     const x=pos[v]/13000,y=pos[v+1]/13000,z=pos[v+2]/13000;
     let X=0,Y=0,Z=0,w=0;
     for(let k=0;k<5;k++){
       let f=k===4?last[i]%2048:weights[t+k];if(!f)continue;
       let b=o+16*(k===4?Math.floor(last[i]/2048):joints[t+k]);w+=f;
       X+=f*(pose[b]*x+pose[b+4]*y+pose[b+8]*z+pose[b+12]);
       Y+=f*(pose[b+1]*x+pose[b+5]*y+pose[b+9]*z+pose[b+13]);
       Z+=f*(pose[b+2]*x+pose[b+6]*y+pose[b+10]*z+pose[b+14])
     }
     const h=.378**2-(X/w-cx)**2-(Y/w-cy)**2;
     if(h>0)height=Math.max(height,Z/w+Math.sqrt(h))
   }
   contact.push([frame,height+.0015-pose[o+222]])
 }
 for(let f=0;f<=90;f++){
   const i=f<30?0:f<57?1:2,[a,h]=contact[i],[b,k]=contact[i+1],o=(offset+f)*224;
   pose[o+220]+=pupFaceShift-.058;pose[o+222]+=h+(k-h)*(f-a)/(b-a)
 }
}
