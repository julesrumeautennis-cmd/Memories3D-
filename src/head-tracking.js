// Head position is sampled locally. The video is never attached to the page.
export function headTracking(button,announce){
  let revision=0,active=false,stream,video,timer,disposed=false;
  const offset={x:0,y:0};
  function off(){
    revision++;clearTimeout(timer);active=false;
    if(video){video.pause();video.srcObject=null;video=null;}
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    offset.x=offset.y=0;
    button.textContent='Head tracking off';button.setAttribute('aria-pressed','false');
  }
  async function toggle(){
    if(active){off();return;}
    const id=++revision;
    active=true;button.textContent='Starting camera…';
    try {
      const input=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:320,height:240}});
      if(id!==revision){input.getTracks().forEach(t=>t.stop());return;}
      stream=input;video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=input;
      await video.play();
      const api=await import('@vladmandic/face-api/dist/face-api.esm.js');
      if(!api.nets.tinyFaceDetector.isLoaded)await api.nets.tinyFaceDetector.loadFromUri('/face-models');
      if(id!==revision)return;
      const options=new api.TinyFaceDetectorOptions({inputSize:160,scoreThreshold:.38});
      button.textContent='Head tracking on';button.setAttribute('aria-pressed','true');
      const analyze=async()=>{
        if(id!==revision)return;
        try{
          const face=await api.detectSingleFace(video,options);
          if(id!==revision)return;
          const b=face?.box;
          offset.x=b?Math.max(-1,Math.min(1,(.5-(b.x+b.width/2)/video.videoWidth)*3)):0;
          offset.y=b?Math.max(-1,Math.min(1,(.5-(b.y+b.height/2)/video.videoHeight)*3)):0;
          timer=setTimeout(analyze,115);
        }catch{if(id===revision){off();announce('Head tracking stopped.');}}
      };
      stream.getVideoTracks()[0]?.addEventListener('ended',()=>{if(id===revision)off();},{once:true});
      void analyze();
    }catch{
      if(!disposed&&id===revision){off();announce('Camera unavailable. Allow camera access to use head tracking.');}
    }
  }
  off();
  return {offset,toggle,stop(){disposed=true;off();}};
}
