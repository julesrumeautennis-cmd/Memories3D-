import * as THREE from 'three';

// The background is painted from the viewing ray. Clouds, shafts of light and
// the floor share a palette so walking never reveals the edge of a backdrop.
export function makeRoom(scene,reduced){
  const sky=new THREE.Mesh(new THREE.SphereGeometry(100,32,18),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,depthTest:false,
    uniforms:{time:{value:0}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray; uniform float time;
      float hash(vec3 p){return fract(sin(dot(p,vec3(91.7,27.1,133.7)))*43758.5);}
      float noise(vec3 p){
        vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),
          mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),u.x),u.y),u.z);
      }
      void main(){
        vec3 d=normalize(ray);float drift=time*.009;
        float mist=.70*noise(d*4.2+vec3(drift,1.,3.))+.30*noise(d*10.5+vec3(1.,drift,5.));
        float band=exp(-pow((d.y+.012+(mist-.5)*.12)*10.,2.));
        float top=smoothstep(-.20,.51,d.y);
        vec3 color=mix(vec3(.705,.731,.750),vec3(.903,.905,.886),top);
        float veil=exp(-pow((d.y+.065+.064*noise(d*5.+drift))*25.,2.));
        color+=vec3(.040,.037,.042)*band+(mist-.5)*.083+veil*.022;
        float lamp=exp(-8.*(1.-dot(d,normalize(vec3(-.4,.6,-1.)))));
        color+=vec3(.073,.060,.037)*lamp;
        float shafts=pow(noise(vec3(d.x*14., d.y*1.65+drift, d.z*14.)),4.);
        color+=vec3(.12)*shafts*smoothstep(-.17,.23,d.y);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  sky.renderOrder=-3;scene.add(sky);

  const spots=[],labels=[],floorVisibility={value:1};
  const geometry=new THREE.PlaneGeometry(2.55,5.8);
  const loader=new THREE.TextureLoader();
  function castShadow(pos,memory){
    const colorMap=loader.load(memory.thumb);
    colorMap.generateMipmaps=true;colorMap.minFilter=THREE.LinearMipmapLinearFilter;
    const material=new THREE.ShaderMaterial({
      uniforms:{photo:{value:colorMap},visibility:floorVisibility},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 vUv;uniform sampler2D photo;uniform float visibility;
        void main(){vec2 d=(vUv-.5)*2.;float fade=exp(-dot(d,d)*3.9)*(1.-smoothstep(.65,1.,length(d)));
          vec3 tint=textureLod(photo,vec2(vUv.x,1.-vUv.y),5.).rgb;
          gl_FragColor=vec4(mix(vec3(.42,.44,.46),tint,.72),visibility*fade*.18);}`
    });
    const shadow=new THREE.Mesh(geometry,material);
    shadow.position.set(pos.x,.012,pos.z+.32);
    shadow.rotation.x=-Math.PI/2;shadow.renderOrder=-2;
    spots.push(shadow);scene.add(shadow);return shadow;
  }

  function label(album,center,count){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=208;
    const c=canvas.getContext('2d');c.fillStyle='#55575c';c.textAlign='center';
    c.font='56px Georgia, serif';c.fillText([...album.toUpperCase()].join(' '),512,85,990);
    c.font='21px Georgia, serif';c.fillText(count+' '+(count===1?'memory':'memories'),512,136);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
    const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.42,depthWrite:false,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8,1.65),mat);
    mesh.position.set(center.x,.022,center.z+3.1);mesh.rotation.x=-Math.PI/2;mesh.renderOrder=-1;
    labels.push(mesh);scene.add(mesh);
  }

  const positions=[],sizes=[],shades=[];
  let seed=8491;
  const random=()=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296;};
  for(let i=0;i<820;i++){
    positions.push((random()-.5)*53,-1+random()*12,-34+random()*56);
    sizes.push(.021+random()**3*.084);shades.push(random());
  }
  const dustGeom=new THREE.BufferGeometry();
  dustGeom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  dustGeom.setAttribute('diameter',new THREE.Float32BufferAttribute(sizes,1));
  dustGeom.setAttribute('shade',new THREE.Float32BufferAttribute(shades,1));
  const dustMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{time:{value:0},height:{value:680}},
    vertexShader:`attribute float diameter;attribute float shade;uniform float time,height;varying float tone;varying float opacity;
      void main(){vec3 p=position;p.x+=.12*sin(time*.16+p.z);p.y+=.13*sin(time*.20+p.x);
        vec4 view=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*view;tone=shade;
        gl_PointSize=clamp(diameter*height/max(1.,-view.z),1.,8.);
        opacity=smoothstep(.3,2.,-view.z)*(1.-smoothstep(12.,40.,-view.z));}`,
    fragmentShader:`varying float tone;varying float opacity;void main(){float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(vec3(tone>.23?1.:.49),(1.-smoothstep(.06,1.,r))*opacity*(tone>.23?.70:.20));}`
  });
  const dust=new THREE.Points(dustGeom,dustMat);scene.add(dust);
  function tick(camera,seconds,pixelHeight,visibility){
    sky.position.copy(camera.position);
    sky.material.uniforms.time.value=dustMat.uniforms.time.value=reduced?0:seconds;
    dustMat.uniforms.height.value=pixelHeight;
    floorVisibility.value=visibility;
    for(const l of labels)l.material.opacity=.42*visibility;
  }
  function dispose(){
    scene.remove(sky,dust,...spots,...labels);
    for(const s of spots){s.material.uniforms.photo.value.dispose();s.material.dispose();}
    for(const l of labels){l.material.map.dispose();l.material.dispose();l.geometry.dispose();}
    sky.geometry.dispose();sky.material.dispose();geometry.dispose();dustGeom.dispose();dustMat.dispose();
  }
  return {castShadow,label,tick,dispose};
}
