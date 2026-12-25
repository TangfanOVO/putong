// Compute total turning angle in a short, distance-sampled pointer trail.
// Reversals count on either axis and a quick circle counts as well.
const trail=[],wheelTrail=[];
let shakeUntil=0;
const dizzyNow=()=>key==='dizzy'&&!manual&&playing;
function getDizzy(t){
 trail.length=wheelTrail.length=0;shakeUntil=t+3100;eventClip('dizzy')
}
function shaken(e){
 const t=performance.now();
 if(t<shakeUntil||dizzyNow())return false;
 while(trail.length&&t-trail[0].t>810)trail.shift();
 const x=e.clientX,y=e.clientY,last=trail.at(-1);
 if(last&&Math.hypot(x-last.x,y-last.y)<15)return false;
 trail.push({x,y,t});
 let turn=0,distance=0,heading;
 for(let i=1;i<trail.length;i++){
   const dx=trail[i].x-trail[i-1].x,dy=trail[i].y-trail[i-1].y,a=Math.atan2(dy,dx);
   if(i>1)turn+=Math.abs(wrap((a-heading)/rad));
   heading=a;distance+=Math.hypot(dx,dy)
 }
 if(turn<515||distance<108)return false;
 if(distance>Math.min(320,W*.49)||t-trail[0].t<390||turn>=710){
   getDizzy(t);return true
 }
 if(key!=='turn'){eventClip('turn');return true}
 return false
}
function scrollSeal(dx,dy,t=performance.now()){
 if(!isPlay()||ballFollow||dizzyNow())return;
 const delta=Math.abs(dx)>Math.abs(dy)?dx:dy;
 if(Math.abs(delta)<1.5)return;
 while(wheelTrail.length&&t-wheelTrail[0].t>1400)wheelTrail.shift();
 wheelTrail.push({t,delta});
 // Alternate directions within a second, or spin fast in one direction.
 // Ignore the long tail of tiny inertial trackpad deltas.
 let travel=0,turns=0,sign=0,burst=0,count=0;
 for(const w of wheelTrail){
   const length=Math.min(125,Math.abs(w.delta));
   if(t-w.t<=640){burst+=length;count++}
   travel+=length;
   if(sign&&w.delta*sign<0)turns++;
   sign=Math.sign(w.delta)
 }
 const frantic=turns>=2&&(burst>=64&&count>=3||travel>=180);
 const fast=count>=3&&burst>=265||count>=6&&burst>=175;
 if(!reduced.matches&&(frantic||fast)){
    getDizzy(performance.now());return
 }
 if(key!=='roll'||frame>35)eventClip('roll')
}
