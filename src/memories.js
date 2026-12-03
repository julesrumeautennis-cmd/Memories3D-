const collection = [
  ['seafront','Golden hour'], ['studio','At the studio'], ['red-room','The red room'], ['robot','Demo night'],
  ['golden-gate','Baker Beach'], ['redwoods','Redwood trail'], ['kyoto','Sannenzaka Street'],
  ['arches','Delicate Arch'], ['tetons','The Tetons'],
];
export const seeds = collection.map(([id,title],i) => ({
  id,title,guest:i>=4,thumb:'/memories/'+id+'-thumb.webp',image:'/memories/'+id+'.jpg',
  splat:'/memories/'+id+'.spz',mini:'/memories/'+id+'-mini.spz',pearl:'/memories/'+id+'-pearl.spz',
  visits:0,copies:1,people:[],state:'ready',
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
  // Coordinates are measured from the centre of the room, above the floor.
  const first=[[0,-.25,.6],[-4.25,.95,-.5],[4.15,-.95,.85],[-1.85,-.88,3.7],
    [5.35,1.72,-6.8],[-6.15,-1.05,-5.9],[2.51,.53,-2.6],[-2.85,1.55,-6.95],[.3,1.25,-5.4]];
  const nodes=memories.map((m,i)=>{
    const angle=i*2.399963;
    const ring=3.6+Math.sqrt(i)*.82;
    const pos=first[i] || [Math.cos(angle)*ring, Math.sin(i*1.6)*1.48, Math.sin(angle)*ring-3.5];
    const weight=importance(m);
    return {m,pos:pos.map(v=>v/(1+weight*.23)),weight};
  });
  const edges=[];
  for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)if(related(nodes[i].m,nodes[j].m)){
    edges.push([j,i]);
  }
  return {nodes,edges};
}
