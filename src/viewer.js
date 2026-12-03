import * as THREE from 'three';
import {SparkRenderer,SplatMesh} from '@sparkjsdev/spark';
import {clamp} from './world.js';

export async function mountSplat(el,memory,cameraData,signal) {
  const host=el.querySelector('#splat');
  const canvas=document.createElement('canvas');
  const gl=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xffffff);
  const context=gl.getContext();
  const info=context.getExtension('WEBGL_debug_renderer_info');
  const driver=info?context.getParameter(info.UNMASKED_RENDERER_WEBGL):'';
  const software=/swiftshader|llvmpipe|software rasterizer|software renderer/i.test(driver);
  gl.setPixelRatio(software?Math.min(1,640/innerWidth):Math.min(devicePixelRatio,2));
  let dirty=true;
  const spark=new SparkRenderer({
    renderer:gl,enableLod:software,lodSplatCount:software?32_000:undefined,
    onDirty:()=>{dirty=true;},
  });
  scene.add(spark);
  const data=cameraData;
  const aspect=data.width/data.height;
  const camera=new THREE.PerspectiveCamera(data.fovY,aspect,.005,Math.max(2000,(data.farDepth||1)*5));
  const source=memory.splat?{url:memory.splat}:{fileBytes:memory.bytes,fileName:'memory.ply'};
  const mesh=new SplatMesh({...source,extSplats:!software,lod:software});
  if(!memory.splat)mesh.rotation.x=Math.PI;
  const dispose=()=>{
    gl.setAnimationLoop(null);resizeObserver.disconnect();canvas.remove();host.classList.remove('ready');
    scene.remove(mesh,spark);spark.dispose();gl.dispose();gl.forceContextLoss();
  };
  function resize(){
    const w=Math.min(innerWidth,innerHeight*aspect),h=w/aspect;
    gl.setSize(Math.ceil(w),Math.ceil(h));
    dirty=true;
  }
  const resizeObserver=new ResizeObserver(resize);
  const opts={signal};
  signal.addEventListener('abort',dispose,{once:true});
  let initialized=false;
  try {
    await mesh.initialized;
    initialized=true;
    if(signal.aborted)return;
    scene.add(mesh);host.replaceChildren(canvas);resize();resizeObserver.observe(el);
    let x=0,y=0,z=0,dx=0,dy=0,dz=0,drag,lastPinch=0,shown=false;
    const pointers=new Map();
    const limit=Math.max(.015,data.nearDepth*.11),focus=Math.max(data.nearDepth,data.medianDepth);
    el.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);el.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,dx,dy];},opts);
    el.addEventListener('pointermove',e=>{
      if(pointers.has(e.pointerId))pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if(pointers.size===2){
        const [a,b]=pointers.values(),dist=Math.hypot(a[0]-b[0],a[1]-b[1]);
        if(lastPinch)dz=clamp(dz-(dist-lastPinch)*.012,-1.5,.55);
        lastPinch=dist;
      } else if(drag){
        dx=clamp(drag[2]-(e.clientX-drag[0])/innerWidth*5,-1,1);
        dy=clamp(drag[3]+(e.clientY-drag[1])/innerHeight*5,-1,1);
      }
    },opts);
    const end=e=>{pointers.delete(e.pointerId);drag=null;lastPinch=0;};
    el.addEventListener('pointerup',end,opts);el.addEventListener('pointercancel',end,opts);
    el.addEventListener('wheel',e=>{e.preventDefault();dz=clamp(dz+e.deltaY*.003,-1.5,.55);},{...opts,passive:false});
    window.addEventListener('keydown',e=>{
      const k=e.key.toLowerCase();
      if(['a','arrowleft'].includes(k))dx=clamp(dx-.18,-1,1);
      if(['d','arrowright'].includes(k))dx=clamp(dx+.18,-1,1);
      if(['w','arrowup'].includes(k))dz=clamp(dz-.15,-1.5,.55);
      if(['s','arrowdown'].includes(k))dz=clamp(dz+.15,-1.5,.55);
    },opts);
    gl.setAnimationLoop(()=>{
      const moving=Math.max(Math.abs(dx-x),Math.abs(dy-y),Math.abs(dz-z))>.0005;
      if(shown&&!dirty&&!moving)return;
      dirty=false;
      const ease=software?1:.2;
      x+=(dx-x)*ease;y+=(dy-y)*ease;z+=(dz-z)*ease;
      camera.position.set(x*limit,y*limit,z*limit);
      camera.lookAt(0,0,-focus);
      gl.render(scene,camera);
      if(!shown && spark.activeSplats>0){
        shown=true;
        host.classList.add('ready');
        el.querySelector('#viewer-status').textContent='';
      }
    });
  } catch(e) {
    if(!signal.aborted){signal.removeEventListener('abort',dispose);dispose();}
    throw e;
  } finally {
    if(signal.aborted)mesh.dispose();
    else if(initialized)signal.addEventListener('abort',()=>mesh.dispose(),{once:true});
  }
}
