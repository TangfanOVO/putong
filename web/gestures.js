// Screen y increases downwards. A positive signed turn is clockwise,
// whereas the rig's positive yaw turns counterclockwise on screen.
const trail=[];
let shakeUntil=0,repeatRoll=0;
const dizzyNow=()=>key==='dizzy'&&!manual&&playing;
function shaken(e){
 const t=performance.now();
 if(t<shakeUntil||dizzyNow())return false;
 while(trail.length&&t-trail[0].t>810)trail.shift();
 const [x,y]=desktop?[e.clientX,e.clientY]:localPoint(e);
 // A small circle around a resting head belongs to gaze, even at high DPI.
 if(key==='idle'&&!manual&&Math.hypot(x-centerX,y-centerY)<=watchRadius(scale())){
   trail.length=0;return false
 }
 const last=trail.at(-1);
 if(last&&Math.hypot(x-last.x,y-last.y)<15)return false;
 trail.push({x,y,t});
 let turn=0,orbit=0,distance=0,heading;
 for(let i=1;i<trail.length;i++){
   const dx=trail[i].x-trail[i-1].x,dy=trail[i].y-trail[i-1].y,a=Math.atan2(dy,dx);
   if(i>1){
     const angle=wrap((a-heading)/rad);
     turn+=Math.abs(angle);
     // A near U-turn is a shake, not evidence of the direction of a circle.
     if(Math.abs(angle)<150)orbit+=angle
   }
   heading=a;distance+=Math.hypot(dx,dy)
 }
 if(turn<515||distance<108)return false;
 const clockwise=orbit>90;
 if(distance>Math.min(320,W*.49)||t-trail[0].t<390||turn>=710){
   trail.length=0;shakeUntil=t+3100;
   eventClip('dizzy',true,clockwise);return true
 }
 if(key!=='turn'){eventClip('turn',true,clockwise);return true}
 return false
}
// Wheel / two fingers only roll around the long axis. Don't rewind a
// half-finished barrel roll or accumulate a backlog of momentum events.
function scrollSeal(dx,dy){
 if(!isPlay()||ballFollow||dizzyNow())return;
 const delta=Math.abs(dx)>Math.abs(dy)?dx:dy;
 if(Math.abs(delta)<1.5)return;
 trail.length=0;
 if(key==='roll'&&!manual&&playing){
   if(frame>=clips.roll.n*.55&&Math.abs(delta)>=4)repeatRoll=Math.sign(delta);
   return
 }
 eventClip('roll',true,delta<0)
}
