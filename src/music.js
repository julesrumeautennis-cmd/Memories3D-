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
      c.addListener('ready',()=>{ready=true;if(desired)c.play();});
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
export function onEntry(){show(false);if(desired&&ready)controller.play();}
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!music.contains(e.target))show(false);});
