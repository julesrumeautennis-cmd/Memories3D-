let pending;
function database() {
  if (!pending) pending=new Promise((resolve,reject)=>{
    const r=indexedDB.open('engram-palace',1);
    r.onupgradeneeded=()=>{
      for(const store of ['meta','photos','scenes']) r.result.createObjectStore(store);
    };
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  }).catch(e=>{pending=undefined;throw e;});
  return pending;
}
export async function read(store,key) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const s=db.transaction(store).objectStore(store);
    const r=key===undefined?s.getAll():s.get(key);
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
}
// Read and update one memory inside the same transaction, including its photo or scene.
export async function change(id,update,blobs={}) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['meta',...Object.keys(blobs)],'readwrite');
    const meta=tx.objectStore('meta');
    const r=meta.get(id);
    let result;
    r.onsuccess=()=>{
      result=update(r.result||{id});
      meta.put(result,id);
      for (const [store,blob] of Object.entries(blobs)) tx.objectStore(store).put(blob,id);
    };
    tx.oncomplete=()=>resolve(result);
    tx.onerror=tx.onabort=()=>reject(tx.error||new Error('Unable to save the memory.'));
  });
}
export async function prepare(file) {
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,520/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    return {id:Array.from(new Uint8Array(digest),i=>i.toString(16).padStart(2,'0')).join(''),thumb:canvas.toDataURL('image/webp',.82)};
  } finally {bitmap.close();}
}

export async function saveOverview(key,blob) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('scenes','readwrite');
    tx.objectStore('scenes').put(blob,key);
    tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);
  });
}
