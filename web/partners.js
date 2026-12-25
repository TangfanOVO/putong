// One skinned scene, two rest meshes. Keep the current gesture, heading,
// camera and animation clock through a species change.
let harp=document.body.dataset.pet==='harp',applyCoat;
let atlas=new Image(),directions,selection=0;
const thumbStyle=document.createElement('style');
document.head.append(thumbStyle);
const atlasFor=white=>white?meta.harpAtlas:atlasURL;
const directionsFor=white=>white?meta.harpDirections:meta.directions?'data:image/webp;base64,'+meta.directions:'assets/directions.webp';
function loadAtlas(){
 const url=atlasFor(harp);
 if(atlas.getAttribute('src')!==url)atlas.src=url;
 thumbStyle.textContent='.thumb{background-image:url("'+url+'")}'
}
function markSpecies(){
 press($('harp'),harp);press($('spotted'),!harp);
 document.title=harp?'扑通 · 竖琴海豹':'扑通 · 斑海豹光标';
 for(const button of [$('spotted'),$('harp')])button.disabled=false
}
async function selectPet(white,remember=false){
 if(!ready||exporting)return;
 const request=++selection;
 if(white===harp)return;
 if(!gl){
   // Keep drawing the current pet until both new sheets are decoded.
   const sheet=new Image(),steps=new Image();
   sheet.src=atlasFor(white);steps.src=directionsFor(white);
   try{await Promise.all([sheet.decode(),steps.decode()])}
   catch{if(request===selection)hint('动作图没有载入，请再点一次');return}
   if(request!==selection)return;
   atlas=sheet;directions=steps
 }
 harp=white;document.body.dataset.pet=white?'harp':'spotted';
 if(gl)applyCoat();
 if(!desktop){
   if(!meta.revision||!gl||!isPlay())loadAtlas();
   if(meta.revision&&gl&&!landing)loadControls();
   if(remember){
     const id=document.body.dataset.pet;
     try{localStorage.setItem('putong.pet',id)}catch{}
     if(location.protocol.startsWith('http')&&new URLSearchParams(location.search).has('pet')){
       const url=new URL(location.href);url.searchParams.set('pet',id);history.replaceState(null,'',url)
     }
   }
   showPartners(false)
 }
 markSpecies();repaint()
}
$('spotted').onclick=()=>selectPet(false,true);
$('harp').onclick=()=>selectPet(true,true);
