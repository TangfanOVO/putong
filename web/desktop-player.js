// The desktop panel uses the same scene. All pointer samples are transient
// screen coordinates in points. The native view never receives keystrokes.
let petSize=21,petPress=null,postedX,postedY,gameInput=false;
// Only keep dragging while the host confirms the physical left button.
let holdUntilSample=0,nextPat=null;
const patContactEnd=13; // Impact is frame 11. Leave the splash on screen too.
function checkDesktopHold(){
 if(petPress&&performance.now()>holdUntilSample)desktopInput('cancel')
}
function finishGamePat(){
 if(!nextPat||frame<patContactEnd||!isPat(key))return;
 const [gx,gy]=[goalX,goalY];
 eventClip(nextPat);nextPat=null;
 goalX=gx;goalY=gy
}
function movePanel(){
 if(centerX===postedX&&centerY===postedY)return;
 postedX=centerX;postedY=centerY;
 desktop.postMessage({x:centerX,y:-centerY})
}
function startDesktop(){
 small=true;manual=false;layout();yaw=58;pitch=13;
 setClip('idle');run(false);
 desktop.postMessage({ready:true,gpu:!!renderGPU})
}
function desktopInput(kind,x=0,y=0,a=0,b=0){
 if(!desktop||!ready)return;
 y=-y;
 const e={target:space,clientX:x,clientY:y,buttons:0};
 switch(kind){
 case 'start':
   resetSteering();postedX=postedY=undefined;gameInput=false;nextPat=releaseAt=null;
   petSize=a;previewSound(true);volume(b);petPress=null;trail.length=0;shakeUntil=0;
   centerX=goalX=x;centerY=goalY=y;lastInput=[x,y];holdUntil=0;
   follow();return;
 case 'stop':desktopInput('cancel');run(false);previewSound(false);return;
 case 'held':
   if(petPress)holdUntilSample=performance.now()+850;
   return;
 case 'game':
 case 'cancel':{
   // Some games hide the pointer only after the first drag packet.
   const aiming=kind==='game'&&a&&ballFollow&&petPress;
   if(kind==='game')gameInput=!!a;
   petPress=nextPat=releaseAt=null;trail.length=0;
   if(ballFollow){holdUntil=0;releaseGaze();follow()}
   if(aiming)eventClip('left');
   return
 }
 case 'pet':selectPet(a===1);return;
 case 'size':petSize=a;postedX=undefined;repaint();return;
 case 'volume':volume(a);if(a>0)sound('pat',.55);return;
 case 'action':
   petPress=nextPat=null;
   if(a===13||a===14){
     if(!renderGPU||reduced.matches){eventClip('sit');return}
     follow();goalX=centerX;goalY=centerY;resetSteering();startRest(a===14);return
   }
   if(a===10){eventClip('down');queue=['sleep'];return}
   eventClip(['left','right','both','ball','load','roll','dizzy','stretch','call','sit','down','wake','turn'][a]);return;
 case 'move':
   checkDesktopHold();
   if(!petPress&&isPat(key)&&frame<patContactEnd){
     // Let a pat reach its impact even when the camera recenters the cursor.
     lastInput=[x,y];target(e);return
   }
   if(petPress){
     if(Math.hypot(x-petPress[0],y-petPress[1])>5||ballFollow)toss(e)
   }else space.onpointermove(e);
   return;
 case 'up':
   petPress=null;if(ballFollow)release();return;
 case 'wheel':nextPat=null;scrollSeal(a,b);return;
 }
 lastInput=[x,y];trail.length=0;
 petPress=!gameInput&&(kind==='left'||kind==='double')?[x,y]:null;
 if(petPress)holdUntilSample=performance.now()+850;
 if(kind==='double')kind='both';
 // Bound the backlog to one opposite strike, even at high fire rates.
 if(gameInput&&isPat(kind)&&isPat(key)&&frame<patContactEnd){
   if(kind!==key)nextPat=kind;
   return
 }
 nextPat=null;
 if(clips[kind])eventClip(kind)
}
