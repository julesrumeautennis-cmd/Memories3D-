import './style.css';
import {seeds,tags} from './memories.js';
import seedHashes from './seed-hashes.json';
import {read,change,prepare} from './store.js';
import {decorate} from './orbits.js';
import {startWorld} from './world.js';
import {onEntry} from './music.js';

const $=id=>document.getElementById(id);
const dialog=$('upload');
let memories=[...seeds],world,view,viewer,nav=0,toastTimer,progress='';
let files=[],saving=false,modelQueue=[],working=false;
let cameraPromise;
const active=new Set();
async function refresh() {
  const rows=await read('meta');
  const byId=new Map(rows.map(m=>[m.id,m]));
  memories=[...seeds.map(s=>({...s,...byId.get(s.id)})),...rows.filter(m=>!seeds.some(s=>s.id===m.id)).sort((a,b)=>a.created-b.created)];
  homePhotos();jobs();
}
function homePhotos(){
  $('memory-count').textContent=memories.length+' memories in orbit';
  $('avatar').style.setProperty('--growth', Math.min(1.16, 1 + (memories.length - 4) * .008));
  const collection=memories.slice(-4);
  const elements=collection.map((m,i)=>{
    const {x,y,tilt}=seeds[i];
    const button=document.createElement('button');
    button.className='satellite';button.dataset.id=m.id;button.style.setProperty('--x',x+'%');button.style.setProperty('--y',y+'%');button.style.setProperty('--tilt',tilt+'deg');button.setAttribute('aria-label','Explore '+m.title);
    const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
    img.src=m.thumb;img.alt='';caption.textContent=m.title;figure.append(img,caption);button.append(figure);
    button.onclick=()=>enter(m.id);
    return button;
  });
  $('satellites').replaceChildren(...elements);
}
function toast(message){
  $('toast').textContent=message;$('toast').hidden=document.body.dataset.screen!=='home';
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4200);
}
function jobs(){
  const box=$('jobs'); box.replaceChildren();
  if(progress){const p=document.createElement('p');p.textContent=progress;box.append(p);}
  for(const m of memories.filter(m=>!m.image&&!active.has(m.id)&&m.state!=='ready')){
    const row=document.createElement('div'),button=document.createElement('button');button.className='retry';
    button.textContent=(m.state==='photo'?'Build in 3D':'Retry 3D')+' · '+m.title;
    button.onclick=()=>enqueue(m.id);
    if(m.error){const error=document.createElement('p');error.textContent=m.error;row.append(error);}
    row.append(button);box.append(row);
  }
}
function select(list){
  files=Array.from(list);$('selection').textContent=files.length?(files.length===1?files[0].name:files.length+' photos selected'):'';
  $('save').disabled=!files.length||saving;
}
$('files').onchange=e=>select(e.target.files);
$('picker').ondragover=e=>e.preventDefault();
$('picker').ondrop=e=>{e.preventDefault();select(e.dataTransfer.files);};
$('add').onclick=()=>{jobs();dialog.showModal();};
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
async function matchFaces(ids){
  const {descriptors}=await import('./faces.js');
  for(const m of memories.filter(m=>(m.image||ids.includes(m.id))&&!m.faces)){
    const faces=await descriptors(m.thumb);
    await change(m.id,old=>({...old,faces}));
  }
  await refresh();
}
$('save').onclick=async()=>{
  if(saving||!files.length)return;
  saving=true;$('save').disabled=true;
  const batch=files.slice(),newIds=[],faceIds=[],failed=[];
  const people=tags($('people').value),build=$('build3d').checked,faces=$('link-faces').checked;
  let saved=0;
  for(const [i,file] of batch.entries()){
    $('selection').textContent='Saving photo '+(i+1)+' of '+batch.length+'…';
    try{
      const photo=await prepare(file),seed=seedHashes[photo.id],id=seed||photo.id;
      const record=await change(id,old=>{
        const base=seed?seeds.find(m=>m.id===id):{title:file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,90)||'Untitled memory',thumb:photo.thumb,created:Date.now(),state:'photo',copies:0};
        return {...base,...old,id,copies:(old.copies??base.copies)+1,people:[...new Set([...(old.people||[]),...people])]};
      },seed?{}:{photos:file});
      if(build&&!seed&&record.state!=='ready')newIds.push(id);
      if(faces)faceIds.push(id);
      saved++;
    }catch{failed.push(file.name);}
  }
  saving=false;select([]);$('files').value='';$('people').value='';
  try{await refresh();}catch{failed.push('Browser storage is unavailable');}
  if(failed.length){$('selection').textContent='Could not save '+failed.join(', ')+'. Check the file format and available browser storage.';}
  else dialog.close();
  if(saved)toast(saved===1?'Memory saved to your world.':saved+' photos saved to your world.');
  if(faceIds.length){
    try{await matchFaces(faceIds);}catch{toast('Photos saved. Face matching is unavailable on this device.');}
  }
  for(const id of newIds)enqueue(id);
};
function enqueue(id){
  if(active.has(id))return;
  active.add(id);modelQueue.push(id);jobs();
  if(!working)void processQueue();
}
async function processQueue(){
  working=true;
  let model;
  try{
    while(modelQueue.length){
      const id=modelQueue.shift(),m=memories.find(m=>m.id===id);
      const report=s=>{progress=m.title+' · '+s;jobs();};
      try{
        report('Preparing 3D…');
        await change(id,old=>({...old,state:'pending',error:''}));
        model=await import('./model.js');
        const file=await read('photos',id);
        const {blob,camera}=await model.reconstruct(file,report);
        await change(id,old=>({...old,camera,state:'ready',error:''}),{scenes:blob});
        toast(m.title+' is ready in 3D.');
      }catch(e){
        const error=e.message?.includes('WebGPU browser')?e.message:'3D reconstruction could not finish. Check the connection and device memory, then retry.';
        await change(id,old=>({...old,state:'failed',error})).catch(()=>{});
        toast(error);
      }finally{active.delete(id);progress='';await refresh().catch(()=>jobs());}
    }
  }finally{model?.unload();working=false;}
}
function hideViewer(){
  viewer?.abort();viewer=null;
  $('splat').replaceChildren();$('splat').classList.remove('ready');$('original').removeAttribute('src');
}
function setScreen(screen){
  document.body.dataset.screen=screen;
  $('home').hidden=screen!=='home'&&screen!=='entering';
  $('world').hidden=screen!=='world';$('memory').hidden=screen!=='memory';
  $('toast').hidden=true;$('music-panel').hidden=true;
}
function clean(){
  nav++;world?.stop();world=null;hideViewer();$('flare').hidden=true;
}
function home(){
  clean();view=undefined;setScreen('home');$('enter').focus({preventScroll:true});
}
function showWorld(){
  clean();setScreen('world');
  world=startWorld($('world'),memories,m=>openMemory(m.id),view);
  view=world.view;$('world').focus({preventScroll:true});
}
function enter(memoryId){
  if(document.body.dataset.screen!=='home')return;
  onEntry();history.pushState({screen:'world'},'','#world');setScreen('entering');$('flare').hidden=false;
  const token=++nav;
  setTimeout(()=>{
    if(nav!==token)return;
    showWorld();if(memoryId)openMemory(memoryId);
  },matchMedia('(prefers-reduced-motion:reduce)').matches?30:1000);
}
async function openMemory(id,push=true){
  const m=memories.find(m=>m.id===id);
  if(!m){showWorld();return;}
  const origin=$('world').querySelector('[data-id="'+CSS.escape(id)+'"]')?.getBoundingClientRect();
  if(push)history.pushState({screen:'memory',id},'','#memory/'+encodeURIComponent(id));
  clean();setScreen('memory');const ctrl=viewer=new AbortController(),signal=ctrl.signal;
  $('memory').focus({preventScroll:true});$('original').alt=m.title;
  if(origin?.width&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const x=origin.x+origin.width/2-innerWidth/2,y=origin.y+origin.height/2-innerHeight/2;
    const reveal=$('memory').animate([
      {transform:'translate('+x+'px,'+y+'px) scale(.035)',borderRadius:'50%',opacity:.35},
      {transform:'none',borderRadius:'0',opacity:1},
    ],{duration:700,easing:'cubic-bezier(.2,.78,.22,1)'});
    signal.addEventListener('abort',()=>reveal.cancel(),{once:true});
  }
  if(push){m.visits=(m.visits||0)+1;change(id,old=>({...old,visits:(old.visits||0)+1})).catch(()=>{});}
  let status=$('viewer-status');status.textContent='Opening memory…';
  try{
    if(m.image)$('original').src=m.image;
    else{
      $('original').src=m.thumb;
      const file=await read('photos',id);if(signal.aborted)return;
      if(file){const url=URL.createObjectURL(file);signal.addEventListener('abort',()=>URL.revokeObjectURL(url),{once:true});$('original').src=url;}
    }
    if(m.state!=='ready'){
      status.textContent=active.has(id)?'Photo · Building in 3D':'Photo · Build in 3D from Add memories';
      return;
    }
    status.textContent='Opening 3D memory…';
    const [{mountSplat},data,blob]=await Promise.all([
      import('./viewer.js'),
      m.camera||((cameraPromise??=fetch('/memories/cameras.json').then(r=>{if(!r.ok)throw Error();return r.json();}).catch(e=>{cameraPromise=null;throw e;})).then(table=>table[id])),
      m.splat?null:read('scenes',id),
    ]);
    const bytes=blob?await blob.arrayBuffer():null;
    if(signal.aborted)return;
    await mountSplat($('memory'),{...m,bytes},data,signal);
  }catch{
    if(!signal.aborted)status.textContent='Showing the original photo. The 3D view could not load.';
  }
}
for(let i=0;i<54;i++){
  const spark=document.createElement('i');spark.style.setProperty('--dx',Math.cos(i*2.4)*(80+(i%11)*36)+'px');spark.style.setProperty('--dy',Math.sin(i*2.4)*(90+(i%9)*38)+'px');$('flare').append(spark);
}
$('avatar').onclick=$('enter').onclick=()=>enter();
window.addEventListener('popstate',({state})=>{if(state?.screen==='memory')openMemory(state.id,false);else if(state?.screen==='world')showWorld();else home();});
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||dialog.open||e.repeat)return;
  if(document.body.dataset.screen!=='home'){e.preventDefault();history.back();}
  else $('music-panel').hidden=true;
});
history.replaceState({screen:'home'},'',location.pathname+location.search);
decorate($('orrery'));homePhotos();refresh().catch(()=>toast('Browser storage is unavailable. You can still explore the four memories.'));
