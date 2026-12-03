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
// Both the real Gaussians and the temporary source-photo particles follow the
// same frayed silhouette. Coordinates are measured in the original image.
const cloudShape = `
  vec3 memoryHash(vec3 p) {
    p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }
  float memoryEdge(vec2 uv) {
    vec2 sq=uv*uv;
    float rim=sqrt(sqrt(dot(sq,sq)));
    return rim+.024*sin(13.*uv.x+4.*uv.y)*sin(15.*uv.y-3.*uv.x)
              +.013*sin(37.*uv.x-21.*uv.y);
  }
  vec3 memoryCloud(vec3 surface,vec2 uv,vec3 seed,float edge) {
    float fringe=smoothstep(.18,1.02,edge);
    vec3 wisp=vec3(sin(5.*uv.y+3.*uv.x),cos(4.*uv.x-2.*uv.y),sin(4.*uv.y-5.*uv.x));
    float drift=.027+.11*fringe+.09*seed.z*seed.z;
    return surface+drift*(seed*2.-1.)+fringe*.065*wisp;
  }`;

function photoProjection(camera,opencv,opening,keepFraction){
  const gate=cameraGate(camera),depth=Math.max(.001,camera.medianDepth);
  const longest=Math.max(camera.width,camera.height);
  const sign=opencv?1:-1;
  return dyno.dynoBlock({gsplat:dyno.Gsplat},{gsplat:dyno.Gsplat},({gsplat})=>{
    const modifier=new dyno.Dyno({
      inTypes:{gsplat:dyno.Gsplat,opening:'float',keepFraction:'float'},outTypes:{gsplat:dyno.Gsplat},
      globals:()=>[cloudShape],
      statements:({inputs,outputs})=>dyno.unindentLines(`
        ${outputs.gsplat} = ${inputs.gsplat};
        {
          vec3 p = ${inputs.gsplat}.center;
          float z = p.z * ${sign.toFixed(1)};
          float gate = ${gate.toFixed(7)};
          float factor = 2.0 * gate / (max(z,.001)+${depth.toFixed(7)});
          vec3 relief = p * factor - vec3(0.,0.,gate * ${sign.toFixed(1)});
          vec2 face = p.xy*gate/max(z,.001);
          vec2 uv = face*vec2(${(2*longest/camera.width).toFixed(6)},${(2*longest/camera.height).toFixed(6)});
          float opened=${inputs.opening};
          float edge=memoryEdge(uv);
          vec3 seed=memoryHash(vec3(uv*441.,z/${depth.toFixed(7)}*395.));
          vec3 resting=memoryCloud(vec3(face*.85+relief.xy*.16,relief.z*.39),uv,seed,edge);
          float fraction=${inputs.keepFraction};
          float keep=pow(fraction,1.-smoothstep(.06,.97,opened));
          float selected=1.-smoothstep(keep,keep*1.06,seed.y);
          // Away from the picture only a loose sample of grains is visible.
          // The nearest view restores each Gaussian's native axes and opacity.
          float opacity=${inputs.gsplat}.rgba.a;
          float rim=1.-smoothstep(mix(.49,.90,opened),mix(1.10,1.02,opened),edge+.055*(seed.x-.5));
          ${outputs.gsplat}.center=mix(resting,relief,opened);
          float streak=.5+.5*sin(4.*uv.x+3.*uv.y+8.*relief.z)*cos(3.*uv.x-5.*uv.y);
          vec3 grain=vec3((.006+.009*seed.x)*sqrt(fraction/keep));
          ${outputs.gsplat}.scales=mix(grain,${inputs.gsplat}.scales*factor,opened);
          float foreground=1.-smoothstep(.75,1.8,z/${depth.toFixed(7)});
          ${outputs.gsplat}.rgba.a=selected*rim*mix((.23+.68*streak)*(.42+.79*foreground)*sqrt(opacity),opacity,opened);
          if(z<=0.) ${outputs.gsplat}.rgba.a=0.;
        }
      `),
    });
    return {gsplat:modifier.apply({gsplat,opening,keepFraction}).gsplat};
  });
}

// A photo can already be explored while SHARP is downloading. Sample its
// colours directly in the vertex shader so the original stays off the CPU.
function photoPreview(){
  const object=new THREE.Group();
  const uniforms={photo:{value:null},opened:{value:0},visibility:{value:1},size:{value:new THREE.Vector2(1,1)},height:{value:1}};
  const count=1800,positions=new Float32Array(count*3);
  let random=29;
  for(let i=0;i<positions.length;i++){
    random=(Math.imul(1664525,random)+1013904223)>>>0;
    positions[i]=random/4294967296;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const dustMaterial=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:cloudShape+`
      uniform float opened,height; uniform sampler2D photo; uniform vec2 size;
      varying vec3 color; varying float opacity;
      void main(){
        vec2 uv=position.xy*2.-1.;
        vec3 seed=memoryHash(position*163.7);float edge=memoryEdge(uv);
        vec3 surface=vec3(uv*size*.5,0.);
        vec3 mist=memoryCloud(surface,uv,seed,edge);
        vec4 eye=modelViewMatrix*vec4(mix(mist,surface,opened),1.);
        gl_Position=projectionMatrix*eye;
        float px=.5*height*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(.01,-eye.z);
        gl_PointSize=clamp(px*(.021+.026*seed.x),1.,64.);
        color=texture2D(photo,position.xy).rgb;
        opacity=.57*(1.-smoothstep(.50,1.08,edge+.05*seed.z))*(1.-smoothstep(.5,.96,opened));
      }`,
    fragmentShader:`varying vec3 color; varying float opacity;uniform float visibility;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;gl_FragColor=vec4(color,visibility*opacity*exp(-3.5*dot(p,p)));
        #include <colorspace_fragment>
      }`,
  });
  const dust=new THREE.Points(geometry,dustMaterial);dust.frustumCulled=false;
  dust.onBeforeRender=renderer=>{uniforms.height.value=renderer.domElement.height;};
  const paperMaterial=new THREE.ShaderMaterial({
    uniforms,side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`uniform vec2 size; varying vec2 imageUV;void main(){
      imageUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy*size,0.,1.);
    }`,
    fragmentShader:cloudShape+`uniform sampler2D photo;uniform float opened,visibility;varying vec2 imageUV;
      void main(){
        float edge=memoryEdge(imageUV*2.-1.);
        float rim=1.-smoothstep(.86,1.02,edge+.04*(memoryHash(vec3(floor(imageUV*480.),1.)).x-.5));
        gl_FragColor=vec4(texture2D(photo,imageUV).rgb,visibility*rim*smoothstep(.28,.94,opened));
        #include <colorspace_fragment>
      }`,
  });
  const paper=new THREE.Mesh(new THREE.PlaneGeometry(1,1),paperMaterial);
  paper.renderOrder=1;object.add(dust,paper);object.visible=false;
  function show(amount,visible){
    uniforms.opened.value=amount;object.visible=visible&&!!uniforms.photo.value;
    dust.visible=amount<.96;paper.visible=amount>.28;
  }
  return {object,show,visibility:uniforms.visibility,set(texture,camera){
    uniforms.photo.value=texture;
    const longest=Math.max(camera.width,camera.height);
    uniforms.size.value.set(camera.width/longest,camera.height/longest);
  },dispose(){geometry.dispose();dustMaterial.dispose();paper.geometry.dispose();paperMaterial.dispose();}};
}

export function spatialPhoto(memory, calibration, shadow, scene, options) {
  const anchor=new THREE.Group(),volume=new THREE.Group();
  anchor.add(volume);scene.add(anchor);
  let camera=calibration||memory.camera;
  const opening=dyno.dynoFloat(0);
  let mini,full,dead=false,loadingFull=false,fullAbort,highRetry=0;
  const controller=new AbortController(),states={mini:'idle',full:'idle'};
  const preview=photoPreview();
  function veil(value){
    if(Math.abs(preview.visibility.value-value)<.008&&value!==0&&value!==1)return;
    if(preview.visibility.value===value)return;
    preview.visibility.value=value;anchor.visible=value>0;
    if(mini)mini.opacity=value;if(full)full.opacity=value;
  }
  volume.add(preview.object);
  const loader=new THREE.TextureLoader();
  let thumb,original,originalLoading=false;
  function installTexture(tex,high){
    if(dead){tex.dispose();return;}
    tex.colorSpace=THREE.SRGBColorSpace;
    if(high)original=tex;else thumb=tex;
    if(!camera){
      const {width,height}=tex.image;
      camera={width,height,focalPx:Math.max(width,height)*.85,medianDepth:1};
    }
    preview.set(original||thumb,camera);preview.show(opening.value,!mini&&!full);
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
    const keepFraction=dyno.dynoFloat(1);
    const mesh=new SplatMesh({fileBytes:bytes,fileName:url?'memory.spz':'memory.ply',raycastable:false,
      extSplats:isFull&&!useLod,lod:useLod,objectModifier:photoProjection(camera,!url,opening,keepFraction)});
    try {
      await mesh.initialized;
      signal.throwIfAborted();
      keepFraction.value=Math.min(1,1400/Math.max(1,mesh.splats.getNumSplats()));
      if(!url)mesh.rotation.x=Math.PI;
      mesh.opacity=preview.visibility.value;volume.add(mesh);return mesh;
    }catch(e){mesh.dispose();throw e;}
  }
  async function warm(){
    if(memory.state!=='ready'||!camera||states.mini!=='idle'||dead)return;
    states.mini='loading';
    try {mini=await loadMesh(false,controller.signal);states.mini='ready';mini.visible=!full;preview.object.visible=false;}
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
      states.full='ready';preview.object.visible=false;if(mini)mini.visible=false;
    }catch{
      if(!request.signal.aborted){highRetry=performance.now()+20_000;states.full='unavailable';if(!mini)void highPhoto();}
    }finally{if(fullAbort===request)loadingFull=false;options.redraw();}
  }
  function releaseFull(){
    fullAbort?.abort();fullAbort=null;loadingFull=false;
    discard(full);full=null;states.full='idle';if(mini)mini.visible=true;preview.show(opening.value,!mini);
    if(original){original.dispose();original=null;preview.set(thumb,camera);}
  }
  function display(scale,unfold){
    volume.scale.set(scale,scale,scale);
    if(Math.abs(opening.value-unfold)>.012 || (unfold>.998&&opening.value<1)){
      opening.value=unfold>.998?1:unfold;
      mini?.updateVersion();full?.updateVersion();
    }
    preview.show(opening.value,!mini&&!full);
    shadow.scale.set(1.25+scale*1.28, .82+scale*.5,1);
  }
  function dispose(){
    dead=true;controller.abort();releaseFull();discard(mini);thumb?.dispose();preview.dispose();
    scene.remove(anchor,shadow);
  }
  return {memory,anchor,shadow,states,warm,detail,releaseFull,display,veil,dispose,
    get camera(){return camera;},update(record){Object.assign(memory,record);camera=record.camera||camera;}};
}
