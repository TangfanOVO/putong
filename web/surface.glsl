#version 300 es
 precision highp float;
 in vec3 P,N,base;
 in vec3 restPos;
 uniform bool painted;
 uniform sampler2D coat;
 flat in int tag;
 const bool clay=false;uniform bool floorPass;uniform mat4 rig[14];
 uniform vec3 viewDir;
 out vec4 paint;
 float spot(vec2 d,vec2 size){vec2 u=d/size;return exp(-dot(u,u));}
 // Evaluate the projected position of each contact in its own moving bone frame.
float footprint(mat4 bone, vec3 rest, vec2 width, float opacity){
    vec3 center=(bone*vec4(rest,1.)).xyz;
    vec2 axis=normalize(bone[0].xy);
    vec2 delta=P.xy-center.xy;
    vec2 local=vec2(dot(delta,axis),dot(delta,vec2(-axis.y,axis.x)));
    float height=max(0.,center.z);
    return opacity*spot(local,width+vec2(.76,.59)*height)/(1.+11.*height);
}
float iceShadow(){
    // Under the airborne belly the shadow spreads and softens. Match the
    // blended longitudinal weights of the skin at each contact sample.
    mat4 mid=rig[0];
    float h=max(mid[3].z,0.);
    vec2 forward=normalize(mid[0].xy);
    vec2 across=vec2(-forward.y,forward.x);
    vec2 delta=P.xy-mid[3].xy;
    float broad=.42*spot(vec2(dot(forward,delta),dot(across,delta)),vec2(1.41,.72)+.45*h)/(1.+3.*h);
    // During a roll the spine stays over the ice but the belly points up.
    // Project from the trunk centre instead of flattening the rotating axes.
    float side=smoothstep(.015,.55,1.-mid[2].z);
    vec2 torso=P.xy-(mid*vec4(0.,0.,.77,1.)).xy;
    vec2 d=vec2(dot(forward,torso),dot(across,torso));
    float flank=.48*spot(d,vec2(1.33,.69))+.54*spot(d,vec2(.87,.39));
    float f=smoothstep(0.,.71,.56), b=smoothstep(0.,.89,.55);
    float front=footprint(mid*(1.-f)+rig[1]*f,vec3(.56,0.,0.),vec2(.52,.53),.64);
    float hind=footprint(mid*(1.-b)+rig[2]*b,vec3(-.55,0.,0.),vec2(.57,.55),.63);
    float sole=footprint(rig[0],vec3(0.),vec2(.46,.48),.37);
    float paws=footprint(rig[9],vec3(.59,1.035,0.),vec2(.173,.15),.54)
              +footprint(rig[11],vec3(.63,-1.065,0.),vec2(.18,.15),.54);
    float tail=footprint(rig[10],vec3(-1.935,.17,0.),vec2(.26,.155),.39)
              +footprint(rig[12],vec3(-1.935,-.17,0.),vec2(.26,.155),.39);
    return mix(broad+front+hind+sole,flank,side)+paws+tail;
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
   if(tag==0 && rig[13][3].z>0.)c*=.57+.43*smoothstep(.365,.52,length(P-rig[13][3].xyz));
   if(tag==2)c=base*.99;
  paint=vec4(c,1.);
 }
