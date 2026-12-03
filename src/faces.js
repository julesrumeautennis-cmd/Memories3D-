import {nets,detectAllFaces,TinyFaceDetectorOptions} from '@vladmandic/face-api/dist/face-api.esm.js';
let loading;
export async function descriptors(url) {
  loading??=Promise.all([nets.tinyFaceDetector,nets.faceLandmark68TinyNet,nets.faceRecognitionNet].map(n=>n.loadFromUri('/face-models'))).catch(e=>{loading=null;throw e;});
  await loading;
  const image=new Image();image.src=url;await image.decode();
  const found=await detectAllFaces(image,new TinyFaceDetectorOptions({inputSize:512,scoreThreshold:.4})).withFaceLandmarks(true).withFaceDescriptors();
  return found.map(f=>Array.from(f.descriptor));
}
