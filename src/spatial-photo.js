import * as THREE from 'three';
import {dyno,SplatMesh} from '@sparkjsdev/spark';
import {read,saveOverview} from './store.js';
import OverviewWorker from './overview-worker.js?worker';

async function getOverview(id,camera,signal,compact){
  const key=(compact?'pearl:':'preview:')+id;
  const cached=await read('scenes',key);
  if(cached)return cached;
  const blob=await read('scenes',id);
  signal.throwIfAborted();
  if(!blob)throw new Error('Missing reconstruction');
  const worker=new OverviewWorker();
  const preview=await new Promise((resolve,reject)=>{
    const stop=()=>{worker.terminate();reject(signal.reason);};
    signal.addEventListener('abort',stop,{once:true});
    const finish=()=>{signal.removeEventListener('abort',stop);worker.terminate();};
    worker.onerror=e=>{finish();reject(new Error(e.message));};
    worker.onmessage=({data})=>{finish();data.error?reject(new Error(data.error)):resolve(data.blob);};
    worker.postMessage({blob,camera,resolution:compact?54:160});
  });
  await saveOverview(key,preview).catch(()=>{});
  return preview;
}

// Bound each reconstruction to its own diorama, keeping the ray from the
// source camera to every Gaussian intact. This also bounds distant sky splats.
export function cameraGate(camera){
  if(!camera)return .85;
  const focal=camera.focalPx || camera.height / (2*Math.tan(camera.fovY*Math.PI/360));
  return focal/Math.max(camera.width,camera.height);
}
function photoProjection(camera,opencv,opening){
  const gate=cameraGate(camera);
  const depth=camera.medianDepth;
  const sign=opencv?1:-1;
  return dyno.dynoBlock({gsplat:dyno.Gsplat},{gsplat:dyno.Gsplat},({gsplat})=>{
    const modifier=new dyno.Dyno({
      inTypes:{gsplat:dyno.Gsplat,opening:'float'},outTypes:{gsplat:dyno.Gsplat},
      statements:({inputs,outputs})=>dyno.unindentLines(`
        ${outputs.gsplat} = ${inputs.gsplat};
        {
          vec3 p = ${inputs.gsplat}.center;
          float z = p.z * ${sign.toFixed(1)};
          float gate = ${gate.toFixed(7)};
          float factor = 2.0 * gate / (max(z, 0.001) + ${Math.max(.001,depth).toFixed(7)});
          vec3 relief = p * factor - vec3(0.,0.,gate * ${sign.toFixed(1)});
          vec2 uv = p.xy * gate / max(z, .001);
          vec2 angle=clamp(uv*vec2(${(3.06*Math.max(camera.width,camera.height)/camera.width).toFixed(6)},
            ${(2.91*Math.max(camera.width,camera.height)/camera.height).toFixed(6)}),vec2(-1.57),vec2(1.57));
          float radius=.375+.028*(z-${depth.toFixed(6)})/(z+${depth.toFixed(6)});
          vec3 curled=radius*vec3(sin(angle.x)*cos(angle.y),sin(angle.y),
            ${(-sign).toFixed(1)}*cos(angle.x)*cos(angle.y));
          ${outputs.gsplat}.center = mix(curled, relief, ${inputs.opening});
          ${outputs.gsplat}.scales *= mix(gate/max(z,.001)*.85, factor, ${inputs.opening});
          if(z<=0.) ${outputs.gsplat}.rgba.a = 0.;
        }
      `),
    });
    return {gsplat:modifier.apply({gsplat,opening}).gsplat};
  });
}

export function spatialPhoto(memory, calibration, shadow, scene, options) {
  const anchor=new THREE.Group(),volume=new THREE.Group();
  anchor.add(volume);scene.add(anchor);
  let camera=calibration||memory.camera;
  const opening=dyno.dynoFloat(0);
  let mini,full,dead=false,loadingFull=false,fullAbort,highRetry=0;
  const controller=new AbortController(),states={mini:'idle',full:'idle'};
  const previewMat=new THREE.MeshBasicMaterial({transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false});
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(1,1,32,24),previewMat);
  volume.add(plane);
  const loader=new THREE.TextureLoader();
  let thumb,original,originalLoading=false;
  // While inference or streaming is pending, fold the source texture around
  // the same silhouette as the Gaussian overview.
  function foldTexture(amount){
    if(!camera)return;
    const longest=Math.max(camera.width,camera.height);
    const {position,uv}=plane.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const x=uv.getX(i)-.5,y=uv.getY(i)-.5,lat=y*2.91,lon=x*3.06;
      position.setXYZ(i,
        THREE.MathUtils.lerp(.375*Math.sin(lon)*Math.cos(lat),x*camera.width/longest,amount),
        THREE.MathUtils.lerp(.375*Math.sin(lat),y*camera.height/longest,amount),
        .375*Math.cos(lon)*Math.cos(lat)*(1-amount));
    }
    position.needsUpdate=true;
  }
  function installTexture(tex,high){
    if(dead){tex.dispose();return;}
    tex.colorSpace=THREE.SRGBColorSpace;
    if(high)original=tex;else thumb=tex;
    previewMat.map=original||thumb;previewMat.needsUpdate=true;
    if(!camera){
      const {width,height}=tex.image;
      camera={width,height,focalPx:Math.max(width,height)*.85,medianDepth:1};
    }
    foldTexture(opening.value);
    options.redraw();
  }
  loader.load(memory.thumb,tex=>installTexture(tex,false));
  function discard(mesh){if(mesh){volume.remove(mesh);mesh.dispose();}}
  async function loadMesh(isFull,signal){
    const url=isFull?memory.splat:(options.software?memory.pearl:memory.mini);
    let bytes;
    if(url){
      const response=await fetch(url,{signal});if(!response.ok)throw new Error('Scene download failed');
      bytes=new Uint8Array(await response.arrayBuffer());
    }else{
      const blob=isFull?await read('scenes',memory.id):await getOverview(memory.id,camera,signal,options.software);if(!blob)throw new Error('Missing saved reconstruction');
      bytes=new Uint8Array(await blob.arrayBuffer());
    }
    signal.throwIfAborted();
    const useLod=options.software&&isFull;
    const mesh=new SplatMesh({fileBytes:bytes,fileName:url?'memory.spz':'memory.ply',raycastable:false,
      extSplats:isFull&&!useLod,lod:useLod,objectModifier:photoProjection(camera,!url,opening)});
    try {
      await mesh.initialized;
      signal.throwIfAborted();
      if(!url)mesh.rotation.x=Math.PI;
      volume.add(mesh);return mesh;
    }catch(e){mesh.dispose();throw e;}
  }
  async function warm(){
    if(memory.state!=='ready'||!camera||states.mini!=='idle'||dead)return;
    states.mini='loading';
    try {mini=await loadMesh(false,controller.signal);states.mini='ready';mini.visible=!full;plane.visible=false;}
    catch{states.mini='unavailable';}
    options.redraw();
  }
  async function highPhoto(){
    if(original||originalLoading||dead)return;originalLoading=true;
    let url;
    try{
      url=memory.image||URL.createObjectURL(await read('photos',memory.id));
      installTexture(await loader.loadAsync(url),true);
    }catch{ /* The thumbnail remains usable if storage was cleared. */ }
    finally{if(url?.startsWith('blob:'))URL.revokeObjectURL(url);originalLoading=false;}
  }
  async function detail(){
    if(dead)return;
    if(memory.state!=='ready'||!camera){void highPhoto();return;}
    if(full||loadingFull||performance.now()<highRetry)return;
    const request=fullAbort=new AbortController();loadingFull=true;states.full='loading';
    try{
      full=await loadMesh(true,request.signal);
      states.full='ready';plane.visible=false;if(mini)mini.visible=false;
    }catch{
      if(!request.signal.aborted){highRetry=performance.now()+20_000;states.full='unavailable';if(!mini)void highPhoto();}
    }finally{if(fullAbort===request)loadingFull=false;options.redraw();}
  }
  function releaseFull(){
    fullAbort?.abort();fullAbort=null;loadingFull=false;
    discard(full);full=null;states.full='idle';if(mini)mini.visible=true;plane.visible=!mini;
    if(original){original.dispose();original=null;previewMat.map=thumb;previewMat.needsUpdate=true;}
  }
  function display(scale,unfold){
    volume.scale.set(scale,scale,scale);
    if(Math.abs(opening.value-unfold)>.012 || (unfold>.998&&opening.value<1)){
      opening.value=unfold>.998?1:unfold;
      if(!mini&&!full)foldTexture(opening.value);
      mini?.updateVersion();full?.updateVersion();
    }
    plane.visible=!mini&&!full;
    shadow.scale.set(1.25+scale*1.28, .82+scale*.5,1);
  }
  function dispose(){
    dead=true;controller.abort();releaseFull();discard(mini);thumb?.dispose();plane.geometry.dispose();previewMat.dispose();
    scene.remove(anchor,shadow);
  }
  return {memory,anchor,shadow,states,warm,detail,releaseFull,display,dispose,
    get camera(){return camera;},update(record){Object.assign(memory,record);camera=record.camera||camera;}};
}
