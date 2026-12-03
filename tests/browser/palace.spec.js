import {test,expect} from '@playwright/test';
import {resolve} from 'node:path';
test('enter the white space, explore a real splat, then return with Escape',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Enter your memories through the brain'}).click();
  await expect(page.locator('#world .node')).toHaveCount(4);
  await expect(page.locator('#add')).toBeHidden();
  await expect(page.getByRole('button',{name:/escape|exit|back/i})).toHaveCount(0);
  const node=page.getByRole('button',{name:'Open Golden hour'});
  const before=await node.boundingBox();await page.mouse.move(480,320);await page.mouse.down();
  await page.mouse.move(530,350,{steps:6});await page.mouse.up();
  await expect.poll(async()=>Math.abs((await node.boundingBox()).x-before.x)).toBeGreaterThan(2);
  await node.click();
  await expect(page.locator('#splat.ready canvas')).toBeVisible({timeout:65_000});
  await page.mouse.move(480,330);await page.mouse.down();await page.mouse.move(540,295,{steps:5});await page.mouse.up();
  await page.keyboard.press('Escape');await expect(page.locator('#world')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.locator('#avatar')).toBeVisible();
  expect(errors).toEqual([]);
});
test('mobile upload survives reload, opens from the archive and duplicates retain one node',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  const path=resolve('public/memories/seafront-thumb.webp');
  async function addFile(){
    await page.locator('#add').click();await page.locator('#files').setInputFiles(path);
    await page.locator('#build3d').uncheck();await page.locator('#people').fill('Jules');
    await page.locator('#save').click();await expect(page.locator('dialog')).toBeHidden();
  }
  await addFile();await expect(page.locator('#memory-count')).toHaveText('5 memories in orbit');
  await addFile();await page.reload();await expect(page.locator('#memory-count')).toHaveText('5 memories in orbit');
  await page.getByRole('button',{name:'Explore seafront thumb'}).click();await expect(page.locator('#original')).toBeVisible();
  await expect(page.locator('#original')).toHaveAttribute('src',/^blob:/);
  await page.goBack();await expect(page.locator('#world')).toBeVisible();
  await page.goBack();await expect(page.locator('#add')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('unsupported files report an error and keep the archive intact',async({page})=>{
  await page.goto('/');await page.locator('#add').click();
  await page.locator('#files').setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')});
  await page.locator('#save').click();await expect(page.locator('#selection')).toContainText('Could not save');
  await page.keyboard.press('Escape');await expect(page.locator('#memory-count')).toHaveText('4 memories in orbit');
});
