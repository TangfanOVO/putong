// The desktop panel uses the same scene. All pointer samples are transient
// screen coordinates in points. The native view never receives keystrokes.
let petSize=21,petPress=null,postedX,postedY;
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
   resetSteering();postedX=postedY=undefined;
   petSize=a;previewSound(true);volume(b);petPress=null;trail.length=0;shakeUntil=0;
   centerX=goalX=x;centerY=goalY=y;lastInput=[x,y];holdUntil=0;
   follow();return;
 case 'stop':run(false);petPress=null;previewSound(false);return;
 case 'pet':selectPet(a===1);return;
 case 'size':petSize=a;postedX=undefined;repaint();return;
 case 'volume':volume(a);if(a>0)sound('pat',.55);return;
 case 'action':
   petPress=null;
   if(a===10){eventClip('down');queue=['sleep'];return}
   eventClip(['left','right','both','ball','load','roll','dizzy','stretch','call','sit','down','wake','turn'][a]);return;
 case 'move':
   if(petPress){
     if(Math.hypot(x-petPress[0],y-petPress[1])>5||ballFollow)toss(e)
   }else space.onpointermove(e);
   return;
 case 'up':
   petPress=null;if(ballFollow)release();return;
 case 'wheel':scrollSeal(a,b);return;
 }
 lastInput=[x,y];trail.length=0;
 petPress=kind==='left'||kind==='double'?[x,y]:null;
 if(kind==='double')kind='both';
 if(clips[kind])eventClip(kind)
}
