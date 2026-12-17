import {test,expect} from '@playwright/test';
// PROVEN must stay installable as an app: valid manifest, icons, a fresh service worker and an offline page.
test('web app manifest makes PROVEN installable',async({request})=>{
  const res=await request.get('/manifest.webmanifest');expect(res.ok()).toBe(true);
  const m=await res.json();
  expect(m).toMatchObject({id:'/',short_name:'PROVEN',display:'standalone',scope:'/'});
  expect(m.start_url).toMatch(/^\/workspace/);
  for(const size of ['192x192','512x512'])expect(m.icons.some((i:{sizes:string;purpose:string})=>i.sizes===size&&i.purpose==='any')).toBe(true);
  expect(m.icons.some((i:{purpose:string})=>i.purpose==='maskable')).toBe(true);
  for(const i of m.icons)expect((await request.get(i.src)).headers()['content-type']).toBe('image/png');
});
test('service worker is served uncached and offline page renders',async({request,page})=>{
  const sw=await request.get('/sw.js');expect(sw.ok()).toBe(true);expect(sw.headers()['cache-control']).toContain('no-cache');
  await page.goto('/offline?from=/workspace');await expect(page.getByRole('heading',{name:'You’re offline',level:1})).toBeVisible();
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveAttribute('href','/icons/apple-touch-icon.png');
});
test('asset links answer for the Play Store app',async({request})=>{const r=await request.get('/.well-known/assetlinks.json');expect(r.ok()).toBe(true);expect(Array.isArray(await r.json())).toBe(true)});
