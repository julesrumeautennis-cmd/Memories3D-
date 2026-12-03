import {writePly} from './vendor/sharprig/splat/ply.ts';
import {computeStats} from './vendor/sharprig/splat/scene.ts';
self.onmessage=({data:scene})=>{
  try{
    const {nearDepth,focusDepth,farDepth}=computeStats(scene);
    const {imageWidth:width,imageHeight:height,focalPx}=scene;
    self.postMessage({blob:writePly(scene),camera:{width,height,focalPx,nearDepth,medianDepth:focusDepth,farDepth,
      fovY:2*Math.atan(height/(2*focalPx))*180/Math.PI,splatCount:scene.count}});
  }catch(e){self.postMessage({error:e.message});}
};
