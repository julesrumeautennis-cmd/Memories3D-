const panel=document.querySelector('#music-panel'),button=document.querySelector('#sound'),music=button.parentElement;
const id='4jjUTIBwv2lS2xAZ3cTi8z';
let controller,desired=false,ready=false,loading=false;
for(let i=0;i<22;i++){
  const bar=document.createElement('b');
  bar.style.setProperty('--h',(4+Math.abs(Math.sin(i*.8)*Math.cos(i*.25))*18)+'px');bar.style.setProperty('--delay',(-i*.12)+'s');
  music.querySelector('.wave').append(bar);
}
function show(visible){panel.hidden=!visible;button.setAttribute('aria-expanded',String(visible));}
function fallback(){
  const holder=document.querySelector('#embed');
  if(!holder||panel.querySelector('iframe'))return;
  const iframe=document.createElement('iframe');iframe.title='Play Innerbloom on Spotify';iframe.src='https://open.spotify.com/embed/track/'+id;iframe.width='100%';iframe.height=80;iframe.allow='autoplay; encrypted-media';holder.replaceChildren(iframe);
}
function setup(){
  if(loading)return;
  loading=true;
  window.onSpotifyIframeApiReady=api=>{
    api.createController(document.querySelector('#embed'),{uri:'spotify:track:'+id,width:'100%',height:80},c=>{
      controller=c;
      c.addListener('ready',()=>{ready=true;if(desired&&(document.body.dataset.screen==='home'||fogAudible))c.play();});
      c.addListener('playback_update',({data})=>{
        const active=!data.isPaused;
        music.classList.toggle('playing',active);
        button.setAttribute('aria-label',(active?'Pause':'Play')+' Innerbloom by RÜFÜS DU SOL');
      });
    });
  };
  const script=document.createElement('script');script.src='https://open.spotify.com/embed/iframe-api/v1';script.onerror=fallback;document.head.append(script);
}
button.addEventListener('click',()=>{
  if(desired){desired=false;controller?.pause();if(!controller)panel.querySelector('iframe')?.remove();show(false);music.classList.remove('playing');return;}
  desired=true;show(true);setup();if(ready)controller.play();else if(!document.querySelector('#embed iframe')&&loading)setTimeout(()=>{if(!controller&&desired)fallback();},4500);
});
export function onEntry(){show(false);if(!fogAudible)quietTrack();}
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!music.contains(e.target))show(false);});

// A quiet air sound gives the fog a sound bed even when no track is playing.
// Open the context during the portal gesture so mobile browsers can unlock it.
let atmosphere,source,volume,fogAudible=true;
function air(){
  if(atmosphere)return;
  atmosphere=new AudioContext();
  const length=atmosphere.sampleRate*3,buffer=atmosphere.createBuffer(1,length,atmosphere.sampleRate);
  const samples=buffer.getChannelData(0);let prev=0;
  for(let i=0;i<length;i++){prev=(prev+.02*(Math.random()*2-1))/1.02;samples[i]=prev*3;}
  const seam=Math.min(2048,length/2);
  for(let i=0;i<seam;i++)samples[length-seam+i]=samples[length-seam+i]*(1-i/seam)+samples[i]*i/seam;
  source=atmosphere.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=seam/atmosphere.sampleRate;
  volume=atmosphere.createGain();volume.gain.value=.13;
  source.connect(volume).connect(atmosphere.destination);source.start();
}
export function enterFogAudio(){
  if(fogAudible){try{air();void atmosphere.resume().catch(()=>{});}catch{/* Sound is optional. */}}
  if(desired&&ready&&fogAudible)controller.play();
}
export function fogSoundEnabled(){return fogAudible;}
function quietTrack(){
  if(!desired)return;
  if(controller)controller.pause();
  else panel.querySelector('iframe')?.remove();
}
export function toggleFogSound(){
  fogAudible=!fogAudible;
  if(fogAudible)enterFogAudio();
  else{if(atmosphere)void atmosphere.suspend().catch(()=>{});quietTrack();}
  return fogAudible;
}
export function leaveFogAudio(){if(atmosphere)void atmosphere.suspend().catch(()=>{});}
