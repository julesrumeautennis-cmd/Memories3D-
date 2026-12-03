import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {seeds,tags,constellation,related} from '../src/memories.js';
test('repeated uploads and visits move a memory toward the centre',()=>{
  const base=constellation(seeds).nodes[0];
  for(const update of [{visits:4},{copies:3}]){
    const node=constellation([{...seeds[0],...update}]).nodes[0];
    assert.ok(node.weight>base.weight);
    assert.ok(Math.hypot(...node.pos)<Math.hypot(...base.pos));
  }
});
test('shared names or matching face descriptors create an edge',()=>{
  const a={...seeds[0],people:tags(' Jules, JULES, Kelly ')};
  assert.deepEqual(a.people,['jules','kelly']);
  assert.deepEqual(constellation([a,{...seeds[1],people:['jules']}]).edges,[[0,1]]);
  const descriptor=Array(128).fill(.102);
  assert.ok(related({...a,faces:[descriptor]},{...seeds[1],faces:[descriptor]}));
  assert.ok(!related({...a,faces:[descriptor]},{...seeds[1],faces:[Array(128).fill(.2)]}));
});
test('each seeded scene includes a complete 3D Gaussian model and the source camera',async()=>{
  const cameras=JSON.parse(await readFile('public/memories/cameras.json'));
  for(const memory of seeds){
    const data=gunzipSync(await readFile('public'+memory.splat));
    assert.equal(data.subarray(0,4).toString(),'NGSP');
    const mini=gunzipSync(await readFile('public'+memory.mini));
    const pearl=gunzipSync(await readFile('public'+memory.pearl));
    assert.equal(pearl.subarray(0,4).toString(),'NGSP');
    assert.equal(pearl.length,16+20*pearl.readUInt32LE(8));
    assert.ok(pearl.readUInt32LE(8)>1_000 && pearl.length<mini.length/5);
    assert.equal(mini.subarray(0,4).toString(),'NGSP');
    assert.ok(mini.readUInt32LE(8)>15_000 && mini.length<data.length/20);
    assert.equal(data.readUInt32LE(8),cameras[memory.id].splatCount);
    assert.ok(data.length>12_000_000 && cameras[memory.id].splatCount>1_000_000);
    assert.ok(cameras[memory.id].nearDepth>0 && cameras[memory.id].fovY<120);
  }
});
