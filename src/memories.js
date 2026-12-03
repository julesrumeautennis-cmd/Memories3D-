const collection = [
  ['seafront','Golden hour','Coast'], ['studio','At the studio','Studio','2026-11-15T12:32'],
  ['red-room','The red room','City'], ['robot','Demo night','Studio','2026-11-21T20:04'],
  ['golden-gate','Baker Beach','Coast','2008-10-24'], ['redwoods','Redwood trail','Wilds','2016-02-25T09:52'],
  ['kyoto','Sannenzaka Street','City','2009-07-30T16:04'], ['arches','Delicate Arch','Wilds'], ['tetons','The Tetons','Wilds','1942'],
];
export const seeds = collection.map(([id,title,album,captured],i) => ({
  id,title,album,captured,guest:i>=4,thumb:'/memories/'+id+'-thumb.webp',image:'/memories/'+id+'.jpg',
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
  // Neighbouring photographs form low islands in the haze. Keep their
  // locations stable when a collection is filtered or receives new uploads.
  const places={seafront:[0,-.12,.65], 'golden-gate':[2.35,.23,-.95],
    studio:[-5.25,.24,-2.1],robot:[-3.25,-.24,.05],
    'red-room':[5.1,-.16,-2.35],kyoto:[7.45,.36,-4.4],
    redwoods:[-1.7,.44,-9.4],arches:[1.1,-.23,-8.6],tetons:[3.7,.32,-11.3]};
  let uploads=0;
  const nodes=memories.map(m=>{
    let pos=places[m.id];
    if(!pos){
      const i=uploads++,angle=i*2.4,ring=1.55*Math.sqrt(i);
      pos=[-7.9+Math.cos(angle)*ring,Math.sin(i*1.6)*.5,-8.5+Math.sin(angle)*ring];
    }
    const weight=importance(m);
    return {m,pos:pos.map(v=>v/(1+weight*.23)),weight};
  });
  const edges=[];
  for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)if(related(nodes[i].m,nodes[j].m)){
    edges.push([j,i]);
  }
  return {nodes,edges};
}
