import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;

function group(parent, x = 0, y = 0, z = 0) {
  const part = new THREE.Group();
  part.position.set(x, y, z);
  parent?.add(part);
  return part;
}

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function oval(parent, material, x, y, z, width, height, depth) {
  const mesh = add(parent, new THREE.SphereGeometry(1, 24, 16), material, x, y, z);
  mesh.scale.set(width, height, depth);
  return mesh;
}

// A sewn or sculpted form with smooth, independently sized elliptical cross-sections.
function profile(parent, material, rows, segments = 52) {
  const sections = new THREE.CatmullRomCurve3(rows.map(([y, w, d]) => v(w, y, d)));
  const centers = new THREE.CatmullRomCurve3(rows.map(([y, w, d, z = 0, x = 0]) => v(x, y, z)));
  const rings = (rows.length - 1) * 4;
  const positions = [], indices = [];
  for (let j = 0; j <= rings; j++) {
    const r = sections.getPoint(j / rings);
    const center = centers.getPoint(j / rings);
    for (let i = 0; i < segments; i++) {
      const a = i * TAU / segments;
      positions.push(center.x + Math.sin(a) * Math.max(0.0004,r.x), r.y, center.z + Math.cos(a) * Math.max(0.0004,r.z));
      if (j === rings) continue;
      const p = j * segments + i, n = j * segments + (i + 1) % segments;
      indices.push(p, n, p + segments, n, n + segments, p + segments);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return add(parent, geometry, material);
}

// A tapered ribbon with rounded section. A radial reference keeps each sculpted lock
// flush against the scalp; clothing details and facial features use a fixed reference.
function sweep(parent, material, points, width, depth = width, options = {}) {
  const path = new THREE.CatmullRomCurve3(points.map(p => v(...p)));
  const steps = options.steps ?? Math.max(12, (points.length - 1) * 4);
  const sides = options.sides ?? 10;
  const positions = [], indices = [];
  const reference = options.reference ?? v(0, 0, 1);
  const fixedRadius = options.uniform === true;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const p = path.getPoint(t), tangent = path.getTangent(t);
    const localReference = options.radial ? v(p.x, (p.y - .75) * .55, p.z) : reference;
    const normal = localReference.clone().addScaledVector(tangent, -localReference.dot(tangent));
    if (normal.lengthSq() < .0001) normal.copy(v(0,1,0)).addScaledVector(tangent,-tangent.y);
    normal.normalize();
    const across = normal.clone().cross(tangent).normalize();
    const fade = fixedRadius ? 1 : Math.max(.015, Math.pow(Math.sin(Math.PI * t), options.taper ?? .57));
    for (let i = 0; i < sides; i++) {
      const a = i / sides * TAU;
      const q = p.clone().addScaledVector(across, width * Math.cos(a) * fade).addScaledVector(normal, depth * Math.sin(a) * fade);
      positions.push(q.x,q.y,q.z);
      if (j === steps) continue;
      const m = j * sides + i, n = j * sides + (i+1) % sides;
      indices.push(m,n,m+sides,n,n+sides,m+sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return add(parent,g,material);
}

function material(color, roughness = .73, metalness = 0) {
  return new THREE.MeshStandardMaterial({color,roughness,metalness});
}

function iris(parent, m, sign) {
  const eye = group(parent,sign*.199,.627,.345);
  eye.rotation.y = sign*.36;
  eye.rotation.z = sign*.026;
  oval(eye,m.white,0,0,0,.119,.086,.063);
  const pupil = group(eye,0,.003,.057);
  oval(pupil,m.irisEdge,0,0,-.001,.058,.061,.012);
  oval(pupil,m.iris,0,.001,.005,.048,.052,.009);
  oval(pupil,m.pupil,0,0,.013,.029,.034,.009);
  oval(pupil,m.glint,-.014,.022,.022,.013,.013,.005);
  oval(pupil,m.glint,.015,-.013,.023,.005,.005,.002);

  // The upper and lower lids meet at the corners of an almond-shaped eye.
  const upper = [[-.12,-.004,.006],[-.084,.051,.035],[-.014,.076,.045],[.061,.065,.042],[.121,.005,.004]];
  const lower = [[-.12,-.004,.005],[-.076,-.047,.034],[0,-.068,.04],[.066,-.051,.037],[.121,.005,.005]];
  sweep(eye,m.skin,upper,.022,.015);
  sweep(eye,m.skin,lower,.011,.009);
  sweep(eye,m.lash,upper.map(([x,y,z]) => [x,y-.006,z+.004]),.007,.007);

  const brow = group(parent,sign*.205,.751,.348);
  brow.rotation.y = sign*.4;
  sweep(brow,m.brow,[[-sign*.118,-.005,0],[-sign*.052,.021,.021],[sign*.039,.022,.022],[sign*.121,-.012,.003]],.025,.016);
  return {eye,pupil};
}

function face(head,m) {
  profile(head,m.skin,[
    [.085,.006,.01,.042],[.11,.118,.14,.051],[.164,.216,.23,.053],
    [.269,.312,.303,.047],[.405,.392,.338,.032],[.535,.447,.37,.024],
    [.68,.457,.392,.008],[.857,.448,.390,-.005],[.972,.397,.355,-.022],
    [1.022,.29,.285,-.008],[1.03,.02,.022,0]
  ]);
  for (const s of [-1,1]) {
    const ear=group(head,s*.436,.487,-.002);
    ear.rotation.z=-s*.18;
    oval(ear,m.skin,s*.015,0,0,.091,.147,.082);
    oval(ear,m.ear,s*.046,.005,.062,.044,.09,.02);
    sweep(ear,m.skin,[[s*.031,.07,.071],[s*.059,.05,.079],[s*.059,.013,.08],[s*.03,-.002,.083],[s*.04,-.032,.082]],.013,.012);
    const hoop = add(ear,new THREE.TorusGeometry(.052,.009,10,36),m.silver,s*.041,-.127,.05);
    hoop.rotation.y=s*.34;
  }
  const eyes=[iris(head,m,-1),iris(head,m,1)];
  profile(head,m.skin,[
    [.423,.014,.022,.394],[.44,.068,.052,.414],[.462,.083,.064,.417],
    [.486,.075,.061,.413],[.514,.052,.048,.401],[.568,.045,.04,.391],
    [.62,.052,.033,.377],[.659,.059,.028,.350],[.68,.03,.011,.351]
  ]);
  for (const s of [-1,1]) {
    oval(head,m.skin,s*.059,.453,.402,.037,.023,.042);
    oval(head,m.ear,s*.052,.441,.446,.018,.008,.009);
    for (let i=0;i<6;i++) {
      const x=[.246,.267,.3,.328,.28,.32][i]*s;
      const y=[.491,.50,.482,.501,.456,.462][i];
      const z=.024+.355*Math.sqrt(1-(x/.431)**2);
      oval(head,m.freckle,x,y,z+.004,.005,.0034,.0035);
    }
  }
  const mouth = group(head,0,.296,.351);
  sweep(mouth,m.lips,[[-.132,.012,-.020],[-.066,.007,.003],[-.025,.015,.009],[0,.012,.011],[.031,.015,.009],[.083,.009,.001],[.138,.019,-.023]],.014,.013);
  sweep(mouth,m.lips,[[-.129,.006,-.018],[-.070,-.007,.001],[.006,-.015,.012],[.084,-.003,.003],[.138,.017,-.023]],.017,.014);
  sweep(mouth,m.mouth,[[-.134,.012,-.015],[-.065,.002,.012],[0,.001,.021],[.077,.005,.014],[.138,.020,-.018]],.006,.006);
  return eyes;
}

function hair(head,m) {
  // Hair shell follows the cutout around the crown and slopes down to the nape.
  const n=72, rows=24, positions=[],indices=[];
  for(let j=0;j<=rows;j++) {
    const t=j/rows;
    for(let i=0;i<n;i++) {
      const a=i*TAU/n, front=(1+Math.cos(a))/2;
      const bottom=.24+.62*front**2+.013*Math.cos(7*a);
      const y=bottom+(1.006-bottom)*t;
      const belly=Math.sin(Math.PI*t);
      const rx=.45-.087*t+.041*belly;
      const rz=.399-.073*t+.035*belly;
      positions.push(Math.sin(a)*rx,y,Math.cos(a)*rz-.018);
      if(j===rows)continue;
      const k=j*n+i, l=j*n+(i+1)%n;
      indices.push(k,l,k+n,l,l+n,k+n);
    }
  }
  const shell=new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  shell.setIndex(indices);shell.computeVertexNormals();add(head,shell,m.hairDark);

  // Layered longer waves on the nape and sides. Each lock is individually swept
  // rather than stamped on a texture, so the back retains a shaped silhouette.
  for(let i=0;i<30;i++) {
    const a=.69+(TAU-1.38)*i/29, s=a<Math.PI?1:-1;
    const front=(1+Math.cos(a))/2, w=Math.sin(i*12.42);
    const bottom=.22+.51*front**2+.052*w;
    const strand=[];
    for(let j=0;j<8;j++) {
      const t=j/7;
      const angle=a+s*(.23*Math.sin(t*6-.5)+.09*t+.045*w*Math.sin(t*4));
      const y=1.03+(bottom-1.03)*t;
      const bulge=Math.sin(t*Math.PI);
      const rx=.354+.118*bulge+.085*t+.038*t**5;
      const rz=.317+.121*bulge+.045*t+.043*t**5;
      strand.push([Math.sin(angle)*rx,y,Math.cos(angle)*rz-.025]);
    }
    sweep(head,m.locks[i%4],strand,.081+.008*w,.039,{radial:true,taper:.48});
    if(i%2===0) {
      const ridge=strand.map(([x,y,z])=>[x*1.072,y+.004,z*1.078]);
      sweep(head,m.hairShine,ridge,.012,.006,{radial:true});
    }
  }
  // Center-part curtains split at the hairline, roll above the temples and curl out.
  for(const s of [-1,1]) {
    for(let i=0;i<5;i++) {
      const t=i/4, skew=s===1 ? .026 : 0;
      const strand=[
        [s*(.008+.10*t),.978+.045*t,.338-.028*t],
        [s*(.085+.125*t),1.012+.033*t,.394-.019*t],
        [s*(.204+.142*t),.986+.021*t,.419-.084*t],
        [s*(.245+.132*t),.863+.057*t,.431-.101*t],
        [s*(.310+.148*t),.801+.035*t-skew,.377-.115*t],
        [s*(.388+.105*t),.767-.058*t-skew,.299-.105*t],
        [s*(.414+.107*t),.806-.097*t-skew,.241-.091*t]
      ];
      sweep(head,m.locks[(i+(s===1?1:0))%4],strand,.075,.041,{radial:true,taper:.56});
      const ridge=strand.map(([x,y,z])=>[x*1.056,y+.008,z+.029]);
      sweep(head,m.hairShine,ridge,.009,.006,{radial:true});
    }
    // Shorter locks at the open part add a loose, asymmetric forelock.
    if(s===-1) sweep(head,m.locks[1],[
      [-.052,1.010,.365],[-.02,.965,.415],[-.033,.895,.427],[-.087,.846,.407],[-.075,.818,.398]
    ],.054,.027,{radial:true});
  }
}

function sculptBrain(head,m) {
  const brain=group(head,0,.975,-.012);
  brain.name='Brain';
  for (const sign of [-1,1]) {
    const hemi=group(brain,sign*.127,0,0);
    hemi.rotation.z=sign*.08;
    oval(hemi,m.brain,0,0,0,.183,.202,.312);
    // Convex ridges writhe over each hemisphere and turn down both front and rear.
    for(let j=0;j<7;j++) {
      const longitude=-1.22+j*.405;
      const path=[];
      for(let i=0;i<=18;i++) {
        const u=i/18;
        const theta=-1.19+u*2.48;
        const bend=longitude+.079*Math.sin(8*theta+j*2)+.038*Math.sin(14*theta+j);
        const x=sign*(Math.sin(bend)*Math.cos(theta)*.171+.011);
        const y=Math.cos(bend)*Math.cos(theta)*.194;
        const z=Math.sin(theta)*.300;
        path.push([x,y,z]);
      }
      sweep(hemi,m.brainFold,path,.039,.038,{taper:.29,sides:12});
    }
  }
  return brain;
}

function clothing(body,m) {
  profile(body,m.shirt,[
    [.987,.13,.107],[1.015,.281,.187],[1.041,.296,.196],[1.078,.287,.184],
    [1.225,.293,.185],[1.397,.313,.195],[1.54,.35,.192],
    [1.613,.326,.175],[1.661,.235,.151],[1.674,.132,.113]
  ]);
  // Finely ribbed, rolled crewneck plus seam at the base of the shirt.
  profile(body,m.collar,[[1.629,.151,.129],[1.649,.16,.136],[1.683,.15,.129],[1.696,.122,.109]]);
  profile(body,m.collar,[[1.016,.281,.186],[1.025,.294,.197],[1.049,.296,.196],[1.064,.292,.191]]);
  for(const side of [-1,1]) {
    sweep(body,m.fold,[[side*.28,1.48,.091],[side*.261,1.425,.103],[side*.267,1.365,.088]],.01,.007);
    sweep(body,m.fold,[[side*.275,1.182,.077],[side*.244,1.155,.106],[side*.211,1.093,.135]],.01,.007);
  }
  // Embroidered double stripe on one sleeve is echoed by a tiny breast pocket.
  const p=group(body,-.166,1.405,.163);p.rotation.y=-.32;
  sweep(p,m.stitch,[[-.056,.042,.004],[-.052,-.027,.005],[0,-.051,.006],[.051,-.024,.005],[.056,.042,.004]],.003,.003,{uniform:true});
  sweep(p,m.collar,[[-.054,.043,0],[0,.045,.004],[.054,.044,0]],.009,.006,{uniform:true});
  profile(body,m.skin,[[1.642,.108,.103],[1.704,.113,.107],[1.822,.142,.132],[1.861,.143,.13]]);
}

function arm(body,m,side) {
  const shoulder=group(body,side*.299,1.548,.001);
  shoulder.rotation.z=side*.115;
  profile(shoulder,m.shirt,[[-.265,.087,.099],[-.25,.104,.117],[-.205,.108,.118],[-.114,.117,.121],[-.047,.12,.122],[.029,.109,.106],[.075,.064,.07],[.081,.022,.025]]);
  profile(shoulder,m.collar,[[-.271,.091,.104],[-.264,.104,.117],[-.242,.105,.119],[-.235,.103,.116]]);
  if(side===-1) {
    profile(shoulder,m.stitch,[[-.228,.104,.117],[-.223,.105,.119],[-.217,.105,.119],[-.215,.104,.117]]);
  }
  oval(shoulder,m.skin,0,-.279,0,.078,.134,.082);
  const forearm=group(shoulder,0,-.345,0);
  profile(forearm,m.skin,[[-.22,.043,.049],[-.192,.054,.062],[-.11,.070,.076],[-.035,.08,.081],[.03,.075,.074],[.061,.046,.052]]);
  const hand=group(forearm,0,-.219,.004);
  oval(hand,m.skin,0,-.043,0,.066,.088,.069);
  for(let i=0;i<4;i++) {
    const offset=(i-1.5)*.029, len=[.064,.086,.09,.064][i];
    oval(hand,m.skin,offset,-.094+.009*Math.abs(i-1.5),.015,.022,len*.66,.035);
  }
  const thumb=oval(hand,m.skin,-side*.058,-.048,.031,.027,.059,.033);
  thumb.rotation.z=-side*.47;
  return {shoulder,forearm};
}

function shoe(leg,m,side) {
  const shoe=group(leg,0,-.916,.08);shoe.rotation.y=side*.082;
  // Sculpted sole with a toe spring and a two-tone heel and foxing.
  profile(shoe,m.sole,[[0,.109,.177,.028],[.01,.124,.212,.039],[.032,.134,.224,.043],[.06,.137,.225,.043],[.072,.131,.211,.033]]);
  profile(shoe,m.shoe,[[.051,.13,.209,.038],[.072,.134,.219,.041],[.113,.125,.198,.034],[.148,.112,.164,.005],[.184,.105,.137,-.014],[.199,.081,.097,-.035]]);
  oval(shoe,m.collar,0,.157,.075,.076,.057,.107);
  for(let i=0;i<3;i++) {
    const z=.077+i*.037, y=.201-i*.009;
    sweep(shoe,m.white,[[-.063,y-.009,z],[0,y+.006,z+.007],[.062,y-.006,z+.012]],.007,.007,{uniform:true});
  }
  const s=side;
  sweep(shoe,m.shoeAccent,[[s*.101,.124,-.101],[s*.126,.098,-.04],[s*.131,.105,.041],[s*.103,.112,.137]],.014,.007,{reference:v(s,0,0)});
  oval(shoe,m.shoeAccent,0,.143,-.151,.051,.043,.012);
}

function leg(body,m,side) {
  const thigh=group(body,side*.15,.918,0);
  profile(thigh,m.pants,[[-.831,.093,.093],[-.799,.101,.104],[-.757,.108,.103],[-.676,.112,.109],[-.514,.119,.120],[-.397,.136,.126],[-.257,.142,.142],[-.088,.147,.153],[.076,.142,.146],[.145,.109,.119]]);
  profile(thigh,m.pantsCuff,[[-.806,.098,.105],[-.796,.105,.113],[-.763,.11,.115],[-.745,.106,.11]]);
  sweep(thigh,m.seam,[[side*.135,.015,.032],[side*.142,-.186,.028],[side*.139,-.34,.023],[side*.114,-.563,.022],[side*.103,-.737,.022]],.004,.004,{uniform:true,reference:v(side,0,0)});
  sweep(thigh,m.pantsCuff,[[side*.087,-.388,.101],[side*.012,-.412,.127],[-side*.058,-.444,.106]],.009,.004);
  shoe(thigh,m,side);
  return thigh;
}

// Batching by material within each joint keeps the toy economical to redraw and
// leaves the joint hierarchy and the brain's raycast target intact.
function batch(root) {
  const geometryByMaterial=new Map();
  for(const child of [...root.children]) {
    if(!child.isMesh) {batch(child);continue;}
    child.updateMatrix();
    const buffer=child.geometry.clone();
    buffer.deleteAttribute('uv');
    buffer.applyMatrix4(child.matrix);
    if(!geometryByMaterial.has(child.material)) geometryByMaterial.set(child.material,[]);
    geometryByMaterial.get(child.material).push(buffer);
    child.geometry.dispose();
    root.remove(child);
  }
  for(const [mat,buffers] of geometryByMaterial) {
    const result=mergeGeometries(buffers);
    buffers.forEach(g=>g.dispose());
    const mesh=add(root,result,mat);
    mesh.castShadow=true; mesh.receiveShadow=false;
  }
}

export function createCharacter() {
  const m={
    skin:material(0xf4bc96,.72),ear:material(0xc48269),freckle:material(0xd49b79),
    lips:material(0xd89481),mouth:material(0x814e48),lash:material(0x85624d),
    white:material(0xfffaf1,.44),irisEdge:material(0x42616b,.42),iris:material(0x7baac0,.4),
    pupil:material(0x2b302f,.38),glint:new THREE.MeshBasicMaterial({color:0xfffdf6}),
    brow:material(0xa17852),hairDark:material(0xc49d69),hairShine:material(0xe4c792),
    locks:[0xd4b380,0xe2c491,0xc6a372,0xd8b781].map(c=>material(c,.68)),
    silver:material(0xd9dcd6,.28,.55),brain:material(0xd498a3,.72),brainFold:material(0xe7b4bf,.68),
    shirt:material(0xefe5ce,.88),collar:material(0xe0d5bb,.88),fold:material(0xe1d5bd,.84),stitch:material(0xbcbba7,.88),
    pants:material(0x727b9e,.86),pantsCuff:material(0x66718f,.85),seam:material(0x818ba6,.84),
    shoe:material(0xf5f1e5,.65),sole:material(0xdcd9d0,.76),shoeAccent:material(0xa8acca,.7)
  };
  const object=group();object.name='Jules';
  const body=group(object);
  clothing(body,m);
  profile(body,m.pants,[[.865,.13,.104],[.902,.236,.14],[.972,.276,.157],[1.036,.277,.16],[1.052,.205,.134]]);
  const legs=[leg(body,m,-1),leg(body,m,1)];
  const arms=[arm(body,m,-1),arm(body,m,1)];
  const head=group(body,0,1.742,.006);head.name='Head';
  const eyes=face(head,m);hair(head,m);
  const brain=sculptBrain(head,m);
  batch(object);
  let lastTime;
  let gazeX=0,gazeY=0,hover=0;
  function animate(time,{walk=0,reduced=false,lookX=0,lookY=0,energy=0,jump=0,wave=0,brainHover=0}={}) {
    const dt=clamp(time-(lastTime??time-.016),0,.1),blend=1-Math.exp(-dt*9);
    lastTime=time;
    gazeX+=(clamp(lookX,-1,1)-gazeX)*blend;
    gazeY+=(clamp(lookY,-1,1)-gazeY)*blend;
    hover+=(clamp(+brainHover,0,1)-hover)*blend;
    const hop=clamp(+jump,0,1),hello=clamp(+wave,0,1),active=clamp(+energy,0,1);
    const idle=reduced?0:time;
    const breath=Math.sin(idle*1.85);
    body.position.y=.002+.006*(breath+1)+.45*hop+walk*.055*Math.abs(Math.sin(time*9));
    body.rotation.z=.024+.014*Math.sin(idle*.92)+.045*hop;
    head.rotation.set(-.035-gazeY*.15+breath*.008-hop*.10,gazeX*.30+Math.sin(idle*.64)*.036,.02+.024*Math.sin(idle*.83)-hello*.045);
    brain.scale.setScalar(1+hover*.17);
    brain.position.y=.975+hover*.034;
    const cycle=(time+.4)%4.37;
    const close=!reduced&&cycle<.21 ? Math.sin(cycle/.21*Math.PI)**2 : 0;
    for(const {eye,pupil} of eyes) {
      eye.scale.y=.85*(1-.95*close);
      pupil.position.x=gazeX*.015;
      pupil.position.y=.003+gazeY*.009;
    }
    for(let i=0;i<2;i++) {
      const s=i===0?-1:1,{shoulder,forearm}=arms[i];
      const waveWeight=i===1?hello:0;
      shoulder.rotation.z=s*(.115+.024*Math.sin(idle*1.35+i)+hop*.45+waveWeight*1.98);
      shoulder.rotation.x=-.025+s*walk*.42*Math.sin(time*9)-.09*active*Math.cos(time*3+i*Math.PI)-waveWeight*.16;
      forearm.rotation.x=-.115-(i===1?.15:0)-.02*Math.sin(idle*1.28)-hop*.3-waveWeight*.27;
      forearm.rotation.z=s*(.025+waveWeight*(.39+.28*Math.sin(time*10)));
      legs[i].rotation.x=-s*walk*.5*Math.sin(time*9)-hop*(i===0?.25:-.18);
    }
  }
  function dispose() {
    object.traverse(o=>o.geometry?.dispose());
    Object.values(m).flat().forEach(mat=>mat.dispose());
  }
  return {object,brain,animate,dispose};
}
