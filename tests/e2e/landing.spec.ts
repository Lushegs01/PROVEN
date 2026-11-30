import {test,expect} from '@playwright/test';

test('hero CTAs lead to registration and the workspace preview',async({page})=>{
  await page.goto('/');
  const hero=page.locator('section[aria-labelledby="landing-title"]');
  await expect(hero.getByRole('link',{name:'Create your free identity'})).toHaveAttribute('href','/register');
  await expect(hero.getByRole('link',{name:'Explore PROVEN'})).toHaveAttribute('href','/workspace');
  await hero.getByRole('link',{name:'Create your free identity'}).click();
  await expect(page).toHaveURL(/\/register$/);
});

test('every landing link resolves to a real page or section',async({page,request})=>{
  await page.goto('/');
  const hrefs=await page.locator('a[href]').evaluateAll(as=>[...new Set(as.map(a=>a.getAttribute('href')!))]);
  expect(hrefs.length).toBeGreaterThan(10);
  for(const href of hrefs){
    if(href.startsWith('#')){expect(await page.locator(href).count(),`missing section ${href}`).toBe(1);continue}
    const response=await request.get(href);
    expect(response.status(),`broken link ${href}`).toBeLessThan(400);
  }
});

test('navigation works at the current viewport',async({page,isMobile})=>{
  await page.goto('/');
  if(isMobile){
    const toggle=page.getByRole('button',{name:'Open menu'});
    await toggle.click();
    const menu=page.getByRole('navigation',{name:'Mobile navigation'});
    await expect(menu).toBeVisible();
    await menu.getByRole('link',{name:'Verification'}).click();
    await expect(menu).toBeHidden();
  }else{
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Verification'}).click();
  }
  await expect(page).toHaveURL(/#verification$/);
  await expect(page.getByRole('heading',{name:'Make your achievements independently verifiable'})).toBeInViewport();
});

test('sharing walkthrough responds to step selection',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/Revoke at any time/}).click();
  await expect(page.getByRole('img',{name:'Illustrative sharing screen: Revoke at any time'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Revoke at any time/})).toHaveAttribute('aria-current','step');
});

test('landing page has no horizontal overflow',async({page})=>{
  await page.goto('/');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
