import * as THREE from 'three';

export function makeRoom(scene) {
  const sky=new THREE.Mesh(new THREE.SphereGeometry(185,36,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 direction;
      void main(){vec3 d=normalize(direction);float t=smoothstep(-.1,.63,d.y);
        vec3 color=mix(vec3(.83,.83,.85),vec3(.59,.65,.76),t);
        color+=vec3(.15,.115,.075)*pow(max(0.,dot(d,normalize(vec3(-.48,.14,-1.)))),5.);
        gl_FragColor=vec4(color,1.);}`,
  }));
  // The floor is a depth cue. Its plane may intersect a low-floating photo as
  // it opens, so it must leave the depth buffer available for that volume.
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(280,280),new THREE.ShaderMaterial({
    depthWrite:false,
    vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;
      void main(){
        vec2 p=wp.xz;
        float distanceToEye=length(wp-cameraPosition);
        float haze=1.-exp(-distanceToEye*.032);
        vec2 line=abs(fract(p/3.2+.5)-.5)/max(fwidth(p/3.2),.00001);
        float grid=1.-smoothstep(.0,1.1,min(line.x,line.y));
        vec2 d=fract(p/.48+.5)-.5;
        float dotInk=1.-smoothstep(.026,.026+min(.25,fwidth(p.x/.48)+fwidth(p.y/.48)),length(d));
        float light=exp(-dot(p-vec2(-6.,-9.),p-vec2(-6.,-9.))*.0033);
        vec3 color=mix(vec3(.74,.75,.79),vec3(.91,.88,.83),light);
        color-=vec3(.12,.125,.14)*(grid*.49+dotInk*.34)*(1.-smoothstep(12.,38.,distanceToEye));
        vec3 ray=normalize(wp-cameraPosition);
        vec3 horizon=vec3(.83,.83,.85)+vec3(.15,.115,.075)*pow(max(0.,dot(ray,normalize(vec3(-.48,.14,-1.)))),5.);
        gl_FragColor=vec4(mix(color,horizon,haze),1.);
      }`,
  }));
  sky.renderOrder=-2;floor.renderOrder=-1;
  floor.rotation.x=-Math.PI/2;
  scene.add(sky,floor);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,1,64,64,64);
  gradient.addColorStop(0,'rgba(59,51,65,.58)');gradient.addColorStop(.32,'rgba(65,56,70,.34)');gradient.addColorStop(.7,'rgba(74,65,80,.09)');gradient.addColorStop(1,'rgba(74,65,80,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadowMap=new THREE.CanvasTexture(canvas);
  const shadowGeom=new THREE.PlaneGeometry(1,1);
  const shadowMaterial=new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  function castShadow(position){
    const shadow=new THREE.Mesh(shadowGeom,shadowMaterial);
    shadow.position.set(position.x+.26*position.y,.015,position.z-.16*position.y);
    shadow.rotation.x=-Math.PI/2;shadow.rotation.z=-.25;scene.add(shadow);
    return shadow;
  }
  const points=[];
  for(let i=0;i<145;i++){
    const noise=n=>{const a=Math.sin(n*47.29+9.2)*34571.1;return a-Math.floor(a);};
    points.push((noise(i+4)-.5)*44,.22+noise(i+300)*7,-24+noise(i+700)*33);
  }
  const motesGeometry=new THREE.BufferGeometry();
  motesGeometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const motesMaterial=new THREE.PointsMaterial({color:0xa69dab,size:.021,map:shadowMap,transparent:true,opacity:.43,depthWrite:false});
  scene.add(new THREE.Points(motesGeometry,motesMaterial));
  function dispose(){motesGeometry.dispose();motesMaterial.dispose();sky.geometry.dispose();sky.material.dispose();floor.geometry.dispose();floor.material.dispose();shadowMap.dispose();shadowGeom.dispose();shadowMaterial.dispose();}
  return {castShadow,dispose};
}
