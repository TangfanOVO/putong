// Run after build.py. A deterministic clock drives the WebView2 message
// handler in Chrome, without an overlay or any real desktop input.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:process.platform==='darwin'?['--mute-audio','--use-angle=metal']:['--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:218,height:210},reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    window.requestAnimationFrame=()=>1;
    window.putongPanel=true;
    window.chrome??={};window.chrome.webview={
      postMessage(){},
      addEventListener(type,handler){
        if(type==='message')window.input=(...data)=>handler({data})
      }
    }
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../dist/scene.html')).href);
  await page.waitForFunction('typeof ready!=="undefined"&&ready',null,{polling:50});
  console.log(await page.evaluate(()=>{
    function check(value,msg){if(!value)throw Error(msg)}
    check(winPanel,'WebView2 bridge required');check(renderGPU,'WebGL required');
    const reset=(heading=0,size=21)=>{input('start',0,0,size,0);yaw=heading};
    const go=(degrees,r)=>input('move',r*Math.sin(degrees*rad),-r*Math.cos(degrees*rad));
    const step=(n,hz=60)=>{for(let i=0;i<n;i++)advance(1/hz)};
    for(const hz of [30,60,120]){
      for(const first of ['left','right']){
        const other=first==='right'?'left':'right';
        reset();input('game',0,0,1);input(first,0,0);
        const impacts=[];
        for(let i=0;i<Math.round(hz*.75);i++){
          if(i<hz*.19)input(i%2?first:other,0,0);
          input('move',50+i*3,80-i);
          const f=frame,k=key;
          advance(1/hz);
          if(isPat(k)&&f<11&&frame>=11)impacts.push(k);
          check(!ballFollow&&!petPress,'game drag');
        }
        check(impacts.join()===first+','+other,'distinct game impacts '+hz+' '+impacts);
        check(!nextPat,'no stale game strikes');
      }
    }
    reset();input('left',0,0);input('move',30,0);
    for(let i=0;i<14;i++){
      holdUntilSample=0;input('held');advance(.18);
      check(ballFollow,'verified drag');
    }
    holdUntilSample=0;advance(.016);
    check(!ballFollow&&!petPress&&key!=='ball','lost release and host silence');
    input('held');input('move',100,0);
    check(!ballFollow&&!petPress,'late confirmation cannot revive drag');
    reset();input('left',0,0);input('move',30,0);input('game',0,0,1);
    check(key==='left'&&!ballFollow&&!petPress,'first capture becomes pat');
    input('right',0,0);input('cancel');
    check(!nextPat,'focus clears pending strike');
    // In profile the centre of the panel is x=0 in model space. Keep
    // the motion clock fixed so even a shifting spot or rim is detectable.
    function checkRear(sign){
      reset(sign*90,28);frame=12;draw();
      const {drawingBufferWidth:w,drawingBufferHeight:h}=gl,half=Math.floor(w/2);
      function readRear(){
        const pixels=new Uint8Array(half*h*4);
        gl.readPixels(sign>0?0:w-half,0,half,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels
      }
      const initial=readRear();
      check(initial.some((x,i)=>i%4===3&&x===255),'rear visible');
      for(const look of [-47.5,47.5])for(const lift of [-.54,1]){
        Object.assign(steering,{look,lift,chest:lift,lean:0});draw();
        check(Math.abs(bend[1])>.8,'full neck turn');
        if(lift<0)checkCheek();
        const next=readRear();
        const changes=next.reduce((n,x,i)=>n+(x!==initial[i]),0);
        check(!changes,'rear pixels changed: '+changes+' '+[harp,sign,look])
      }
    }
    // The inside cheek must retain area and orientation when the muzzle
    // drops toward the planted wrist. Sample the horizontal Jacobian of
    // the turn in posed space, independently of camera angle or texture.
    function checkCheek(){
      const h=.002;
      for(let i=20;i<=32;i++)for(let j=7;j<=13;j++)for(let k=4;k<=14;k++){
        const x=i*.05,y=Math.sign(bend[1])*j*.05,z=k*.05;
        const p=bentPoint([x,y,z]),q=bentPoint([x+h,y,z]),r=bentPoint([x,y+h,z]);
        const area=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
        if(!(area>.25*h*h))throw Error('cheek pinched at '+[harp,bend[1],x,y,z])
      }
    }
    function checkArch(){
      // Compare the exact same idle frame without the look. A translated
      // skull would move both landmarks up by the same amount.
      const nose=harp?[2.015,0,.61]:[1.87,0,.68];
      const forehead=harp?[1.77,0,1.10]:[1.60,0,1.23];
      const raised=rig.slice();
      const landmarks=()=>[nose,forehead].map(p=>bentPoint(point(6,p)));
      const [tip,brow]=landmarks();
      const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
      sample(key,frame);
      const low=point(6,nose),top=point(6,forehead);
      check((tip[2]-low[2])-(brow[2]-top[2])>.18,'muzzle leads forehead');
      check(Math.abs(gap(tip,brow)-gap(low,top))<.012,'rigid skull');
      const angles=[4,5,6].map(i=>Math.asin(raised[i*16+2])-Math.asin(rig[i*16+2]));
      check(angles[0]>.09&&angles[0]<angles[1]&&angles[1]<angles[2]&&angles[2]>.54,'chest, nape, skull pitch');
      for(const id of [0,1,2,3,7,8,9,10,11,12]){
        for(let i=16*id;i<16*(id+1);i++)check(raised[i]===rig[i],'ground contacts and rear stable')
      }
      rig.set(raised)
    }
    for(const white of [0,1]){
      input('pet',0,0,white);
      for(const side of [-1,1])checkRear(side);
      for(const hz of [30,60,120]){
        for(const size of [15,21,28]){
          const r=watchRadius(size),outer=1.24*r;
          // Use screen coordinates for looking. Near the origin a vertical
          // pass is a nod, even when it crosses behind a side-facing body.
          for(const heading of [0,47,90,137,-180,-90]){
            reset(heading,size);
            const move=(x,y)=>{input('move',x*r,-y*r);step(.39*hz,hz);draw()};
            move(0,-.98);
            check(steering.lift>.98&&Math.abs(steering.look)<.2,'straight up');
            checkArch();
            const muzzleZ=()=>point(6,harp?[2.01,0,.61]:[1.87,0,.68])[2];
            const up=muzzleZ();
            move(0,0);
            const middle=muzzleZ();
            move(0,.98);
            const low=muzzleZ();
            check(steering.lift<-.51&&low>.18&&middle-low>.12&&up-middle>.35,'nose dips below neutral without hitting ice');
            check(Math.abs(steering.look)<.2&&rig[6*16+2]<-.2,'straight down');
            for(const sign of [1,-1]){
              move(sign*.68,-.68);
              const look=steering.look;
              const profile=Math.abs(heading)===90&&Math.sign(heading)===sign;
              check((profile?Math.abs(look)>8&&Math.abs(look)<11:Math.abs(look)>40)&&steering.lift>.81,'diagonal high');
              move(sign*.68,.68);
              check(Math.abs(look-steering.look)<.15&&steering.lift<-.38,'independent pitch');
              check((Math.cos(heading*rad)<-.001?-1:1)*sign*look>0,'mirrored screen gaze');
              check(!hop&&yaw===heading&&centerX===0&&centerY===0,'planted gaze');
            }
            for(let i=0;i<=2*hz;i++){
              go(i*180/hz,r*.94);
              const last=steering.look;
              advance(1/hz);
              check(!hop&&!steering.orbit&&yaw===heading&&key==='idle'&&!centerX&&!centerY,'planted circle');
              if(i>hz*.25)check(Math.abs(last-steering.look)*hz<244,'no seam across the neck axes')
            }
          }
          for(const sign of [1,-1]){
            reset(sign*90,size);
            for(const x of [-9,9,-9]){
              input('move',x*sign,0);step(hz*.38,hz);
              check(yaw===sign*90&&!hop&&!steering.turned,'short reversal');
            }
          }
          reset(-90,size);
          for(let i=-12;i<=12;i++){
            input('move',i,-8);advance(1/hz);
            check(yaw===-90&&!steering.orbit,'straight swipe past nose');
          }
          reset(0,size);
          go(100,r);step(hz*.45,hz);draw();
          check(steering.look>25&&yaw===0,'close target does not spin body');
          go(100,outer);step(Math.ceil(.10*hz),hz);draw();
          check(steering.look>40&&yaw===0&&steering.lift>.82,'head leads pivot');
          step(hz*.76,hz);draw();
          check(!hop&&yaw>12&&yaw<29&&steering.look>45&&steering.lift>.97,'partial pivot');
          const settled=yaw;
          step(hz*.52,hz);
          check(Math.abs(yaw-settled)<.2,'held gaze never ratchets');
          for(const sign of [1,-1]){
            let last=0;
            const base=sign*137;
            for(let a=74;a<=145;a++){
              reset(base,size);
              go(base+sign*a,outer);
              step(hz*1.1,hz);
              const amount=sign*wrap(yaw-base);
              check(!hop&&amount>=last-.01&&amount-last<2.4,'smooth one-degree increments');
              check(a>78||amount<.5,'no cliff after 75 degrees');
              last=amount
            }
          }
        }
        const outer=watchRadius(21)*1.24;
        let lastTurn=0;
        for(let r=15;r<=52;r++){
          reset();go(90,r);step(hz,hz);
          check(!hop&&yaw>=lastTurn&&yaw-lastTurn<10,'gradual transfer to short step '+[r,yaw,lastTurn]);
          lastTurn=yaw
        }
        reset();go(90,53);step(.1*hz,hz);check(!hop&&yaw<26,'short step starts with head');
        step(hz,hz);check(!hop&&Math.abs(centerX-53)<2,'short step arrival');
        for(const sign of [1,-1]){
          reset();
          for(let i=0;i<hz*1.4;i++){
            go(sign*Math.min(90,i*150/hz),outer);
            const last=yaw;
            advance(1/hz);
            check(Math.abs(wrap(yaw-last))*hz<90,'lateral look angular velocity')
          }
          check(!hop&&Math.abs(yaw-sign*14)<.5,'sweeping to the side keeps hips mostly planted');
          reset();let total=0;
          for(let i=0;i<3*hz;i++){
            const before=yaw;
            go(sign*120*i/hz,outer);advance(1/hz);
            const delta=wrap(yaw-before)*sign;
            check(delta>=-.001&&delta<=286/hz,'continuous orbit');
            total+=delta;
          }
          check(total>325&&total<361&&key==='idle'&&!hop,'full turn');
          step(hz*.64,hz);
          const planted=yaw;
          go(planted+sign*38,outer);step(hz*.46,hz);
          check(yaw===planted&&sign*steering.look>34,'fresh glance after orbit '+[yaw,planted,steering.look,key,steering.turned]);
          reset();go(sign*179.5,outer);
          for(let i=0;i<hz;i++){
            const before=yaw;go(sign*(i%2?-179.5:179.5),outer);advance(1/hz);
            check(sign*wrap(yaw-before)>=-.01,'reversal at the seam');
          }
          check(Math.abs(yaw)>171,'crossed seam');
          draw();const heading=displayedHeading;input('right',0,0);step(.2*hz,hz);draw();
          check(key==='right'&&Math.abs(wrap(heading-displayedHeading))<.1,'back-facing pat');
          reset();go(sign*90,460);step(Math.ceil(.09*hz),hz);go(-sign*90,460);
          for(let i=0;i<hz*.42;i++){
            const x=centerX,y=centerY;advance(1/hz);
            check((centerX-x)*Math.sin(yaw*rad)+(centerY-y)*Math.cos(yaw*rad)>-.001,'backwards slide');
          }
          check(Math.abs(centerX+sign*460)<3,'fast retarget');
        }
      }
      for(const side of [false,true]){
        for(const heading of [40,-40]){
          reset(heading);input('action',0,0,13+Number(side));step(38);draw();
          check(rest&&rest.side===side&&yaw===heading,'idle request');
          const tip=()=>point(rest.sign>0?9:11,patLandmark([.62,rest.sign*1.14,.06]));
          const high=tip();step(10);draw();
          if(side){
            const tilt=id=>Math.atan2(rig[id*16+6],rig[id*16+5])/rad;
            check(rest.sign*tilt(3)>20&&rest.sign*tilt(3)<32&&Math.abs(tilt(6))<12,'inclined chest, upright head');
            const palm=point(rest.sign>0?11:9,[.62,-1.14*rest.sign,.06]);
            check(Math.abs(palm[2]-morph[3]-.06)<.02,'supporting palm planted');
            check(tip()[2]-morph[3]>.22&&tip()[2]-morph[3]<.5,'pat on flank')
          }
          check(Math.hypot(...tip().map((x,i)=>x-high[i]))>.50,'flipper reaches belly');
          step(30);draw();check(Math.abs(rest.t-39)<.1,'second beat');
          input('move',180,0);step(12);draw();
          check(!rest&&isMove(),'resume pursuit');
          reset(heading);input('action',0,0,13+Number(side));step(48);draw();
          const before=rig.slice(0,208);input('right',0,0);draw();
          check(!rest&&key==='right'&&before.every((v,i)=>Math.abs(rig[i]-v)<.01),'click interrupts without snapping');
          step(24);draw();check(key==='right'&&rig[10]>.8,'return upright on click');
        }
      }
      const first=nextSide;
      for(const side of [first,!first]){
        reset();go(95,11);step(162);draw();check(rest&&rest.side===side,'alternate idle');
        step(208);draw();check(!rest&&key==='sleep'&&!bend[1],'sleep after turning');
      }
      reset();go(22,11);step(16);input('left',0,0);input('move',130,-130);step(16);draw();
      check(key==='ball'&&ballFollow&&!bend[1],'ball contact');
      check(gl.getError()===0,'WebGL draw');
    }
    return 'PASS both seals, three sizes, 30/60/120 Hz, four-way gaze, small circles, neck pitch, cheek volume, stable rear pixels, ground contact, progressive pivot, short steps, orbit, seam, pat, retarget, both belly pats, wake on move, sleep and ball'
  }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1});
