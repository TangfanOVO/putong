// The action buttons need only twelve stills from the full 870-frame atlas.
function loadControls(){
 const icons=[moves.idle,...Object.values(moves).filter(b=>b!==moves.idle)].map(b=>b.querySelector('.thumb'));
 if(!icons.length)return;
 icons.forEach((icon,i)=>{
   icon.style.backgroundImage='url(assets/'+(harp?'harp-':'')+'controls.webp?v='+meta.revision+')';
   icon.style.backgroundSize=icons.length*100+'% 100%';
   icon.style.backgroundPosition= i*100/(icons.length-1)+'% 0'
 })
}
// The first rig uses the desktop vertex layout and one compact, temporal
// delta stream per animation channel. Decode all 17 actions before frame 1.
function decodeTracks(read,frames,channels){
 const src=read(Int16Array,frames*channels),dst=new Float32Array(src.length);
 for(let k=0,i=0;k<channels;k++){
   let sum=0;
   for(let j=k;j<dst.length;j+=channels)dst[j]=(sum+=src[i++])/1024
 }
 return dst
}
async function refine(){
 if(!gl||navigator.connection?.saveData)return;
 try{
   const response=await fetch('assets/rig.bin?v='+meta.revision,{priority:'low'});
   if(!response.ok)return;
   const detail=await unpackScene(response.body,false);
   if(gl.isContextLost())return;
   upload(detail);
   repaint()
 }catch{
   // The embedded model can finish every action on its own.
 }
}
