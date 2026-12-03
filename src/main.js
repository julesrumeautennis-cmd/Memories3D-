import './style.css';
import {seeds,tags} from './memories.js';
import seedHashes from './seed-hashes.json';
import {read,change,prepare} from './store.js';
import {decorate} from './orbits.js';
import {onEntry,enterFogAudio,leaveFogAudio} from './music.js';

const $=id=>document.getElementById(id);
const dialog=$('upload');
let memories=[...seeds],world,avatar,nav=0,toastTimer,progress='';
let files=[],saving=false,modelQueue=[],working=false;
let cameraPromise;
const active=new Set();
async function refresh() {
  const rows=await read('meta');
  const byId=new Map(rows.map(m=>[m.id,m]));
  memories=[...seeds.map(s=>({...s,...byId.get(s.id)})),...rows.filter(m=>!seeds.some(s=>s.id===m.id)).sort((a,b)=>a.created-b.created)];
  homePhotos();jobs();world?.update(memories);
}
function homePhotos(){
  const personal=memories.filter(m=>!m.guest);
  $('memory-count').textContent=personal.length+' memories';
  $('show-credits').textContent=(memories.length-personal.length)+' guest photographs';
  const collection=personal.slice(-4);
  const slots=[[20,27,-8],[80,23,9],[18,69,-10],[82,70,8]];
  const elements=collection.map((m,i)=>{
    const [x,y,tilt]=slots[i];
    const button=document.createElement('button');
    button.className='satellite';button.dataset.id=m.id;button.style.setProperty('--x',x+'%');button.style.setProperty('--y',y+'%');button.style.setProperty('--tilt',tilt+'deg');button.setAttribute('aria-label','Explore '+m.title);
    const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
    img.src=m.thumb;img.alt='';caption.textContent=m.title;figure.append(img,caption);button.append(figure);
    button.onclick=()=>enter(m.id);
    return button;
  });
  $('satellites').replaceChildren(...elements);
}
$('show-credits').onclick=async()=>{
  const credits=$('credits');credits.showModal();
  if($('credit-list').children.length)return;
  try {
    const response=await fetch('/memories/guest-credits.json');
    if(!response.ok)throw new Error();
    const sources=await response.json();
    for(const [id,source] of Object.entries(sources)){
      const row=document.createElement('li'),title=document.createElement('a'),license=document.createElement('a');
      title.href=source.url;title.textContent=seeds.find(m=>m.id===id)?.title||source.title;
      license.href=source.licenseUrl;license.textContent=source.license;
      for(const link of [title,license]){link.target='_blank';link.rel='noopener';}
      const name=document.createElement('span');name.textContent=source.author+' · ';name.append(license);
      row.append(title,name);$('credit-list').append(row);
    }
  }catch{$('credit-list').textContent='Photo credits could not load. Please reopen to retry.';}
};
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
function setScreen(screen){
  document.body.dataset.screen=screen;
  $('home').hidden=screen==='world';$('world').hidden=screen!=='world';
  avatar?.setVisible(screen!=='world');
  $('toast').hidden=true;$('music-panel').hidden=true;
}
function home(){
  leaveFogAudio();nav++;world?.stop();world=null;$('flare').hidden=true;setScreen('home');$('enter').focus({preventScroll:true});
}
function recordVisit(id){
  const memory=memories.find(m=>m.id===id);
  if(memory)memory.visits=(memory.visits||0)+1;
  change(id,old=>({...old,visits:(old.visits||0)+1})).catch(()=>{});
}
function getCameras(){
  return cameraPromise??=fetch('/memories/cameras.json').then(r=>{
    if(!r.ok)throw new Error('Camera data unavailable');
    return r.json();
  }).catch(e=>{cameraPromise=null;throw e;});
}
async function enter(memoryId,push=true){
  if(document.body.dataset.screen!=='home')return;
  onEntry();enterFogAudio();if(push)history.pushState({screen:'world'},'','#world');
  setScreen('entering');$('flare').hidden=false;
  const token=++nav;
  try{
    const [{startWorld},cameras]=await Promise.all([
      import('./world.js'),getCameras(),
      new Promise(ok=>setTimeout(ok,matchMedia('(prefers-reduced-motion: reduce)').matches?0:850))
    ]);
    if(token!==nav)return;
    setScreen('world');$('flare').hidden=true;
    world=startWorld($('world'),memories,cameras,recordVisit);
    $('world').focus({preventScroll:true});
    if(memoryId)world.focus(memoryId);
  }catch(e){
    if(token!==nav)return;
    console.error('Memory room could not start',e);
    home();history.replaceState({screen:'home'},'',location.pathname+location.search);
    toast('The 3D room could not start. Check WebGL and your connection, then try again.');
  }
}
for(let i=0;i<54;i++){
  const spark=document.createElement('i');spark.style.setProperty('--dx',Math.cos(i*2.4)*(80+(i%11)*36)+'px');spark.style.setProperty('--dy',Math.sin(i*2.4)*(90+(i%9)*38)+'px');$('flare').append(spark);
}
$('enter').onclick=()=>enter();
window.addEventListener('popstate',({state})=>{if(state?.screen==='world'){if(!world)enter(null,false);}else home();});
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||dialog.open||$('credits').open||e.repeat)return;
  if(document.body.dataset.screen!=='home'){
    e.preventDefault();if(!world?.retreat())history.back();
  }else $('music-panel').hidden=true;
});
const openInFog=location.hash==='#world';
const restoringFog=openInFog&&history.state?.screen==='world';
if(!restoringFog)history.replaceState({screen:'home'},'',location.pathname+location.search);
decorate($('orrery'));homePhotos();
refresh().catch(()=>toast('Browser storage is unavailable. You can still explore the starter photographs.'))
  .then(()=>{if(openInFog)void enter(null,!restoringFog);});
import('./avatar-stage.js').then(({mountAvatar})=>{
  avatar=mountAvatar($('avatar'),()=>enter());avatar.setVisible(document.body.dataset.screen!=='world');
}).catch(()=>{$('avatar').textContent='3D avatar needs WebGL.';});
