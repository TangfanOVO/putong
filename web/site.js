// Included only in the hosted page. A WebGL browser can start before
// the thumbnail atlas finishes downloading.
async function loadRig(full){
 if(full){
   const response=await fetch('assets/rig.bin?v='+meta.parts[0].split('=')[1]);
   if(!response.ok)throw Error('HTTP '+response.status);
   return response.body
 }
 let completed=0;
 const pieces=await Promise.all(meta.parts.map(async path=>{
   for(let attempt=0;attempt<2;attempt++){
     try{
       const response=await fetch(path,{cache:attempt?'reload':'default'});
       if(!response.ok)throw Error('HTTP '+response.status);
       const bytes=await response.arrayBuffer();
       $('status').textContent='正在唤醒小海豹 · '+Math.round(++completed/meta.parts.length*100)+'%';
       return bytes
     }catch(error){if(attempt)throw error}
   }
 })).catch(()=>null);
 if(pieces)return new Blob(pieces).stream();
 const fallback=await fetch('assets/rig.bin?v='+meta.parts[0].split('=')[1]);
 if(!fallback.ok)throw Error('请刷新重试');
 return fallback.body
}
