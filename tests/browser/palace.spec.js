import {test,expect} from '@playwright/test';
import {resolve} from 'node:path';

test('play with the 3D character, then unfold a Gaussian memory by scrolling',async({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  const avatar=page.locator('#avatar canvas');
  await expect(avatar).toBeVisible();
  const box=await avatar.boundingBox();
  const x=box.x+box.width*.5,y=box.y+box.height*.52;
  const front=await avatar.screenshot();
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+box.width*.42,y,{steps:6});await page.mouse.up();
  await expect(page.locator('#world')).toBeHidden();
  await expect.poll(async()=>front.equals(await avatar.screenshot())).toBe(false);
  await page.locator('#avatar').focus();await page.keyboard.press('Space');
  await page.locator('#enter').click();
  const world=page.locator('#world');
  await expect(world).toHaveAttribute('data-overviews','9',{timeout:65_000});
  await expect(page.locator('#add')).toBeHidden();
  expect(await world.locator('canvas').count()).toBe(1);
  const sameCanvas=await world.locator('canvas').elementHandle();
  await page.mouse.move(480,355);
  for(let i=0;i<7;i++)await page.mouse.wheel(0,-150);
  await expect(world).toHaveAttribute('data-approach','seafront');
  await expect(world).toHaveAttribute('data-detail','seafront',{timeout:65_000});
  expect(await sameCanvas.evaluate(c=>c===document.querySelector('#world canvas'))).toBe(true);
  await page.mouse.down();await page.mouse.move(545,325,{steps:3});await page.mouse.up();
  await page.mouse.wheel(0,900);await page.keyboard.press('Escape');
  await expect(world).toHaveAttribute('data-approach','',{timeout:8000});
  await page.keyboard.press('Escape');
  await expect(avatar).toBeVisible();
  expect(errors).toEqual([]);
});

test('mobile keeps an imported photo across reloads and approaches it inside the room',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  const path=resolve('public/memories/seafront-thumb.webp');
  async function add(){
    await page.locator('#add').click();await page.locator('#files').setInputFiles(path);
    await page.locator('#build3d').uncheck();await page.locator('#people').fill('Jules');
    await page.locator('#save').click();await expect(page.locator('#upload')).toBeHidden();
  }
  await add();await add();await page.reload();
  await expect(page.locator('#memory-count')).toHaveText('5 memories');
  await page.getByRole('button',{name:'Explore seafront thumb'}).click();
  await expect(page.locator('#world')).toHaveAttribute('data-approach',/^[a-f0-9]{64}$/);
  await expect(page.locator('.memory-index button')).toHaveCount(10);
  await page.goBack();await expect(page.locator('#add')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('the floor stays behind a low-floating portrait when it unfolds',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'Explore The red room'}).click();
  const world=page.locator('#world');
  await expect(world).toHaveAttribute('data-detail','red-room',{timeout:65_000});
  // The lower wall in this source is deep red. A floor depth-write erased it.
  await expect.poll(async()=>{
    const frame=await world.screenshot({type:'jpeg'});
    return page.evaluate(async encoded=>{
      const image=new Image();image.src='data:image/jpeg;base64,'+encoded;await image.decode();
      const c=document.createElement('canvas');c.width=20;c.height=20;
      const ctx=c.getContext('2d');
      ctx.drawImage(image,image.width*.32,image.height*.735,image.width*.13,image.height*.065,0,0,20,20);
      const pixels=ctx.getImageData(0,0,20,20).data;
      let red=0;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]>pixels[i+1]*1.7+12)red++;
      return red/400;
    },frame.toString('base64'));
  },{timeout:12_000}).toBeGreaterThan(.75);
});

test('guest photographs are credited separately and invalid imports preserve the collection',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'5 guest photographs'}).click();
  await expect(page.locator('#credit-list li')).toHaveCount(5);await page.keyboard.press('Escape');
  await page.locator('#add').click();
  await page.locator('#files').setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')});
  await page.locator('#save').click();await expect(page.locator('#selection')).toContainText('Could not save');
  await page.keyboard.press('Escape');await expect(page.locator('#memory-count')).toHaveText('4 memories');
});

test('fog collections move the camera, photos return to the fog, and camera access is opt-in',async({page})=>{
  await page.addInitScript(()=>{
    window.cameraRequests=0;
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      window.cameraRequests++;
      throw new DOMException('Test camera permission denied','NotAllowedError');
    }});
  });
  await page.goto('/');await page.locator('#enter').click();
  const world=page.locator('#world');
  await expect(world.locator('.fog-albums button')).toHaveCount(4);
  await expect(world.locator('.fog-return')).toBeHidden();
  await page.getByRole('button',{name:'Studio',exact:true}).click();
  await expect(world).toHaveAttribute('data-album','Studio');
  await expect(world.locator('.fog-date')).toHaveText('15 November 2026 · 12:32');
  await page.getByRole('button',{name:'Sound on',exact:true}).click();
  await expect(page.getByRole('button',{name:'Sound off',exact:true})).toHaveAttribute('aria-pressed','false');
  expect(await page.evaluate(()=>window.cameraRequests)).toBe(0);
  await page.getByRole('button',{name:'Head tracking off',exact:true}).click();
  await expect(page.locator('#world-caption')).toContainText('Camera unavailable');
  expect(await page.evaluate(()=>window.cameraRequests)).toBe(1);
  const memory=page.getByRole('button',{name:'Approach At the studio'});
  await memory.focus();await page.keyboard.press('Enter');
  await expect(world).toHaveAttribute('data-detail','studio',{timeout:65_000});
  await page.getByRole('button',{name:'Return to the fog'}).click();
  await expect(world).toHaveAttribute('data-approach','');
  await expect(world).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.locator('#avatar canvas')).toBeVisible();
});

test('a direct fog link survives a reload and Escape returns to the avatar',async({page})=>{
  await page.goto('/#world');await expect(page.locator('.fog-albums')).toBeVisible();
  await page.reload();await expect(page.locator('.fog-albums button')).toHaveCount(4);
  await page.keyboard.press('Escape');await expect(page.locator('#world')).toBeHidden();
  await expect(page.locator('#avatar canvas')).toBeVisible();
});
