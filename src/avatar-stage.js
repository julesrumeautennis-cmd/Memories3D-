import * as THREE from 'three';
import {createCharacter} from './character.js';

export function mountAvatar(host, enter) {
  const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  renderer.setClearColor(0, 0);
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  const software=info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  renderer.setPixelRatio(software ? .8 : Math.min(devicePixelRatio,1.8));
  renderer.shadowMap.enabled=!software;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, .05, 40);
  const character = createCharacter();
  const turntable = new THREE.Group();
  turntable.add(character.object);
  scene.add(turntable, new THREE.HemisphereLight(0xfffaf1, 0xb0a5bb, 1.42));
  const key = new THREE.DirectionalLight(0xffead4, 2.15);
  key.position.set(-3, 5, 4);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-2,right:2,top:3.3,bottom:-2,near:.1,far:13});
  key.shadow.normalBias=.012;key.shadow.bias=-.0002;
  const rim = new THREE.DirectionalLight(0xe5e7ff, 1.2);
  rim.position.set(3, 3, -3);
  scene.add(key, rim);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.17, .095, 80), new THREE.MeshStandardMaterial({color:0xded6d0,roughness:.76}));
  plinth.position.y = -.06;plinth.receiveShadow=true;
  scene.add(plinth);
  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=128;
  const ctx=shadowCanvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(77,57,67,.34)'); gradient.addColorStop(.44,'rgba(77,57,67,.19)');gradient.addColorStop(1,'rgba(77,57,67,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false});
  function contact(w,h,y){
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),shadowMat);
    plane.rotation.x=-Math.PI/2;plane.position.y=y;scene.add(plane);return plane;
  }
  contact(2.7,2.2,-.116);
  const feetShadow=contact(1.44,.97,-.008);
  let yaw = -.28, targetYaw = yaw, tilt=.05, targetTilt=.05, velocity=0;
  let pointer=null, movement=0, lookX=0,lookY=0,brainHover=0,waveTime=-5,jumpTime=-5,elapsed=0;
  let visible=true, frame=0,last=0;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const caster=new THREE.Raycaster(),mouse=new THREE.Vector2();
  const walking=new Set(),walkTarget=new THREE.Vector2();
  let walkPower=0,frameTime=-1;
  function step(dx,dz){
    walkTarget.x+=dx;walkTarget.y+=dz;
    walkTarget.clampLength(0,.76);
  }
  function hitCharacter(event) {
    const rect=canvas.getBoundingClientRect();
    mouse.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    caster.setFromCamera(mouse,camera);
    return caster.intersectObject(character.object,true)[0];
  }
  function hitBrain(event) {
    const hit=hitCharacter(event);
    for(let obj=hit?.object;obj;obj=obj.parent) if(obj===character.brain)return true;
    return false;
  }
  host.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now()};
    pointer.walk=e.shiftKey||(hitCharacter(e)?.point.y??2)<.44;
    host.focus({preventScroll:true});
    movement=0;velocity=0;host.setPointerCapture(e.pointerId);host.classList.add('held');
  });
  host.addEventListener('pointermove',e=>{
    const rect=host.getBoundingClientRect();
    lookX=THREE.MathUtils.clamp((e.clientX-rect.left)/rect.width*2-1,-1,1);
    lookY=THREE.MathUtils.clamp(1-(e.clientY-rect.top)/rect.height*2,-1,1);
    if(pointer?.id===e.pointerId) {
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      movement+=Math.hypot(dx,dy);const angle=dx*.021;
      if(pointer.walk)step(dx/rect.width*3.0,dy/rect.height*3.4);
      else{
        targetYaw+=angle;
        targetTilt=THREE.MathUtils.clamp(targetTilt+dy*.006,-.14,.60);
        velocity=THREE.MathUtils.clamp(angle*1000/Math.max(12,performance.now()-pointer.time),-5,5);
      }
      Object.assign(pointer,{x:e.clientX,y:e.clientY,time:performance.now()});
    }else{
      brainHover=Number(hitBrain(e));host.classList.toggle('over-brain',!!brainHover);
    }
  });
  host.addEventListener('pointerup',e=>{
    if(pointer?.id!==e.pointerId)return;
    if(movement<6){
      velocity=0;
      if(hitBrain(e))enter();else {waveTime=elapsed;jumpTime=elapsed;}
    }else if(performance.now()-pointer.time>100)velocity=0;
    pointer=null;host.classList.remove('held');
  });
  host.addEventListener('pointercancel',()=>{pointer=null;velocity=0;host.classList.remove('held');});
  host.addEventListener('pointerleave',()=>{brainHover=lookX=lookY=0;host.classList.remove('over-brain');});
  host.addEventListener('keydown',e=>{
    const key=e.key.toLowerCase();
    if(['w','a','s','d'].includes(key)){e.preventDefault();walking.add(key);}
    if(e.key==='Enter'){e.preventDefault();enter();}
    if(e.code==='Space'){e.preventDefault();jumpTime=waveTime=elapsed;}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();targetYaw+=e.key==='ArrowLeft'?-.45:.45;}
  });
  host.addEventListener('keyup',e=>walking.delete(e.key.toLowerCase()));
  host.addEventListener('blur',()=>walking.clear());
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
  }
  const observer=new ResizeObserver(resize);observer.observe(host);
  function draw(now){
    if(!visible)return;
    if(software&&now-frameTime<40){frame=requestAnimationFrame(draw);return;}
    frameTime=now;
    const dt=Math.min(.065,(now-last)/1000||0);last=now;elapsed+=dt;
    step((Number(walking.has('d'))-Number(walking.has('a')))*dt*1.2,
      (Number(walking.has('s'))-Number(walking.has('w')))*dt*1.2);
    const pos=turntable.position;
    const distance=Math.hypot(pos.x-walkTarget.x,pos.z-walkTarget.y);
    walkPower=THREE.MathUtils.damp(walkPower,Math.min(1,12*distance),10,dt);
    pos.x=THREE.MathUtils.damp(pos.x,walkTarget.x,12,dt);pos.z=THREE.MathUtils.damp(pos.z,walkTarget.y,12,dt);
    feetShadow.position.x=pos.x;feetShadow.position.z=pos.z;
    if(!pointer){targetYaw+=velocity*dt;velocity*=Math.exp(-4.8*dt);}
    yaw=THREE.MathUtils.damp(yaw,targetYaw,16,dt);tilt=THREE.MathUtils.damp(tilt,targetTilt,14,dt);
    turntable.rotation.y=yaw;
    camera.position.set(0,2.51+tilt*3,6.55);camera.lookAt(0,1.4,0);
    const t=Math.max(0,elapsed-jumpTime);
    const jump=t<.60?Math.sin(Math.PI*t/.60):0;
    const wt=elapsed-waveTime, wave=wt<1.55?Math.min(1,wt/.14,(1.55-wt)/.3):0;
    character.animate(elapsed,{reduced,walk:walkPower,lookX,lookY,energy:Math.min(1,Math.abs(velocity)*.18),jump,wave,brainHover});
    feetShadow.scale.setScalar(1-.15*jump);
    renderer.render(scene,camera);
    frame=requestAnimationFrame(draw);
  }
  resize();frame=requestAnimationFrame(draw);
  return {setVisible(value){if(value===visible)return;visible=value;
    if(!visible)cancelAnimationFrame(frame);else{last=performance.now();resize();frame=requestAnimationFrame(draw);}
  }};
}
