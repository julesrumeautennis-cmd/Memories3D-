import {SharpModel} from './vendor/sharprig/inference/sharp.ts';
import {loadImage} from './vendor/sharprig/inference/image.ts';
import EncodeWorker from './encode-worker.js?worker';
const base='https://huggingface.co/sm079/sharp-onnx-webgpu/resolve/1edfee8b806dec15daab30ef2c461de454bf5d79/';
const model=new SharpModel();
export async function reconstruct(file,progress) {
  if(!await navigator.gpu?.requestAdapter())throw new Error('3D building needs a WebGPU browser, such as desktop Chrome or Edge. Your photo is saved.');
  if(!model.loaded)await model.load({kind:'url',modelUrl:base+'sharp.onnx',dataUrl:base+'sharp.int8.bin'},true,progress);
  const image=await loadImage(file);
  try {
    const scene=await model.predict(image,progress);
    progress('Saving the 3D memory…');
    const worker=new EncodeWorker();
    return await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>{worker.terminate();data.error?reject(new Error(data.error)):resolve(data);};
      worker.onerror=e=>{worker.terminate();reject(new Error(e.message));};
      worker.postMessage(scene,[scene.positions.buffer,scene.covariances.buffer,scene.colors.buffer]);
    });
  } finally {image.bitmap.close();}
}
export function unload(){model.close();}
