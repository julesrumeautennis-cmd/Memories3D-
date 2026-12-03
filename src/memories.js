export const seeds = [
  ['seafront','Golden hour',20,27,-8],
  ['studio','At the studio',80,23,9],
  ['red-room','The red room',18,69,-10],
  ['robot','Demo night',82,70,8],
].map(([id,title,x,y,tilt]) => ({
  id,title,x,y,tilt,thumb:'/memories/'+id+'-thumb.webp',image:'/memories/'+id+'.jpg',
  splat:'/memories/'+id+'.spz',visits:0,copies:1,people:[],state:'ready',
}));

export function tags(value) {
  return [...new Set(value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean))];
}

export function related(a,b) {
  if (a.people.some(name=>b.people.includes(name))) return true;
  return Boolean(a.faces?.some(f=>b.faces?.some(g=>{
    if (f.length !== 128 || g.length !== 128) return false;
    let distance=0;
    for(let i=0;i<128;i++) distance+=(f[i]-g[i])**2;
    return distance<0.47**2;
  })));
}

export function importance(memory) {
  return Math.min(3.5,Math.log2(1+(memory.visits||0)*0.38+Math.max(0,(memory.copies||1)-1)));
}

export function constellation(memories) {
  const first=[[-.91,.46,.15],[.80,.62,-.32],[-.48,-.58,-.64],[.85,-.39,.34]];
  const nodes=memories.map((m,i)=>{
    const angle=i*2.399963;
    const pos=first[i] || [Math.cos(angle)*(.7+.25*Math.sin(i)),Math.sin(angle)*.86,Math.sin(i*1.73)*.82];
    return {m,pos:pos.map(v=>v/(1+importance(m)*.48)),weight:importance(m)};
  });
  const edges=[];
  for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)if(related(nodes[i].m,nodes[j].m)){
    edges.push([j,i]);
  }
  return {nodes,edges};
}
