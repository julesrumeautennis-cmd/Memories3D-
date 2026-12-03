const tau=Math.PI*2;
export function decorate(stage) {
  const canvas=stage.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const draw=()=>{
    const {width:w,height:h}=stage.getBoundingClientRect();
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio,2);
    canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    const cx=w*.5,cy=h*.51;
    function ellipse(rx,ry,rotation,color,dashed=false) {
      ctx.save();ctx.translate(cx,cy);ctx.rotate(rotation);ctx.scale(w*rx,h*ry);
      const p=new Path2D();p.ellipse(0,0,1,1,0,0,tau);
      const shape=new Path2D();shape.addPath(p,ctx.getTransform());ctx.restore();
      ctx.save();ctx.resetTransform();ctx.strokeStyle=color;ctx.lineWidth=dpr*.8;
      ctx.setLineDash(dashed?[2*dpr,5*dpr]:[]);ctx.stroke(shape);ctx.restore();
    }
    ellipse(.455,.245,-.27,'#bcb2c788');ellipse(.449,.20,.32,'#bcb2c77a');
    ellipse(.375,.374,-.34,'#d9d3dc8f',true);ellipse(.27,.40,.48,'#e7e0e687');
    // Pinpoints sit on the same orbital paths as their traces.
    for(const [a,rot,rx,ry,r] of [[.2,-.27,.455,.245,3.2],[2.56,-.27,.455,.245,2.6],[4.35,.32,.449,.2,2],[1.1,.32,.449,.2,3],[3.35,.32,.449,.2,2]]){
      const x=w*rx*Math.cos(a),y=h*ry*Math.sin(a);
      ctx.beginPath();ctx.arc(cx+x*Math.cos(rot)-y*Math.sin(rot),cy+y*Math.cos(rot)+x*Math.sin(rot),r,0,tau);ctx.fillStyle='#b7a7c7';ctx.fill();
    }
    function noise(v){return (Math.sin(v*94.87+1)*4523.73)%1;}
    for(let i=1;i<=95;i++){
      const x=cx+noise(i)*w*.46,y=cy+noise(i+100)*h*.44;
      ctx.beginPath();ctx.arc(x,y,.55+Math.abs(noise(i+31))*.8,0,tau);ctx.fillStyle='rgba(155,138,169,'+(.17+Math.abs(noise(i+60))*.24)+')';ctx.fill();
    }
  };
  new ResizeObserver(draw).observe(stage); draw();
}
