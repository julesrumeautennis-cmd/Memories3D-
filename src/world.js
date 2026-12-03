import * as THREE from 'three';
import {SparkRenderer} from '@sparkjsdev/spark';
import {constellation} from './memories.js';
import {makeRoom} from './gallery-room.js';
import {cameraGate,spatialPhoto} from './spatial-photo.js';

const {clamp,damp,lerp,smoothstep}=THREE.MathUtils;
const temp=new THREE.Vector3(),local=new THREE.Vector3(),direction=new THREE.Vector3();
const gaze=new THREE.Quaternion(),aimMatrix=new THREE.Matrix4(),up=new THREE.Vector3(0,1,0);
const OPEN_SIZE=3.7;

export function startWorld(el,memories,cameras,onVisit) {
  const canvas=el.querySelector('canvas'),index=el.querySelector('.memory-index'),caption=el.querySelector('#world-caption');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  const ctx=renderer.getContext(),ext=ctx.getExtension('WEBGL_debug_renderer_info');
  const software=ext&&/swiftshader|llvmpipe|software/i.test(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,1,.025,220);
  const room=makeRoom(scene);
  let dirty=true;
  const spark=new SparkRenderer({renderer,enableLod:!!software,lodSplatCount:software?32_000:undefined,onDirty:redraw});
  scene.add(spark);
  const {nodes,edges}=constellation(memories);
  const eye=new THREE.Vector3(0,4.66,12.15+Math.max(0,1-innerWidth/innerHeight)*3);
  camera.position.copy(eye);camera.lookAt(0,2.0,-1.5);
  const targetEuler=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');
  let alive=true,raf=0,last=0,guide=null,high=null,hover=null,readout='';
  let moved=0,lastPoint=null,pinch=0,allowClick=false,visiting=null;
  const pointer=new THREE.Vector2(),caster=new THREE.Raycaster(),pointers=new Map(),keys=new Set();
  const controller=new AbortController(),opts={signal:controller.signal};

  function redraw(){dirty=true;}
  function speak(text){
    if(text===readout)return;readout=text;caption.textContent=text;
  }
  function resize(){
    const w=el.clientWidth,h=el.clientHeight;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setPixelRatio(software?Math.min(1,700/w):Math.min(devicePixelRatio,1.65));
    renderer.setSize(w,h,false);dirty=true;
  }
  const observer=new ResizeObserver(resize);observer.observe(el);resize();
  const photos=nodes.map(({m,pos,weight},i)=>{
    const point=new THREE.Vector3(pos[0]*1.12, Math.max(.88,2.34+1.58*pos[1]),pos[2]),shadow=room.castShadow(point);
    const photo=spatialPhoto(m,cameras[m.id],shadow,scene,{software,redraw});
    photo.anchor.position.copy(point);
    photo.anchor.rotation.y=Math.atan2(eye.x-point.x,eye.z-point.z)+Math.sin(i*1.31)*.13;
    photo.base=.87+weight*.18;
    photo.unfold=0;photo.size=photo.base;
    photo.display(photo.base,0);
    const button=document.createElement('button');button.textContent='Approach '+m.title;
    button.addEventListener('click',()=>{focus(m.id);el.focus({preventScroll:true});},opts);
    index.append(button);
    return photo;
  });
  const linePoints=[];
  for(const [a,b] of edges)linePoints.push(photos[a].anchor.position,photos[b].anchor.position);
  const filaments=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePoints),new THREE.LineBasicMaterial({color:0x8b8198,transparent:true,opacity:.29}));
  if(edges.length)scene.add(filaments);
  // Decode at most two overview files simultaneously. The photographic stand-ins
  // occupy their final world positions while the Gaussian data streams in.
  let nextMini=0;
  async function warm(){
    while(alive&&nextMini<photos.length)await photos[nextMini++].warm();
  }
  void warm();void warm();
  function pick(x,y){
    let nearest=null,score=Infinity;
    for(const p of photos){
      local.copy(p.anchor.position).project(camera);
      if(local.z>1||local.z<0)continue;
      const dx=(local.x+1)*el.clientWidth*.5-x,dy=(1-local.y)*el.clientHeight*.5-y;
      const distance=camera.position.distanceTo(p.anchor.position);
      const radius=clamp(el.clientHeight*p.size/(distance*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5)))*.29,36,145);
      const s=Math.hypot(dx,dy)/radius;
      if(s<1.15&&s<score){score=s;nearest=p;}
    }
    return nearest;
  }
  function record(photo){
    if(visiting===photo)return;
    visiting=photo;onVisit(photo.memory.id);
  }
  function select(photo){
    if(guide?.photo===photo)return guide;
    guide={photo,t:0,want:0,start:camera.position.clone(),rotation:camera.quaternion.clone(),fov:camera.fov,side:0,lift:0,slide:0,rise:0};
    hover=null;return guide;
  }
  function focus(id){
    const p=photos.find(p=>p.memory.id===id);
    if(p){select(p).want=1;dirty=true;}
  }
  function leaveGuide(){
    guide=null;visiting=null;hover=null;
    eye.copy(camera.position);targetEuler.setFromQuaternion(camera.quaternion,'YXZ');speak('');dirty=true;
  }
  function retreat(){
    if(!guide)return false;
    if(reduced||software){
      camera.position.copy(guide.start);camera.quaternion.copy(guide.rotation);
      camera.fov=guide.fov;camera.updateProjectionMatrix();
      high?.releaseFull();high=null;
      leaveGuide();el.dataset.approach='';return true;
    }
    if(guide.want===0){leaveGuide();return false;}
    guide.want=0;dirty=true;return true;
  }
  function advance(amount,x,y){
    let p=guide?.photo;
    if(!p&&amount>0)p=pick(x,y);
    if(p){
      const g=select(p);g.want=clamp(g.want+amount*.00145,0,1.12);
    }else{
      pointer.set(x/el.clientWidth*2-1,1-y/el.clientHeight*2);
      caster.setFromCamera(pointer,camera);
      eye.addScaledVector(caster.ray.direction,amount*.012);
    }
    dirty=true;
  }
  el.addEventListener('wheel',e=>{
    e.preventDefault();advance(-clamp(e.deltaY*(e.deltaMode===1?16:1),-240,240),e.clientX,e.clientY);
  },{...opts,passive:false});
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.button!==2)return;
    el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);lastPoint=[e.clientX,e.clientY];
    moved=0;allowClick=pointers.size===1;
    if(pointers.size===2){
      const [a,b]=pointers.values();pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);
    }
  },opts);
  el.addEventListener('contextmenu',e=>e.preventDefault(),opts);
  el.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)){hover=pick(e.clientX,e.clientY);return;}
    const dx=e.clientX-lastPoint[0],dy=e.clientY-lastPoint[1];lastPoint=[e.clientX,e.clientY];
    moved+=Math.hypot(dx,dy);pointers.set(e.pointerId,lastPoint);
    if(pointers.size===2){
      allowClick=false;
      const [a,b]=pointers.values(),length=Math.hypot(a[0]-b[0],a[1]-b[1]);
      if(pinch)advance((length-pinch)*3.4,(a[0]+b[0])/2,(a[1]+b[1])/2);
      pinch=length;
    }else if(guide&&guide.want>.08){
      guide.side=clamp(guide.side-dx/el.clientWidth*1.4,-1,1);
      guide.lift=clamp(guide.lift+dy/el.clientHeight*1.4,-1,1);
    }else if(e.shiftKey||(e.buttons&2)){
      eye.addScaledVector(local.set(1,0,0).applyQuaternion(camera.quaternion),-dx*.014);
      eye.y+=dy*.009;
    }else{
      targetEuler.y-=dx*.0038;targetEuler.x=clamp(targetEuler.x-dy*.0034,-1.05,.92);
    }
    dirty=true;
  },opts);
  function release(e){
    if(allowClick&&moved<5&&e.type==='pointerup'&&!guide){
      const p=pick(e.clientX,e.clientY);if(p)focus(p.memory.id);
    }
    pointers.delete(e.pointerId);pinch=0;lastPoint=pointers.size?[...pointers.values()][0]:null;
  }
  el.addEventListener('pointerup',release,opts);el.addEventListener('pointercancel',release,opts);
  const movementKeys=['w','s','a','d','q','e','arrowup','arrowdown','arrowleft','arrowright'];
  window.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(movementKeys.includes(key)){e.preventDefault();keys.add(key);}},opts);
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()),opts);window.addEventListener('blur',()=>keys.clear(),opts);

  function fly(dt){
    const forward=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));
    const right=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
    const rise=Number(keys.has('e'))-Number(keys.has('q'));
    if(guide){
      guide.want=clamp(guide.want+forward*dt*.42,0,1.12);
      guide.side=clamp(guide.side+right*dt,-1,1);guide.lift=clamp(guide.lift+rise*dt,-1,1);
      return;
    }
    if(forward){
      const p=pick(el.clientWidth/2,el.clientHeight/2);
      if(forward>0&&p&&camera.position.distanceTo(p.anchor.position)<5){select(p).want=.2;return;}
      camera.getWorldDirection(direction);eye.addScaledVector(direction,forward*dt*4.4);
    }
    if(right)eye.addScaledVector(local.set(1,0,0).applyQuaternion(camera.quaternion),right*dt*4.4);
    eye.y+=rise*dt*3;
  }
  function navigate(dt){
    fly(Math.min(.085,dt));
    if(!guide){
      eye.clamp(local.set(-25,.36,-31),temp.set(25,14,30));
      const before=camera.position.distanceToSquared(eye);
      camera.position.lerp(eye,1-Math.exp(-12*dt));
      gaze.setFromEuler(targetEuler);
      const turn=camera.quaternion.angleTo(gaze);
      camera.quaternion.slerp(gaze,1-Math.exp(-15*dt));
      return before>.0000002||turn>.0001;
    }
    const g=guide,p=g.photo,old=g.t;
    g.t=reduced?g.want:damp(g.t,g.want,7,dt);
    if(g.want===0&&g.t<.002){
      camera.position.copy(g.start);camera.quaternion.copy(g.rotation);camera.fov=g.fov;camera.updateProjectionMatrix();leaveGuide();return true;
    }
    const slide=damp(g.slide,g.side,10,dt),rise=damp(g.rise,g.lift,10,dt);
    const changed=Math.abs(slide-g.slide)+Math.abs(rise-g.rise)+Math.abs(g.t-old)>.00002;
    g.slide=slide;g.rise=rise;
    const t=smoothstep(g.t,0,1),c=p.camera,gate=cameraGate(c);
    const nudge=OPEN_SIZE*.095,depth=OPEN_SIZE*(gate-.24*Math.max(0,g.t-1));
    local.set(g.slide*nudge,g.rise*nudge,depth).applyQuaternion(p.anchor.quaternion).add(p.anchor.position);
    camera.position.lerpVectors(g.start,local,t);
    aimMatrix.lookAt(local,p.anchor.position,up);gaze.setFromRotationMatrix(aimMatrix);
    camera.quaternion.slerpQuaternions(g.rotation,gaze,t);
    const aspect=c?c.width/c.height:1;
    const fit=Math.max(Math.min(1,1/aspect),Math.min(1,aspect)/camera.aspect);
    const fov=THREE.MathUtils.radToDeg(2*Math.atan(fit*1.035/(2*gate)));
    camera.fov=lerp(g.fov,fov,t);camera.updateProjectionMatrix();
    if(g.t>.82)record(p);
    return changed;
  }
  function render(now){
    if(!alive)return;
    raf=requestAnimationFrame(render);
    const dt=Math.min(.5,(now-last)/1000||0);last=now;
    const moving=navigate(dt);
    let nearest=null,nearDistance=Infinity,shapeChanged=false;
    for(const p of photos){
      const dist=camera.position.distanceTo(p.anchor.position);
      const guided=guide?.photo===p;
      const near=guide&&!guided?0:1-smoothstep(dist,3.3,7.4);
      const amount=Math.max(near,guided?smoothstep(guide.t,.04,.82):0);
      const unfold=reduced?amount:damp(p.unfold,amount,10,dt);
      if(Math.abs(unfold-p.unfold)>.00015||Math.abs(p.unfold-amount)>.003){
        p.unfold=unfold;p.size=lerp(p.base,OPEN_SIZE,unfold);p.display(p.size,unfold);shapeChanged=true;
      }
      if(dist<nearDistance&&dist<6.8){nearest=p;nearDistance=dist;}
    }
    if(!guide){
      if(nearest&&nearDistance<2.8)record(nearest);
      else if(nearDistance>4)visiting=null;
    }
    // On software graphics, unfold the small model first. Load full detail once
    // the camera settles so tessellation never competes with the hand gesture.
    const detail=software&&guide
      ? (guide.t>=.98&&guide.want>=.98?guide.photo:null)
      : (guide&&guide.t>.19?guide.photo:nearest);
    if(detail!==high){high?.releaseFull();high=detail;}
    if(high)void high.detail();
    const name=guide?.photo.memory.id||'';
    el.dataset.approach=name;
    el.dataset.detail=high?.states.full==='ready'?high.memory.id:'';
    el.dataset.overviews=String(photos.filter(p=>p.states.mini==='ready').length);
    if(guide&&guide.t>.1&&guide.t<.8)speak(guide.photo.memory.title);
    else if(!guide&&hover)speak(hover.memory.title);else speak('');
    if(dirty||moving||shapeChanged){
      dirty=false;renderer.render(scene,camera);
    }
  }
  renderer.render(scene,camera);raf=requestAnimationFrame(render);
  return {focus,retreat,update(records){
    const byId=new Map(records.map(m=>[m.id,m]));
    for(const p of photos){const record=byId.get(p.memory.id);if(record){p.update(record);void p.warm();}}
    dirty=true;
  },stop(){
    alive=false;cancelAnimationFrame(raf);controller.abort();observer.disconnect();
    scene.remove(spark);spark.dispose();
    for(const p of photos)p.dispose();
    filaments.geometry.dispose();filaments.material.dispose();room.dispose();
    renderer.dispose();renderer.forceContextLoss();
    // A lost WebGL context cannot be reused for the next visit.
    canvas.replaceWith(canvas.cloneNode(false));
    index.replaceChildren();speak('');delete el.dataset.detail;delete el.dataset.approach;
  }};
}
