// The cursor can explore a small patch while the belly stays planted.
// Angles are in degrees in the same frame as yaw. Keep the unbounded
// pointer separate from the point the belly can actually reach at an edge.
const steering={};
function resetSteering(){
 Object.assign(steering,{x:null,y:null,bearing:null,pivot:false,forward:1,rate:0,look:0,lift:0,lean:0,busy:false})
}
resetSteering();
function aimPointer(x,y){
 const s=steering;
 s.x=x;s.y=y;
 if(desktop&&!s.busy&&key==='idle'){
   // Don't charge the first turn for the time since the last slow idle frame.
   prevTime=Math.max(prevTime,performance.now()-16);
   repaint()
 }
}
function releaseGaze(){
 const s=steering;
 s.x=s.y=s.bearing=null;
 s.pivot=false;s.rate=0
}
function easeGaze(dt,look,lift,lean){
 const s=steering;
 const old=s.look;
 s.look+=(look-s.look)*(1-Math.exp(-dt*22));
 s.lift+=(lift-s.lift)*(1-Math.exp(-dt*(lift>s.lift?27:15)));
 s.lean+=(lean-s.lean)*(1-Math.exp(-dt*18));
 s.busy=s.pivot||Math.abs(s.rate)>1||Math.abs(old-look)>.12||Math.abs(s.lift-lift)>.008||Math.abs(s.lean-lean)>.008
}
function steer(dt,m,d,fine){
 const s=steering,reach=clip(.64*m,10,86);
 const chase=d>(ballFollow?fine:reach);
 const moving=chase||!!hop;
 // While travelling follow the course, not the last noisy couple of
 // pixels at touchdown. At rest the whole screen remains a gaze target.
 const x=(moving?goalX:(s.x??centerX))-centerX;
 const y=(moving?goalY:(s.y??centerY))-centerY;
 const range=Math.hypot(x,y);
 if(range>fine)s.bearing=Math.atan2(x,y)/rad;
 const attention=moving?1:ease01((range-fine)/(.36*reach))*(1-ease01((quiet-2.6)/1.35));
 // Integrate at short intervals so a sleeping desktop panel and a fast
 // display agree on the order of head lead, chest lift and belly pivot.
 for(let left=dt;left>0;left-=1/120){
   const h=Math.min(left,1/120);
   let error=s.bearing===null?0:wrap(s.bearing-yaw);
   // At the antipode, a one-pixel wobble must not flip the nose.
   const direction=Math.abs(s.rate)>50?s.rate:s.look;
   if(Math.abs(error)>165&&error*direction<0&&Math.abs(direction)>.5)error+=360*Math.sign(direction);
   if(moving||attention<.15)s.pivot=false;
   else if(attention>.85&&Math.abs(error)>32)s.pivot=true;
   else if(Math.abs(error)<6)s.pivot=false;
   const aim=moving?error:s.pivot?error-4*Math.sign(error):0;
   const limit=moving?1080:520;
   const wanted=clip(aim*(moving?24:12),-limit,limit);
   s.rate+=(wanted-s.rate)*(1-Math.exp(-h*(moving?32:18)));
   const step=aim*s.rate>0?Math.sign(aim)*Math.min(Math.abs(aim),Math.abs(s.rate*h)):0;
   yaw=wrap(yaw+step);
   if(!aim||Math.abs(step)>=Math.abs(aim))s.rate=0;
   // Ease the face back towards the spine as the body catches up.
   const leftToTurn=error-step,sign=Math.sign(leftToTurn);
   const lead=sign*clip(Math.abs(leftToTurn)-Math.max(0,sign*s.rate)*.025,0,28)*attention;
   const weight=hop||ballFollow?0:ease01(Math.abs(s.rate)/265);
   s.forward=ease01((90-Math.abs(leftToTurn))/55);
   easeGaze(h,ballFollow?0:lead,weight,Math.sign(s.rate)*weight)
 }
 // On a reversal, gather under the body before launching. Never let a
 // landing pull the seal backwards while the nose still faces away.
 return chase&&s.forward>0
}

// Rotate the tail after sampling the underlying pose.
function turnBone(id,angle,x,y){
 const j=id*16,c=Math.cos(angle),s=Math.sin(angle);
 for(let i=j;i<j+16;i+=4){
   const a=rig[i]-x*rig[i+3],b=rig[i+1]-y*rig[i+3];
   rig[i]=c*a-s*b+x*rig[i+3];rig[i+1]=s*a+c*b+y*rig[i+3]
 }
}
// A smooth spine over the animated chest, nape and skull. Bending after
// linear skinning keeps the inside cheek from pinching between short bones.
// The GPU and the flipper splash use the same integrated tangent.
const bend=new Float32Array(3),span=new Float32Array(2);
function poseGaze(){
 bend.fill(0);
 if(!isPlay()||manual||!renderGPU||!(key==='idle'||isMove()||isPat(key)))return;
 const {look,lift,lean}=steering;
 if(Math.abs(look)<.01&&lift<.001&&Math.abs(lean)<.001)return;
 const a=look*rad;
 const chest=point(4,meta.bones[4][2]),skull=point(6,meta.bones[6][2]);
 span[0]=chest[0]-.16;
 span[1]=skull[0]+(harp?.14:.08)-span[0];
 bend[0]=Math.cos(a)-1;bend[1]=Math.sin(a);
 bend[2]=.038*Math.abs(a)+.133*lift;
 if(lift>.001){
   // Plant the belly, lift the leading flipper, let the tail follow.
   rig[3*16+10]*=1-.036*lift;
   rig[3*16+5]*=1+.017*lift;
   rig[7*16+14]+=.038*lift;
   rig[9*16+14]+=.034*lift+.027*lean;
   rig[11*16+14]+=.034*lift-.027*lean;
   for(const i of [8,10,12]){
     turnBone(i,-.091*lean,-1.05,0);
     rig[i*16+14]+=(i===8?.04:.075)*lift
   }
 }
}
function bentPoint(p,rest=p){
 const [x,y,z]=p,[dx,dy,dz]=bend;
 if(!dz||x<=span[0])return p;
 const l=span[1],d=x-span[0],t=Math.min(d/l,1);
 const f=ease01(t),run=l*t*t*t*(1-.5*t)+Math.max(d-l,0);
 const c=1+dx*f,s=dy*f,w=Math.hypot(c,s);
 const k=1-(1-ease01((rest[2]-.08)/.47))*(1-ease01((rest[0]-.88)/.53));
 return [x+k*(dx*run-s*y/w),y+k*(dy*run+(c/w-1)*y),z+k*dz*f]
}
