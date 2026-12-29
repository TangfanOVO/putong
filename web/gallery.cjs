// Render the public animation reel from the real WebGL rig, including its shadows and FX.
// node gallery.cjs path/to/scene.html frames-directory [proof|banner|site]
const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path');
const {pathToFileURL}=require('url');
(async()=>{
 const out=process.argv[3],proof=process.argv[4]==='proof',banner=process.argv[4]==='banner';
 fs.mkdirSync(out,{recursive:true});
 const br=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--no-first-run','--mute-audio']});
 try{
 const p=await br.newPage({viewport:{width:900,height:730}});
 await p.goto(pathToFileURL(path.resolve(process.argv[2])).href+'#play');
 await p.waitForFunction('typeof ready!=="undefined"&&ready');
 if(process.argv[4]==='site'){
   await p.evaluate(()=>atlas.decode());
   const images=await p.evaluate(()=>{
     if(!renderGPU)throw Error('Requires WebGL 2');
     run(false);
     const buttons=[clips.idle.off+2,...actions.filter(([id])=>id!=='idle').map(([id,,,f])=>clips[id].off+f)];
     const strip=document.createElement('canvas');
     strip.width=144*buttons.length;strip.height=112;
     const dest=strip.getContext('2d');
     buttons.forEach((j,i)=>dest.drawImage(atlas,144*(j%30),112*Math.floor(j/30),144,112,144*i,0,144,112));
     W=canvas.width=520;H=canvas.height=302;
     const a=-49*rad,e=13*rad,s=Math.sin(a),c=Math.cos(a),v=Math.sin(e),z=Math.cos(e);
     sample('idle',2);
     renderGPU([s,c,0],[-c*v,s*v,z],[c*z,-s*z,v],W*.5,H*.5+112,114);
     return {controls:strip.toDataURL('image/webp',.78),entry:canvas.toDataURL('image/webp',.66)}
   });
   for(const [name,data] of Object.entries(images))
     fs.writeFileSync(path.join(out,name+'.webp'),Buffer.from(data.split(',')[1],'base64'));
   return
 }
 const jobs=await p.evaluate(banner=>{
   if(!renderGPU)throw Error('Requires WebGL 2');
   run(false);small=slowGPU=false;manual=false;tab='play'; exportMode();
   function exportMode(){
     W=500;H=404;
     for(const c of [canvas,overlay]){c.width=W*2;c.height=H*2}
     ctx.setTransform(2,0,0,2,0,0)
   }
   const paper=document.createElement('canvas'),pic=document.createElement('canvas');
   paper.width=W*2;paper.height=H*2;pic.width=W;pic.height=H;
   const b=paper.getContext('2d',{alpha:false}),dst=pic.getContext('2d',{alpha:false});
   b.scale(2,2); dst.imageSmoothingQuality='high';
   const logo=document.querySelector('.brand img');
   const schedule=[
     ['idle','发呆',36,27,20,115,0],
     ['left','拍左鳍',20,14,12,118,0],
     ['right','拍右鳍',20,12,-12,118,0],
     ['both','双鳍连拍',24,-12,0,114,0],
     ['call','嗷呜',24,0,22,113,0],
     ['sit','坐起来',34,22,61,94,-46],
     ['walk','蛄蛹',32,61,78,85,46,4],
     ['turn','蹭蹭转圈',42,78,-65,85,46],
     ['run','急蹦',26,-65,-78,85,-46,5],
     ['roll','打滚',31,-78,-37,96,0],
     ['load','想一想',34,-37,14,104,0],
     ['ball','顶球',62,14,54,76,0],
     ['dizzy','转晕了',55,54,19,105,0],
     ['stretch','伸个懒腰',41,19,49,105,0],
     ['down','趴下',20,49,38,108,0],
     ['sleep','睡着了',34,38,35,109,0],
     ['wake','睡醒啦',30,35,27,115,0]
   ];
   // The README plays three independent, seamless chapters side by side.
   const previous=schedule.map((_,i)=>(i+schedule.length-1)%schedule.length);
   if(banner){
     for(const [first,last] of [[0,6],[7,11],[12,16]]){
       previous[first]=last;schedule[first][3]=schedule[last][4]
     }
   }
   const jobs=[];
   schedule.forEach(([id,name,len,start,end,mag,offset,cycles=1],i)=>{
      for(let j=0;j<len;j++)jobs.push([i,j])
   });
   const smooth=x=>ease01(Math.min(1,Math.max(0,x)));
   const mix=(a,b,t)=>a+(b-a)*t;
   window.paint=([i,j])=>{
     const [id,title,len,start,end,mag,offset,cycles=1]=schedule[i],prev=schedule[previous[i]];
     const t=j/len,trans=smooth(t*3.1),phase=t*cycles;
     let amount=phase%1;
     if(id==='idle')amount=Math.min(1,t*1.09);
     if(id==='left'||id==='right')amount=Math.min(1,t*1.21);
     key=id;frame=clips[id].n*amount; sample(key,frame);
     const step=isMove()?poseStep(id,amount):0;
     const side=isMove()?(Math.floor(phase)+step/.47)/cycles:smooth(t);
     let ang=mix(start,end,smooth(t));
     if(id==='turn')ang=mix(start,end,smooth((t-.14)/.77));
     const a=ang*rad,e=13*rad,c=Math.cos(a),s=Math.sin(a),z=Math.cos(e),v=Math.sin(e);
     const r=[s,c,0],u=[-c*v,s*v,z],d=[c*z,-s*z,v];
     const m=mix(prev[5],mag,id==="ball"?smooth(t*10):trans);
     let cx=W/2+mix(prev[6],offset,side)-step*s*m;
     let cy=298+step*c*v*m;
     if(id==='ball'){
        const k=smooth(t*10)*smooth((1-t)*10);
        for(let ii=0;ii<208;ii++)rig[ii]=mix((ii%16%5===0)?1:0,rig[ii],k);
        rig[13*16+14]+=2.8*(1-k);
        cy+=14*k
     }
     b.fillStyle='#dcecf3';b.fillRect(0,0,W,H);
     ctx.clearRect(0,0,W,H);
     if(id==='load')thinking(r,u,cx,cy,m);
     renderGPU(r,u,d,cx,cy,m);
     accents(r,u,cx,cy,m,false);
     b.drawImage(canvas,0,0,W,H);b.drawImage(overlay,0,0,W,H);
     if(banner){
       b.textAlign='center';b.textBaseline='middle';b.fillStyle='#284654';
       b.font='600 25px "PingFang SC",sans-serif';
       b.fillText(title,W/2,365);
       return
     }
     b.fillStyle='#1d3443';b.textAlign='left';b.textBaseline='middle';
     b.drawImage(logo,19,18,41,41);
     b.font='700 25px "PingFang SC",sans-serif';b.fillText('扑通',66,40);
     b.textAlign='right';b.font='600 17px Menlo,monospace';
     b.fillStyle='#65828f';b.fillText(String(i+1).padStart(2,'0')+' / 17',W-25,40);
     b.textAlign='center';b.fillStyle='#1b374a';b.font='700 26px "PingFang SC",sans-serif';
     b.fillText(title,W/2,371);
     dst.drawImage(paper,0,0,W,H);
     if(gl.getError())throw Error('GL error');
     return pic.toDataURL('image/png').split(',')[1]
   };
   if(!banner)return jobs;
   const chapters=[jobs.slice(0,190),jobs.slice(190,385),jobs.slice(385)];
   const render=window.paint;
   pic.width=960;pic.height=258;dst.imageSmoothingQuality='high';
   window.paint=n=>{
     chapters.forEach((track,i)=>{
       const start=[83,155,133][i];
       render(track[(start+Math.floor(n*track.length/150))%track.length]);
       dst.drawImage(paper,0,0,paper.width,paper.height,i*320,0,320,258)
     });
     if(gl.getError())throw Error('GL error');
     return pic.toDataURL('image/png').split(',')[1]
   };
   return Array.from({length:150},(_,i)=>i)
 },banner);
 let prev=-1;
 for(const [n,job] of jobs.entries()){
   if(proof&&job[1]!==[18,6,6,7,8,16,13,22,8,15,13,50,35,20,14,14,18][job[0]])continue;
   if(!banner&&job[0]!==prev){prev=job[0];console.log(prev+1,n,jobs.length)}
   let data=await p.evaluate(job=>window.paint(job),job);
   fs.writeFileSync(path.join(out,(proof?'proof'+String(job[0]).padStart(2,'0'):String(n).padStart(4,'0'))+'.png'),Buffer.from(data,'base64'));
 }
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
