// Idle variations run on the live skeleton. Only the seated pat samples
// the sit clip. The side pat keeps the far flipper and tail on the ice.
let rest=null,nextSide=false;
const beats=[24,39],restLength=66,restDelay=2.55;
function startRest(side){
 if(!renderGPU||reduced.matches||!isPlay())return;
 holdUntil=0;quiet=restDelay;
 rest={side,sign:Math.sin(yaw*rad)>0?-1:1,t:0,returning:false,exit:0};
 releaseGaze();active()
}
function restDemo(){
 const side=nextSide;
 nextSide=!side;
 if(!renderGPU||reduced.matches){demo('sit',true);return}
 demo('idle');manual=fixed=false;
 yaw=side?18:24;
 startRest(side)
}
function updateRest(dt){
 if(!rest)return false;
 if(!isPlay()||manual||key!=='idle'||reduced.matches){rest=null;active();return false}
 const r=rest,prior=r.t;
 if(r.returning){
   // Reverse the lean from its current depth. Resume within 150 ms.
   r.exit+=dt*120/Math.max(.01,Math.min(r.t,restLength-r.t,18));
   if(r.exit>=1){rest=null;active();return false}
 }else{
   r.t+=dt*30;
   for(const beat of beats)if(prior<beat&&r.t>=beat)sound('pat',.33,beat===beats[0]?.82:.93);
   if(r.t>=restLength){rest=null;active();return false}
 }
 return true
}
// Rotate one short flipper around its socket, in the seal's own frame.
function foldPaw(sign,angle,forward,up){
 const i=sign>0?9:11,o=i*16,a=-sign*angle*rad,c=Math.cos(a),s=Math.sin(a);
 const pivot=[.76,sign*.70,.26],p=point(i,pivot);
 for(let j=o;j<o+3;j++){
   const y=rig[j+4],z=rig[j+8];
   rig[j+4]=c*y+s*z;rig[j+8]=c*z-s*y
 }
 const q=point(i,pivot);
 for(let j=0;j<3;j++)rig[o+12+j]+=p[j]-q[j]+rig[j]*forward+rig[8+j]*up
}
// Roll around the long axis through the belly. The chest carries the
// working flipper. The neck counter-rotates to keep the eyes almost level.
const leanWeights=[1,1,.88,1,1,.63,.23,.74,.21,1,.05,1,.05];
function sidePat(sign,lift,tap,recoil){
 sample('idle',0);
 const lean=lift*(29-2.4*recoil)*sign*rad;
 const floor=.18*lift;
 const support=sign>0?11:9;
 for(let id=0;id<13;id++){
   const angle=id===support?0:lean*leanWeights[id];
   const c=Math.cos(angle),s=Math.sin(angle);
   for(let j=16*id;j<16*(id+1);j+=4){
     const y=rig[j+1],z=rig[j+2]-.72*rig[j+3];
     rig[j+1]=c*y-s*z;
     rig[j+2]=s*y+c*z+(.72+floor)*rig[j+3]
   }
 }
 morph[2]=.37*lift;
 morph[3]=floor;
 // Bring the supporting palm forward, just below the chin.
 turnBone(support,sign*.83*lift,.76,-sign*.70);
 rig[support*16+12]+=.14*lift;
 turnBone(5,sign*.10*lift,.79,0);
 turnBone(6,sign*.24*lift,1.01,0);
 pitchChain(5,10*rad*lift);
 const wrist=sign>0?9:11;
 foldPaw(sign,lift*(-25+124*tap),-.12*lift,0);
 pitchChain(wrist,-.42*lift*tap,wrist);
 rig[wrist*16+13]+=sign*(harp?.103+.056*tap:.146)*lift;
 rig[wrist*16+14]+=(harp?.09-.014*tap:.09)*lift;
 morph[0]=.07*lift+.61*recoil
}
// Project the actual whitecoat mesh landmarks for both the contact
// shadow and the impact accents. Its fingers are shorter and further forward.
function patLandmark(p){
 return harp&&rest?.side?pupShape(...p,0):p
}
function restPose({t,side,sign,exit}){
 const lift=ease01(Math.min(t,restLength-t,18)*(1-exit)/18);
 const tap=beats.reduce((v,f)=>v+ease01((t-f+5)/5)*ease01((f+9-t)/7),0)*(1-ease01(exit));
 const recoil=beats.reduce((v,f)=>v+ease01((t-f)/2)*ease01((f+8-t)/6),0)*(1-exit);
 if(side){
   sidePat(sign,lift,tap,recoil);
 }else{
   const end=t<restLength/2?0:restLength;
   sample('sit',(t+(end-t)*exit)*60/restLength);
   const wrist=sign>0?9:11;
   const p=point(wrist,[.76,.70*sign,.26]);
   foldPaw(sign,-lift*61,0,0);
   turnBone(wrist,-sign*lift*(72+78*tap)*rad,p[0],p[1]);
   rig[wrist*16+12]+=lift*(.078+.087*(1-tap)+(harp?.062:0));
   rig[wrist*16+13]-=sign*.077*lift;
   rig[wrist*16+14]+=lift*(.122*tap-.08);
   rig[6*16+14]-=.052*recoil;
   rig[5*16+14]-=.026*recoil
 }
 rig[3*16+10]*=1-.038*recoil;
 rig[3*16+5]*=1+.025*recoil
}
