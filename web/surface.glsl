#version 300 es
 precision highp float;
 in vec3 P,N,base;
 in vec3 restPos;
 uniform bool painted,whitecoat;
 uniform sampler2D coat;
 flat in int tag;
 const bool clay=false;uniform bool floorPass;uniform mat4 rig[14];
 uniform vec3 viewDir,patHeel;
 uniform vec4 patTip,expr;
 out vec4 paint;
 float spot(vec2 d,vec2 size){vec2 u=d/size;return exp(-dot(u,u));}
 // Evaluate the projected position of each contact in its own moving bone frame.
float footprint(mat4 bone, vec3 rest, vec2 width, float opacity){
    vec3 center=(bone*vec4(rest,1.)).xyz;
    vec2 axis=normalize(bone[0].xy);
    vec2 delta=P.xy-center.xy;
    vec2 local=vec2(dot(delta,axis),dot(delta,vec2(-axis.y,axis.x)));
    float height=max(0.,center.z-(patTip.w>0.?expr.w:0.));
    return opacity*spot(local,width+vec2(.76,.59)*height)/(1.+11.*height);
}
float iceShadow(){
    // Under the airborne belly the shadow spreads and softens. Match the
    // blended longitudinal weights of the skin at each contact sample.
    mat4 mid=rig[0];
    // The floor compresses the inclined belly. Its contacts stay on the
    // ice even though the rotated bone origin rises during a side pat.
    float h=patTip.w>0.?0.:max(mid[3].z,0.);
    vec2 forward=normalize(mid[0].xy);
    vec2 across=vec2(-forward.y,forward.x);
    vec2 delta=P.xy-mid[3].xy;
    float broad=.42*spot(vec2(dot(forward,delta),dot(across,delta)),(whitecoat?vec2(1.47,.64):vec2(1.41,.72))+.45*h)/(1.+3.*h);
    // During a roll the spine stays over the ice but the belly points up.
    // Project from the trunk centre instead of flattening the rotating axes.
    float side=smoothstep(.015,patTip.w>0.?.12:.55,1.-mid[2].z);
    vec2 torso=P.xy-(mid*vec4(0.,0.,.77,1.)).xy;
    vec2 d=vec2(dot(forward,torso),dot(across,torso));
    float flank=.48*spot(d,vec2(1.33,.69))+.54*spot(d,vec2(.87,.39));
    float f=smoothstep(0.,.71,.56), b=smoothstep(0.,.89,.55);
    float front=footprint(mid*(1.-f)+rig[1]*f,vec3(.56,0.,0.),vec2(.52,.53),.64);
    float hind=footprint(mid*(1.-b)+rig[2]*b,vec3(-.55,0.,0.),vec2(.57,.55),whitecoat?.43:.63);
    float sole=footprint(rig[0],vec3(0.),vec2(.46,.48),.37);
    float paws=footprint(rig[9],whitecoat?vec3(.67,.94,0.):vec3(.59,1.035,0.),vec2(.173,.15),.54)
              +footprint(rig[11],whitecoat?vec3(.70,-.96,0.):vec3(.63,-1.065,0.),vec2(.18,.15),.54);
    float tail=footprint(rig[10],vec3(whitecoat?-2.04:-1.935,.17,0.),vec2(.26,.155),.39)
              +footprint(rig[12],vec3(whitecoat?-2.04:-1.935,-.17,0.),vec2(.26,.155),.39);
    return mix(broad+front+hind+sole,flank,side)+paws+tail;
}

// The undercoat stays attached to the rest mesh as it rolls. Fade out
// subpixel fibres at cursor scale to prevent sparkling.
float hashFibre(vec3 p){
 p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);
 return fract((p.x+p.y)*p.z);
}
float fleece(vec3 p){
 vec3 ii=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec3 d=vec3(1.,0.,0.);
 return mix(
   mix(mix(hashFibre(ii),hashFibre(ii+d.xyy),f.x),
       mix(hashFibre(ii+d.yxy),hashFibre(ii+d.xxy),f.x),f.y),
   mix(mix(hashFibre(ii+d.yyx),hashFibre(ii+d.xyx),f.x),
       mix(hashFibre(ii+d.yxx),hashFibre(ii+d.xxx),f.x),f.y),f.z)-.5;
}
vec3 downCoat(vec3 color,vec3 q,float key,float rim,float graze){
 float filterWidth=max(length(dFdx(q)),length(dFdy(q)));
 float fine=1.-smoothstep(.005,.024,filterWidth);
 float head=smoothstep(.77,1.67,q.x);
 float fade=smoothstep(.4,.96,color.r);
 vec3 p=q;
 p.z-=.12*sin(q.x*2.5)+.04*sin(q.y*4.);
 p.y+=.065*sin(q.x*2.5+4.*q.z);
 p=mix(p,vec3(q.x,q.y*(1.9-q.z*.75),q.z+.36*q.x),head);
 float fluff=fleece(p*vec3(11.,24.,19.))*.046;
 if(fine>.001){
    vec3 fiber=mix(p*vec3(25.,160.,155.),p*vec3(89.,205.,32.),head);
    fluff+=fine*(.117*fleece(fiber)+.042*fleece(fiber*1.97));
 }
 float light=.844+.13*key+.077*rim+.05*graze;
 vec3 shade=mix(vec3(.937,.966,1.025),vec3(1.012,1.005,.998),smoothstep(.73,.98,light));
 vec3 body=color*(light*shade+fluff*fade);
 body+=vec3(.024,.028,.029)*graze*fade;
 body*=.81+.19*smoothstep(-.025,.44,P.z);
 return min(body,vec3(1.));
}
 void main(){
  if(floorPass){
   float shadow=iceShadow();
   if(rig[13][3].z>0.)shadow+=.085*spot(P.xy-rig[13][3].xy,vec2(.49));
   float a=clamp(shadow,0.,.9)*smoothstep(0.,.065,viewDir.z);
   paint=vec4(vec3(.095,.154,.18)*a,a);return;
  }
  vec3 n=normalize(N),V=viewDir;
  vec3 L=normalize(vec3(.60,-.48,.76)),R=normalize(vec3(-.27,.62,.68));
  // Let the underside catch the studio light as the viewer orbits below.
  float below=smoothstep(.0,.56,-V.z);
  L.z*=1.-2.*below;
  R.z*=1.-2.*below;
  float key=max(0.,dot(n,L)),rim=max(0.,dot(n,R));
  float graze=pow(1.-clamp(dot(n,V),0.,1.),4.);
  vec3 col=base;
  if(tag==0 && painted){
    float mid=.76-.62*smoothstep(.5,1.9,-restPos.x);
    vec2 uv=vec2((restPos.x+2.2)/4.2,atan(restPos.z-mid,restPos.y)/6.2831853+.5);
    vec3 spots=texture(coat,uv).rgb;
    float weight=(1.-smoothstep(1.55,1.88,restPos.x))*smoothstep(-1.91,-1.62,restPos.x);
    col=mix(col,spots+.35*(spots-col),.85*weight);
  }
  // One bind-space mask keeps the silver fur and its soft edge together
  // beside the nose, including on the compact mesh and during a call.
  float muzzleFur=0.;
  if(!whitecoat && !clay && tag==0 && restPos.x>1.65 && restPos.z<.96){
    float y=abs(restPos.y),z=restPos.z;
    float front=smoothstep(1.65,1.822,restPos.x);
    float nose=smoothstep(.93,1.24,length(vec2(y/.075,(z-.827)/.052)));
    float pad=length(vec2((y-.099)/.103,(z-.819)/.078));
    float bridge=length(vec2(y/.086,(z-.807)/.056));
    float r=min(pad,bridge);
    float wash=front*nose*(1.-smoothstep(.196,.275,y))*
               smoothstep(.637,.705,z)*(1.-smoothstep(.854,.927,z));
    // Ease the old follicle shadow back into the pale lower lip.
    col=mix(col,vec3(.825,.811,.784),.64*wash);
    muzzleFur=front*nose*(1.-smoothstep(.71,1.31,r));
    float groove=spot(vec2(y,z-.757),vec2(.021,.062));
    vec3 silver=vec3(.422,.417,.412)+.092*smoothstep(.26,1.19,r);
    col=mix(col,silver,.84*muzzleFur)-.10*groove*wash;
  }
  if(tag==0&&clay)col=vec3(.784,.764,.72);
  float occlusion=.61+.39*smoothstep(-.05,.48,P.z);
  occlusion=mix(occlusion,1.,below);
  vec3 env=vec3(.48,.53,.58)+vec3(.21,.207,.19)*n.z*(1.-2.*below);
  vec3 lit=env+vec3(.57,.53,.48)*key+vec3(.35,.42,.49)*rim;
  vec3 c=col*sqrt(max(lit,vec3(.01)))*occlusion+(.02+.044*graze)*smoothstep(.0,.6,P.z);
  if(tag==1){
   float catch1=pow(max(0.,dot(n,normalize(L+V))),182.);
   float catch2=pow(max(0.,dot(n,normalize(vec3(.83,.56,.27)+V))),225.);
   float pin=pow(max(0.,dot(n,normalize(vec3(.82,-.18,.43)+V))),398.);
   float shine=pow(max(0.,dot(n,normalize(vec3(-.7,-.56,.36)+V))),235.); c=base*.76+vec3(.69*shine)+vec3(.018,.014,.017)+vec3(.87,.86,.84)*catch1+.66*catch2+.48*pin;
  }
  if(tag==0){
   // Compress the brightest hairs and lift shadows to match the studio light.
   c=c*.895+.053;
   if(!clay)c=mix(c,col*.91+vec3(.057,.05,.043),.19);
  }
  if(tag==4){
    float glint=pow(max(0.,dot(n,normalize(L+V))),110.);
    c=base*sqrt(lit)+vec3(.38*glint+.07*graze);
   }
   if(!whitecoat && tag==0 && !clay){
     // Resolve short guard hairs only at close range.
     float fine=1.-smoothstep(.006,.026,fwidth(restPos.y)+fwidth(restPos.z));
     float detail=fine*muzzleFur;
     if(detail>.001)c+=detail*.105*fleece(restPos*vec3(73.,204.,155.));
   }
   if(whitecoat && tag==0){
     c=downCoat(col,restPos,key,rim,graze);
     float muzzle=smoothstep(1.86,1.975,restPos.x)*spot(vec2(abs(restPos.y)-.077,restPos.z-.56),vec2(.16,.118));
     float detail=1.-smoothstep(.005,.021,fwidth(restPos.z)+fwidth(restPos.y));
     if(muzzle*detail>.005)c+=muzzle*detail*.20*smoothstep(.10,.26,col.r)*fleece(restPos*vec3(73.,249.,143.));
   }
   if(tag==0 && patTip.w>0.){
     // Contact shade on the belly, fading with distance from the moving palm.
     vec3 arm=patHeel-patTip.xyz;
     vec3 nearest=patTip.xyz+arm*clamp(dot(P-patTip.xyz,arm)/max(.001,dot(arm,arm)),0.,1.);
     nearest.z-=expr.w;
     float d=length(P-nearest);
     float palm=smoothstep(.71,.88,abs(restPos.y))*(1.-smoothstep(.15,.36,restPos.z));
     c*=1.-.32*patTip.w*(1.-palm)*(1.-smoothstep(.06,.36,d));
   }
   if(tag==6){
     float glint=pow(max(0.,dot(n,normalize(V+L))),38.);
     c=col*(.77+.19*key+.08*rim)+vec3(.03*graze+.04*glint);
   }
   if(whitecoat && tag==1){
     // A broad, directional reflection and a smaller highlight on each
     // curved cornea. The ice bounce stays at the lower edge of the iris.
     vec2 iris=vec2((restPos.y-sign(restPos.y)*.3126)/.120,(restPos.z-.7455)/.119);
     float wet=spot(vec2(iris.x,iris.y+.64),vec2(.67,.21));
     float facing=max(dot(n,V),0.);
     float box=1.-smoothstep(.115,.24,length(iris-vec2(-.24,.305)));
     float pin=1.-smoothstep(.045,.114,length(iris-vec2(.025,.14)));
     float rimLight=pow(max(dot(n,normalize(V+vec3(.81,.52,.4))),0.),130.);
     float sky=pow(max(dot(n,normalize(V+vec3(.1,.04,.8))),0.),12.);
     float ice=smoothstep(.08,.64,-n.z)*smoothstep(.17,.61,facing);
     c=vec3(.054,.052,.076)+vec3(.047,.067,.104)*sky+vec3(.15,.18,.24)*ice
      +vec3(.16,.22,.27)*wet+vec3(1.,.99,.93)*(box+.69*pin)*smoothstep(.08,.52,facing)
      +.60*rimLight+.056*graze;
   }
   if(tag==0 && rig[13][3].z>0.)c*=.57+.43*smoothstep(.365,.52,length(P-rig[13][3].xyz));
   if(tag==2)c=base*.99;
  paint=vec4(c,1.);
 }
