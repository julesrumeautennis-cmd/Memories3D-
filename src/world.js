import {constellation} from './memories.js';
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function startWorld(el,memories,open,previous) {
  const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d'),layer=el.querySelector('.nodes');
  const {nodes,edges}=constellation(memories);
  const view=previous||{yaw:0,pitch:0,x:0,y:0,z:3.2};
  const events=new AbortController(),opts={signal:events.signal};
  let raf,last=0,travel=0,dragging=false,lastX=0,lastY=0,pinch=0;
  const pointers=new Map(),keys=new Set();
  layer.replaceChildren();
  for(const n of nodes){
    const button=document.createElement('button'),pearl=document.createElement('span'),img=new Image();
    button.className='node';button.setAttribute('aria-label','Open '+n.m.title);button.dataset.id=n.m.id;
    pearl.className='pearl';img.src=n.m.thumb;img.alt='';
    button.append(pearl,img);layer.append(button);n.button=button;
    button.addEventListener('click',e=>{if(!e.detail||travel<7)open(n.m);},opts);
  }
  function update(ts){
    const dt=Math.min(.04,(ts-last)/1000);last=ts;
    const w=el.clientWidth,h=el.clientHeight,r=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);}
    if(keys.has('a')||keys.has('arrowleft'))view.x-=dt*.8;
    if(keys.has('d')||keys.has('arrowright'))view.x+=dt*.8;
    if(keys.has('w')||keys.has('arrowup'))view.z-=dt*1.3;
    if(keys.has('s')||keys.has('arrowdown'))view.z+=dt*1.3;
    view.x=clamp(view.x,-1.7,1.7);view.y=clamp(view.y,-1.4,1.4);view.z=clamp(view.z,.42,6);
    const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
    const project=([x,y,z])=>{
      const xx=x*cy-z*sy,zz=x*sy+z*cy;
      const depth=view.z-(zz*cp+y*sp);
      return {x:w*.5+(xx-view.x)*w*1.11/Math.max(.09,depth),y:h*.5-((y*cp-zz*sp)-view.y)*h*1.15/Math.max(.09,depth),depth};
    };
    ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,w,h);
    const projections=nodes.map(n=>project(n.pos));
    ctx.lineWidth=.8;
    for(const [a,b] of edges){const p=projections[a],q=projections[b];if(Math.min(p.depth,q.depth)<.2)continue;ctx.strokeStyle='#dad6de';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
    nodes.forEach((n,i)=>{
      const p=projections[i],d=p.depth,b=n.button;
      b.hidden=d<.12||p.x< -80||p.x>w+80||p.y< -80||p.y>h+80;
      if(b.hidden)return;
      b.style.transform='translate('+p.x+'px,'+p.y+'px) translate(-50%,-50%)';
      b.style.zIndex=Math.round(200/d);
      b.style.setProperty('--size',clamp((56+14*n.weight)/d,8,85)+'px');
      b.style.setProperty('--blur',clamp((d-1.8)*.45,.1,2.7)+'px');
      b.style.setProperty('--reveal',clamp((2.25-d)*1.8,0,1));
    });
    raf=requestAnimationFrame(update);
  }
  function zoom(delta,x,y){
    const next=clamp(view.z+delta,.42,6);
    const step=view.z-next;
    view.x+=(x/el.clientWidth-.5)*step/1.11;view.y-=(y/el.clientHeight-.5)*step/1.15;view.z=next;
  }
  el.addEventListener('wheel',e=>{e.preventDefault();zoom(clamp(e.deltaY*(e.deltaMode===1?.025:.0027),-.45,.45),e.clientX,e.clientY);},{...opts,passive:false});
  el.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);travel=0;lastX=e.clientX;lastY=e.clientY;dragging=true;if(!e.target.closest('button'))el.setPointerCapture(e.pointerId);},opts);
  window.addEventListener('pointermove',e=>{
    if(!dragging||!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,[e.clientX,e.clientY]);const dx=e.clientX-lastX,dy=e.clientY-lastY;
    travel+=Math.abs(dx)+Math.abs(dy);
    if(pointers.size===2){const [a,b]=pointers.values();const dist=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom((pinch-dist)*.009,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=dist;}
    else if(e.shiftKey){view.x-=dx/el.clientWidth*2;view.y+=dy/el.clientHeight*2;}
    else {view.yaw+=dx*.005;view.pitch=clamp(view.pitch+dy*.004,-1.4,1.4);}
    lastX=e.clientX;lastY=e.clientY;
  },opts);
  const release=e=>{pointers.delete(e.pointerId);pinch=0;dragging=pointers.size>0;if(dragging)[lastX,lastY]=pointers.values().next().value;};
  window.addEventListener('pointerup',release,opts);window.addEventListener('pointercancel',release,opts);
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){e.preventDefault();keys.add(k);}},opts);
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()),opts);window.addEventListener('blur',()=>keys.clear(),opts);
  raf=requestAnimationFrame(update);
  return {view,stop(){events.abort();cancelAnimationFrame(raf);layer.replaceChildren();}};
}
