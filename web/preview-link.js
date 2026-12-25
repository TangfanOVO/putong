// A locally opened preview owns only its page, never the whole browser.
// The panel itself runs the same HTML and must never claim this link.
async function linkPreview(){
 if(desktop || !('WebSocket' in window) || !/Mac|Win/.test(navigator.platform))return;
 const online=location.origin==='https://tangfanovo.github.io'&&location.pathname.startsWith('/putong/');
 if(!online&&location.protocol!=='file:'&&!['http://127.0.0.1:8756','http://localhost:8756'].includes(location.origin))return;
 if(online){
   // Opening the public homepage should never prompt visitors for LAN access.
   try{if((await navigator.permissions.query({name:'local-network-access'})).state!=='granted')return}
   catch{return}
 }
 let socket=null,inside=false,timer=0,retry=0;
 const hovered=()=>!document.hidden&&document.documentElement.matches(':hover');
 function beat(){
   if(!inside||document.hidden)return;
   if(socket?.readyState===WebSocket.OPEN){socket.send('in');return}
   if(socket||performance.now()<retry)return;
   const link=new WebSocket('ws://127.0.0.1:48756/preview','putong-preview-v1');
   socket=link;
   link.onopen=()=>{if(inside&&socket===link)link.send('in')};
   link.onclose=()=>{if(socket===link){socket=null;retry=performance.now()+3500}};
 }
 function enter(){
   if(inside||document.hidden)return;
   inside=true;retry=0;
   previewSound(true);beat();timer=setInterval(beat,600)
 }
 function leave(){
   if(!inside)return;
   inside=false;clearInterval(timer);previewSound(false);
   if(socket?.readyState===WebSocket.OPEN)socket.send('out')
 }
 function close(){
   leave();const old=socket;socket=null;old?.close()
 }
 function resume(){if(hovered()&&document.hasFocus())enter()}
 const root=document.documentElement;
 root.addEventListener('pointerenter',enter);
 root.addEventListener('pointerleave',leave);
 window.addEventListener('pointermove',e=>{
   if(e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight)leave();
   else enter()
 },true);
 window.addEventListener('pointerdown',enter,true);
 window.addEventListener('blur',leave);
 window.addEventListener('focus',resume);
 window.addEventListener('pagehide',close);
 window.addEventListener('pageshow',resume);
 document.addEventListener('visibilitychange',()=>document.hidden?close():resume());
 resume()
}
