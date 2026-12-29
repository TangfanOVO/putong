// Both the long and the compact rigs are sculpted once in the bind pose.
// Keep the original buffers for the whitecoat. The follicles, whiskers,
// nasal groove and lip follow the same continuous surface as the fur.
const mouthCorner=.195;
function lipHeight(y){
 return .673+.031*Math.exp(-((y/.060)**2))+.043*(y/mouthCorner)**4
}
function lipDepth(y){return 1.894-1.95*y*y}
function jawDrop(y){
 // A short chin between two sloping sides. Soften the transition to
 // the corners without turning the whole lower jaw into a semicircle.
 const inset=u=>.5*(u+Math.hypot(u,.019));
 const u=Math.min(mouthCorner,Math.abs(y));
 const slope=inset(u-.061)/inset(mouthCorner-.061);
 return lipHeight(u)-.531-(lipHeight(mouthCorner)-.531)*slope
}
function muzzleShape(x,y,z,tag){
 const s=pupFalloff,u=Math.abs(y);
 const mid=Math.sqrt(y*y+.00036);
 const pad=Math.exp(-(((mid-.129)/.121)**2+((z-.767)/.108)**2));
 const nose=Math.exp(-((y/.076)**2+((z-.821)/.088)**2));
 const front=s(1.59,1.81,x)*s(.934,.856,z)*s(.49,.65,z)*s(.343,.235,u);
 const top=.693+.017*Math.exp(-((y/.055)**2))+.014*(u/.183)**4;
 const d=z-top;
 const lip=s(.284,.193,u)*s(-.130,-.032,d)*s(.061,.005,d);
 // Broaden the shoulders of the pads and bring their peaks back
 // towards the lip. Keep the nose leather on the same curved surface.
 const cap=1.937-2.10*y*y-4.1*(z-.766)**2;
 const shape=s(.026,.135,u)*s(.32,.226,u)*s(.68,.754,z)*s(.905,.854,z);
 const round=.011*pad-.021*nose+.027*s(.809,.894,z)*s(.308,.045,u)+.77*shape*(cap-x);
 const under=s(-.016,-.051,d)*s(-.112,-.051,d);
 let dx=round+lip*(lipDepth(y)+.68*d-x-round)+.005*under;
 const dz=lip*(lipHeight(Math.min(.196,u))-top)+.16*(z-.77)*pad*(1-lip);
 if(tag===3&&z<.715)dx+=.003;
 if(tag===3&&z>=.715&&u>.052)dx+=.0015;
 return [x+front*dx,y,z+front*dz]
}
function muzzleTint(x,y,z,r,g,b){
 const s=pupFalloff;
 const center=Math.hypot(y,.018);
 const pad=Math.hypot((center-.119)/.129,(z-.765)/.103);
 const bridge=Math.hypot(y/.115,(z-.786)/.099);
 const leather=s(.93,1.26,Math.hypot(y/.075,(z-.827)/.052));
 const amount=s(1.61,1.81,x)*s(.894,.855,z)*leather;
 const edge=s(1.36,.84,Math.min(pad,bridge));
 const root=Math.exp(-(((center-.105)/.093)**2+((z-.753)/.065)**2));
 const groove=Math.exp(-((y/.022)**2+((z-.753)/.057)**2));
 const value=213-72*root-60*groove-15*s(.733,.689,z);
 const k=.74*amount*edge;
 return [r+(value-r)*k,g+(value-3-g)*k,b+(value-7-b)*k]
}
function makeSpotted(source){
 const attrs=source.attrs.map(([a,d],i)=>[i<4?a.slice():a,d]);
 const [[pos],[norm],[col],[delta]]=attrs;
 let whiskerX=0,whiskerZ=0;
 for(let v=0,t=0;v<pos.length;v+=3,t+=4){
   if(pos[v]<=1.44*13000||pos[v+2]>=.934*13000)continue;
   const tag=col[t+3];
   if(tag===1||tag===4)continue;
   const x=pos[v]/13000,y=pos[v+1]/13000,z=pos[v+2]/13000;
   const u=Math.abs(y),s=pupFalloff;
   if(tag===2){
     // Each tapered tube is stored root first, after its follicle.
     if(col[t-1]!==2){
       const root=muzzleShape(x,y,z,tag);
       whiskerX=root[0]-x;whiskerZ=root[2]-z
     }
     pos[v]+=Math.round(whiskerX*13000);pos[v+2]+=Math.round(whiskerZ*13000);
     continue
   }
   if(tag===5){
     // Unfold the inner lip, throat and tongue as a single curved cup.
     const r=y/.155,arch=Math.max(0,1-r*r);
     const f=arch?Math.min(1,-delta[t+2]/(.133*20000*arch**.68)):0;
     const w=mouthCorner*r,h=jawDrop(w);
     const patch=Math.hypot(w/.074,(lipHeight(w)-f*h-.556)/.067);
     const tongue=s(1.12,.84,patch);
     const rim=s(.79,.943,f);
     const side=s(.80,1,Math.abs(r));
     const groove=Math.exp(-((w/.012)**2));
     const pink=tongue*(1-.18*groove-.32*patch+.09*s(.62,.95,f));
     const p=[lipDepth(w)-.002,w,lipHeight(w)-.001*f];
     const depth=lipDepth(w)+.008-.064*f-.032*Math.sin(Math.PI*f)+.010*pink;
     const target=[depth+side*(.005-.016*f),w,lipHeight(w)-f*h];
     const light=s(.04,.70,f),gum=s(.45,.84,f)*s(.86,.61,Math.abs(r));
     const rgb=[43+34*light+95*pink+17*gum,34+23*light+81*pink+10*gum,40+26*light+77*pink+11*gum];
     for(let j=0;j<3;j++){
       pos[v+j]=Math.round(p[j]*13000);
       delta[t+j]=Math.round((target[j]-p[j])*20000);
       col[t+j]=Math.round(rgb[j]*(1-.65*rim))
     }
     continue
   }
   if(u>=.343)continue;
   const p=muzzleShape(x,y,z,tag);
   if(tag===0){
     if(x>1.59&&z>.49){
       const n=sculptNormal(muzzleShape,x,y,z,norm[v],norm[v+1],norm[v+2],tag,p);
       const c=muzzleTint(x,y,z,col[t],col[t+1],col[t+2]);
       for(let j=0;j<3;j++){norm[v+j]=Math.round(n[j]*127);col[t+j]=Math.round(c[j])}
     }
     if(!delta[t+3]){
       const drop=Math.max(0,jawDrop(y)-.029);
       const d=p[2]-lipHeight(Math.min(u,mouthCorner));
       const hinge=s(1.44,1.86,x);
       const chin=s(-.021,-.120,d);
       const jaw=s(.211,.177,u),throat=s(.269,.013,u);
       const f=s(.004,-.028,d);
       // The low detail jaw needs room for a whole triangle to clear the
       // inner surface, even where an edge spans the lip crease.
       const recess=s(.013,.0,d)*s(-.050,-.023,d);
       const depth=jaw*(.038*f+.068*recess);
       const lift=drop+((jawDrop(0)-.029)*throat-drop)*chin;
       delta[t]=Math.round(-20000*hinge*(depth+(.025*throat-depth)*chin));
       delta[t+2]=Math.round(-20000*hinge*f*lift)
     }
   }
   for(let j=0;j<3;j++)pos[v+j]=Math.round(p[j]*13000)
 }
 return {...source,attrs}
}
