// The cursor can explore a small patch while the belly stays planted.
// Angles are in degrees in the same frame as yaw. Keep the unbounded
// pointer separate from the point the belly can actually reach at an edge.
const steering={};
function resetSteering(){
 Object.assign(steering,{x:null,y:null,bearing:null,turned:0,drive:0,sweep:0,arcStart:null,arcVia:null,orbit:false,wait:0,forward:1,rate:0,look:0,lift:0,chest:0,lean:0,busy:false})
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
 s.turned=s.drive=s.rate=0;s.sweep=s.wait=0;s.arcStart=s.arcVia=null;s.orbit=false
}
function easeGaze(dt,look,lift,lean){
 const s=steering;
 const old=s.look;
 s.look+=(look-s.look)*(1-Math.exp(-dt*22));
 s.lift+=(lift-s.lift)*(1-Math.exp(-dt*(lift>s.lift?20:15)));
 // The muzzle leads. The heavier chest follows, including on the way down.
 s.chest+=(s.lift-s.chest)*(1-Math.exp(-dt*14));
 s.lean+=(lean-s.lean)*(1-Math.exp(-dt*18));
 s.busy=s.wait>0||Math.abs(s.rate)>1||Math.abs(old-look)>.12||Math.abs(s.lift-lift)>.008||Math.abs(s.chest-s.lift)>.008||Math.abs(s.lean-lean)>.008
}
// A glance at 76 degrees should only nudge the body. Progressively
// transfer the turn to the pelvis as the pointer moves behind the seal.
function bodyTurn(angle){
 const extra=Math.max(0,angle-75);
 return extra*ease01(extra/18)+70*ease01((extra-18)/87)
}
// Screen space, measured from the planted belly. The same circle gates
// orbit detection, body turns and steps, even when the target is clamped.
function watchRadius(m){
 return Math.max(23,Math.min(1.55*m,desktop?Infinity:.22*Math.min(W,H)))
}
function steer(dt,m,d,fine){
 const s=steering,reach=watchRadius(m);
 const dx=(s.x??goalX)-centerX,dy=(s.y??goalY)-centerY;
 const distance=Math.hypot(dx,dy),extent=distance/reach;
 const pivotEnd=1.24,stepAt=1.62;
 const chase=d>fine&&(ballFollow||extent>stepAt),moving=chase||!!hop;
 // The last part of a look becomes a short step. Save the initial
 // urgency through the hop, even when the last few pixels disappear.
 const drive=ballFollow?1:ease01((extent-stepAt)/.74);
 s.drive=hop?Math.max(s.drive,drive):drive;
 const x=moving?goalX-centerX:dx;
 const y=moving?goalY-centerY:dy;
 const range=Math.hypot(x,y);
 // A straight pass across the anchor looks like a 180-degree heading
 // jump. Only a continuous arc counts as orbiting a planted seal.
 const bearing=range>fine?Math.atan2(x,y)/rad:null;
 const arc=bearing===null||s.bearing===null?0:wrap(bearing-s.bearing);
 const clear=moving||extent<=1||Math.abs(arc)>42||quiet>.22;
 if(clear||arc*s.sweep<0||!s.arcStart){
   s.sweep=0;s.orbit=false;s.arcVia=null;s.arcStart=clear?null:[x,y]
 }else if(arc&&!s.orbit){
   s.sweep+=arc;
   // Even a straight line past the nose can subtend 150 degrees.
   // Require a bend in the actual cursor path before releasing the hips.
   if(Math.abs(s.sweep)>28&&!s.arcVia)s.arcVia=[x,y];
   if(Math.abs(s.sweep)>58&&s.arcVia){
     const [mx,my]=s.arcVia;
     const a=Math.atan2(mx-s.arcStart[0],my-s.arcStart[1]);
     const b=Math.atan2(x-mx,y-my);
     const turn=wrap((b-a)/rad)*Math.sign(s.sweep);
     s.orbit=turn>14&&turn<115
   }
 }
 s.bearing=bearing;
 const orbit=s.orbit;
 const attention=moving?1:1-ease01((quiet-1.64)/.78);
 // Close to the face, use two continuous axes instead of the bearing.
 // Crossing the centre or tracing a tiny circle has no 180-degree seam.
 const free=moving?1:ease01((extent-1)/(pivotEnd-1));
 const travel=moving?1:ease01((extent-pivotEnd)/(stepAt-pivotEnd));
 const axis=v=>Math.sin(Math.PI*.5*clip(v/reach,-1,1))*ease01(distance/(fine*2));
 const horizontal=axis(dx),vertical=axis(-dy);
 // A rear view reverses the correspondence between screen and rig left.
 const heading=wrap(yaw-s.turned);
 const facing=Math.abs(heading)>90.01?-1:1;
 // Near profile the muzzle is already pointing to that edge. Let it
 // reach a little past profile without turning the face fully away.
 const room=10+Math.abs(wrap(Math.sign(dx)*90-heading));
 const sweep=facing*Math.min(47.5,room)*horizontal;
 const elevation=vertical*(vertical>0?1:.54);
 const pitch=elevation+.23*horizontal*horizontal*(1-Math.abs(vertical));
 const limit=285+795*s.drive;
 for(let left=dt;left>0;left-=1/120){
   const h=Math.min(left,1/120);
   let error=bearing===null?0:wrap(bearing-yaw);
   const direction=Math.abs(s.rate)>50?s.rate:s.look;
   if(Math.abs(error)>161&&error*direction<0&&Math.abs(direction)>.5)error+=360*Math.sign(direction);
   let aim=error;
   // Once a wide turn has finished, the next glance starts from the
   // new footing. A continuous orbit keeps its direction through ±180.
   const planted=travel<.001&&quiet>.35&&!s.wait&&Math.abs(error)<45;
   if(moving||planted||!free||attention<.15||error*s.turned<0||Math.abs(error)<.1){
     s.turned=s.wait=0
   }
   if(!moving){
     // Measure from the planted pose. Subtract what has already turned
     // so holding the pointer still never ratchets the body to face it.
     const arcAngle=Math.abs(error+s.turned);
     const target=bodyTurn(arcAngle)*free*(1-travel)+arcAngle*travel;
     const gap=target-Math.abs(s.turned);
     aim=gap>.08&&attention>.15?Math.sign(error)*Math.min(gap,Math.abs(error)):0;
     s.wait=aim?s.wait+h:0;
     if(!orbit&&s.wait<.14*(1-travel))aim=0
   }
   const wanted=clip(aim*(7.2+16.8*s.drive),-limit,limit);
   s.rate+=(wanted-s.rate)*(1-Math.exp(-h*(22+10*s.drive)));
   const step=aim*s.rate>0?Math.sign(aim)*Math.min(Math.abs(aim),Math.abs(s.rate*h)):0;
   if(!moving)s.turned+=step;
   yaw=wrap(yaw+step);
   if(!aim||Math.abs(step)>=Math.abs(aim))s.rate=0;
   const remaining=error-step,sign=Math.sign(remaining);
   const angle=Math.min(Math.abs(remaining),75);
   // Use the full first 25 degrees. The rest is shared by chest and
   // shoulders, never forcing the short neck to twist through 75 degrees.
   const extra=clip(angle-25,0,45);
   const head=Math.min(angle,25)+extra*(1-extra/90);
   const running=clip(Math.abs(remaining)-Math.max(0,sign*s.rate)*.025,0,28);
   const blend=hop?1:Math.max(s.drive,travel*ease01((65-Math.abs(remaining))/36));
   const glance=head+(running-head)*blend;
   const brace=hop||ballFollow?0:ease01(Math.abs(s.rate)/290);
   const gaze=sweep+(sign*glance-sweep)*free;
   const raise=(1-blend)*ease01((angle-22)/40);
   // Keep following height during the small pivot. Ease back to the
   // travelling pose only as the body prepares to leave the ground.
   const followY=vertical<0?elevation+(1+vertical)*raise:Math.max(vertical,raise);
   const upright=followY*(1-travel);
   const lift=pitch+(upright+.32*brace*(1-Math.abs(upright))-pitch)*free;
   s.forward=ease01((51+39*s.drive-Math.abs(remaining))/(26+29*s.drive));
   easeGaze(h,ballFollow?0:gaze*attention,ballFollow?0:lift*attention,Math.sign(s.rate)*brace)
 }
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
// Pitch the chest, nape and skull about their posed joints. Rotate the
// descendants too, leaving the belly and both supporting wrists grounded.
function pitchChain(id,angle,last=6){
 const [x,,z]=point(id,meta.bones[id][2]);
 const c=Math.cos(angle),s=Math.sin(angle);
 for(let i=id*16;i<(last+1)*16;i+=4){
   const u=rig[i]-x*rig[i+3],v=rig[i+2]-z*rig[i+3];
   rig[i]=c*u-s*v+x*rig[i+3];
   rig[i+2]=s*u+c*v+z*rig[i+3]
 }
}
// Turn about the base of the skull, keeping the cheek in one frame and
// tapering rotation around the shoulder. The ridge spans only the front half.
const bend=new Float32Array(4),ridge=new Float32Array(4);
function poseGaze(){
 bend.fill(0);
 if(!isPlay()||manual||!renderGPU||rest||!(key==='idle'||isMove()||isPat(key)))return;
 const {look,lift,chest:chestLift,lean}=steering;
 if(Math.abs(look)<.01&&Math.abs(lift)<.001&&Math.abs(chestLift)<.001&&Math.abs(lean)<.001)return;
 const a=look*rad;
 // The short nape links the planted chest and the skull. A downward
 // nod uses mostly the skull joint so neither jaw nor ribcage hits the ice.
 const neckPitch=(lift+chestLift)*.5;
 pitchChain(4,(chestLift<0?1.6:8)*rad*chestLift);
 pitchChain(5,(neckPitch<0?7:11)*rad*neckPitch);
 pitchChain(6,(lift<0?24:16)*rad*lift);
 const neck=point(5,meta.bones[5][2]);
 bend[0]=neck[0]+(harp?.14:.073);
 bend[1]=a;
 bend[2]=neck[1];
 bend[3]=Math.max(0,neckPitch);
 const back=point(3,[.05,0,harp?1.47:1.54]);
 const crown=point(6,harp?[1.69,0,1.14]:[1.60,0,1.255]);
 ridge[0]=back[0];ridge[1]=back[2];
 ridge[2]=crown[0]-back[0];ridge[3]=crown[2]-back[2];
 if(Math.abs(lean)>.001){
   const lift=Math.abs(lean);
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
// Match the horizontal turn in play.js for the nose and wrist effects.
function bentPoint(p){
 const [x,y,z]=p,[cx,a,cy]=bend;
 if(!a||x<=ridge[0])return p;
 const dx=x-cx,dy=y-cy;
 const phi=Math.atan2(Math.sqrt(dy*dy+.025),dx);
 const t=clip((2.87-phi)/2.15,0,1),q=Math.min(t,1-t);
 const edge=(q<.2?2.5*q*q:q-.1)/.8;
 const k=ease01((z-.07+.32*(x-.68))/.65);
 const turn=a*(t<.5?edge:1-edge)*k*ease01((x-ridge[0])/.93);
 const c=Math.cos(turn),s=Math.sin(turn);
 const X=cx+c*dx-s*dy,Y=s*dx+c*dy;
 const u=clip((X-ridge[0]-.10)/1.28,0,1),r=clip((X-ridge[0]-.26)/.63,0,1);
 const mask=ease01((z-.10)/.70)*(1-ease01((z-1.08)/.43));
 return [X,cy+Y+mask*(.15*a*(4*u*(1-u))**3+.044*a*a*Y*(4*r*(1-r))**2),z]
}
