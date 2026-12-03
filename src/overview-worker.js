// Old and new browser uploads use the same binary PLY written by SharpRig.
// Choose representatives in source-image cells to avoid bias from file ordering.
self.onmessage=async({data:{blob,camera,resolution}})=>{
  try {
    const bytes=new Uint8Array(await blob.arrayBuffer());
    const probe=new TextDecoder().decode(bytes.subarray(0,4096));
    const end=probe.indexOf('end_header\n')+'end_header\n'.length;
    const header=probe.slice(0,end),vertex=header.match(/element vertex (\d+)\n((?:property float [^\n]+\n)+)/);
    if(!vertex)throw new Error('Unsupported reconstruction');
    const n=Number(vertex[1]),props=[...vertex[2].matchAll(/property float (\w+)/g)].map(m=>m[1]);
    const stride=props.length*4, opacity=props.indexOf('opacity')*4, scale=props.indexOf('scale_0')*4;
    if(scale<0||opacity<0||props.slice(0,3).join()!=='x,y,z')throw new Error('Unknown Gaussian layout');
    const view=new DataView(bytes.buffer),longest=Math.max(camera.width,camera.height);
    const w=Math.max(1,Math.round(resolution*camera.width/longest)),h=Math.max(1,Math.round(resolution*camera.height/longest));
    const picks=new Int32Array(w*h).fill(-1),scores=new Float32Array(w*h);
    const focal=camera.focalPx||camera.height/(2*Math.tan(camera.fovY*Math.PI/360));
    const gridFocal=focal*resolution/longest;
    let count=0,random=1009;
    for(let i=0;i<n;i++){
      const off=end+i*stride,z=view.getFloat32(off+8,true);
      if(z<=0)continue;
      const x=Math.floor(w/2+gridFocal*view.getFloat32(off,true)/z);
      const y=Math.floor(h/2+gridFocal*view.getFloat32(off+4,true)/z);
      if(x<0||x>=w||y<0||y>=h)continue;
      const cell=y*w+x;
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      const score=(.3+.7*random/4294967296)/(1+Math.exp(-view.getFloat32(off+opacity,true)));
      if(score>scores[cell]){if(picks[cell]===-1)count++;picks[cell]=i;scores[cell]=score;}
    }
    if(!count)throw new Error('Empty scene');
    const out=new Uint8Array(count*stride),outView=new DataView(out.buffer);
    const broaden=Math.log(Math.max(1,.76*Math.sqrt(n/count)));
    let j=0;
    for(const i of picks)if(i>=0){
      out.set(bytes.subarray(end+i*stride,end+(i+1)*stride),j*stride);
      for(let k=0;k<3;k++){
        const off=j*stride+scale+k*4;
        outView.setFloat32(off,outView.getFloat32(off,true)+broaden,true);
      }
      j++;
    }
    self.postMessage({blob:new Blob([header.replace('element vertex '+n,'element vertex '+count),out,bytes.subarray(end+n*stride)])});
  }catch(e){self.postMessage({error:e.message});}
};
