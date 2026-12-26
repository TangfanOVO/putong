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
    for(const white of [0,1]){
      input('pet',0,0,white);
      for(const hz of [30,60,120]){
        for(const size of [15,21,28]){
          const r=.52*size;
          reset(0,size);
          for(const target of [26,-26,11]){
            go(target,r);step(hz/3,hz);draw();
            check(!hop&&yaw===0&&centerX===0&&centerY===0,'planted gaze');
            check(Math.abs(steering.look-target)<.2&&Math.sign(bend[1])===Math.sign(target),'head direction');
          }
          go(100,r);step(Math.ceil(.1*hz),hz);draw();
          check(steering.look>12&&yaw>0&&yaw<85&&steering.lift>.3,'head leads chest');
          step(hz*.62,hz);draw();
          check(!hop&&Math.abs(yaw-100)<7&&steering.lift<.005,'settled pivot');
        }
        for(const sign of [1,-1]){
          reset();let total=0;
          for(let i=0;i<3*hz;i++){
            const before=yaw;
            go(sign*120*i/hz,11);advance(1/hz);
            const delta=wrap(yaw-before)*sign;
            check(delta>=-.001&&delta<=521/hz,'continuous orbit');
            total+=delta;
          }
          check(total>325&&total<361&&key==='idle'&&!hop,'full turn');
          reset();go(sign*179.5,12);
          for(let i=0;i<hz;i++){
            const before=yaw;go(sign*(i%2?-179.5:179.5),12);advance(1/hz);
            check(sign*wrap(yaw-before)>=-.01,'reversal at the seam');
          }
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
      reset();go(95,11);step(370);draw();check(key==='sleep'&&!bend[2],'sleep after turning');
      reset();go(22,11);step(16);input('left',0,0);input('move',130,-130);step(16);draw();
      check(key==='ball'&&ballFollow&&!bend[2],'ball contact');
      check(gl.getError()===0,'WebGL draw');
    }
    return 'PASS both seals, three sizes, 30/60/120 Hz, gaze, pivot, orbit, seam, pat, retarget, sleep and ball'
  }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1});
