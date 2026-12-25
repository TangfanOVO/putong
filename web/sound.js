// Short, locally synthesized foley. Cache the dry sounds and vary pitch
// just enough that a run of belly landings doesn't sound mechanical.
let audioCtx,bus,vol=.42,lastVolume=.42,volumeTimer,stepCount=0,lastStep=-1;
const buffers=new Map();
let audible=true;
function previewSound(value){
 audible=value;
 if(bus)bus.gain.setTargetAtTime(audible?vol:0,audioCtx.currentTime,.006)
}
try{
 const saved=localStorage.getItem('putong.sfx');
 if(saved!==null&&Number.isFinite(+saved))vol=clip(+saved,0,1)
}catch{}
function soundIcon(){
 const el=$('sound');
 el.innerHTML=icon(vol?'sound':'mute');press(el,vol>0);
 el.title=vol?'关闭音效':'开启音效';el.setAttribute('aria-label',el.title);
 $('level').value=Math.round(vol*100);
 if(vol)lastVolume=vol
}
function unlock(){
 if(!vol||!window.AudioContext)return;
 if(!audioCtx){
   audioCtx=new AudioContext({latencyHint:'interactive'});
   bus=audioCtx.createGain();bus.gain.value=audible?vol:0;bus.connect(audioCtx.destination)
 }
 if(audioCtx.state==='suspended'||audioCtx.state==='interrupted')audioCtx.resume().catch(()=>{})
}
function volume(n){
 vol=clip(n,0,1);unlock();
 if(bus)bus.gain.setTargetAtTime(audible?vol:0,audioCtx.currentTime,.008);
 try{localStorage.setItem('putong.sfx',String(vol))}catch{}
 soundIcon()
}
for(const ev of ['pointerdown','pointerup','keydown','click'])document.addEventListener(ev,unlock,{capture:true,passive:true});
function cueBuffer(kind){
 if(buffers.has(kind))return buffers.get(kind);
 const sr=audioCtx.sampleRate;
 const length={pat:.16,land:.16,flop:.27,sweep:.19,spin:.51,woozy:.62,ball:.18,call:.34}[kind];
 const buf=audioCtx.createBuffer(1,Math.ceil(sr*length),sr),p=buf.getChannelData(0);
 let lo=0,mid=0,phi=0;
 for(let i=0;i<p.length;i++){
   const t=i/sr,q=i/p.length,r=Math.random()*2-1;
   lo+=(r-lo)*(1-Math.exp(-2600/sr));mid+=(r-mid)*(1-Math.exp(-14300/sr));
   const puff=mid-lo,decay=s=>Math.exp(-t/s);
   function voice(hz){phi+=2*pi*hz/sr;return Math.sin(phi)}
   let v;
   switch(kind){
     case 'pat':
       v=.9*puff*decay(.023)+.39*voice(175+390*decay(.013))*decay(.038)
          +.22*Math.sin(2.35*phi)*decay(.022)+.33*puff*Math.exp(-Math.abs(t-.024)*160);break;
     case 'land':
       v=(.35*voice(89+144*decay(.021))+.12*Math.sin(2.09*phi)+.44*lo+.115*puff)*decay(.04);break;
     case 'flop':
       v=(.58*voice(76+196*decay(.025))+.17*Math.sin(1.96*phi)+.75*lo+.35*puff)*decay(.065);break;
     case 'sweep':case 'spin':
       v=Math.sin(pi*q)**2*(.33*puff+.61*lo+.055*voice(260+310*q));break;
     case 'woozy':
       v=.26*voice(670-400*q+106*Math.sin(30*q)*(1-q))*Math.sin(pi*q**.61)**2;break;
     case 'ball':
       v=(.59*voice(209+310*decay(.029))+.19*Math.sin(1.97*phi)+.19*puff)*decay(.052);break;
     case 'call':
       v=(.48*Math.tanh(2.5*voice(265+112*Math.sin(q*4.1)+9*Math.cos(q*39)))+.14*Math.sin(2.01*phi)+.43*lo)
         *Math.min(1,q*12)*(1-q)**1.6;break
   }
   p[i]=Math.tanh(v)*Math.min(1,t*800,(length-t)*125)
 }
 buffers.set(kind,buf);return buf
}
function sound(kind,gain=1,pitch=1){
 if(!audible||!vol||!audioCtx||audioCtx.state!=='running'||document.hidden)return;
 const t=audioCtx.currentTime;
 if(kind==='land'){
   stepCount=t-lastStep>.42?1:stepCount+1;
   lastStep=t;gain*=stepCount===1?.82:stepCount<5?.58:.45;
   pitch*=.94+Math.random()*.12
 }
 const src=audioCtx.createBufferSource(),g=audioCtx.createGain();
 src.buffer=cueBuffer(kind);src.playbackRate.value=pitch;g.gain.value=gain;
 src.connect(g);g.connect(bus);src.start()
}
const cues={
 left:[[6,'sweep',.65],[11,'pat']],right:[[6,'sweep',.65],[11,'pat',1,.96]],
 both:[[6,'sweep'],[11,'pat',1.08,.88],[21,'pat',1,1.08]],
 call:[[5,'call',.65],[20,'call',.55,.87]],ball:[[0,'ball'],[30,'ball',1,1.06],[57,'ball',1,.96]],
 roll:[[4,'spin'],[22,'land'],[37,'flop',.54]],turn:[[12,'spin'],[36,'spin',.8,1.12]],
 dizzy:[[6,'spin'],[25,'spin',1.1,1.25],[54,'flop'],[56,'woozy']]
};
function cueFrames(k,from,to){
 for(const [f,...args] of cues[k]||[]){
    if((from<=f&&to>f&&f===0)||(from<f&&to>=f))sound(...args)
 }
}
$('sound').onclick=()=>{
 volume(vol?0:lastVolume);sound('pat');
 $('volume').hidden=false;clearTimeout(volumeTimer);volumeTimer=setTimeout(()=>$('volume').hidden=true,2800)
};
$('level').oninput=e=>{clearTimeout(volumeTimer);volume(+e.target.value/100)};
$('level').onchange=()=>{sound('pat');volumeTimer=setTimeout(()=>$('volume').hidden=true,1700)};
soundIcon();
