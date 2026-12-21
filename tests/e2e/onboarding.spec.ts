import {test,expect,type Browser,type Page} from '@playwright/test';

// Runs against the in-memory Supabase stand-in (tests/e2e/support/supabase-standin.mjs).
const standin=process.env.E2E_SUPABASE_STANDIN;
test.skip(!standin,'Needs the Supabase stand-in (E2E_SUPABASE_STANDIN).');
const VERIFIER='e1000000-0000-4000-8000-000000000002';

async function signIn(browser:Browser,baseURL:string,uid:string,options:object){
  const b64=(s:string)=>Buffer.from(s).toString('base64url');const exp=Math.floor(Date.now()/1000)+3600;
  const jwt=[b64('{"alg":"HS256"}'),b64(JSON.stringify({sub:uid,exp,role:'authenticated'})),'signature'].join('.');
  const session={access_token:jwt,refresh_token:'refresh',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:uid,aud:'authenticated',role:'authenticated'}};
  const context=await browser.newContext(options);const host=new URL(baseURL).hostname;
  await context.addInitScript(()=>localStorage.setItem('proven-install-dismissed',String(Date.now())));
  await context.addCookies([{name:`sb-${new URL(standin!).hostname.split('.')[0]}-auth-token`,value:'base64-'+b64(JSON.stringify(session)),domain:host,path:'/'}]);
  return context;
}
const noOverflow=(page:Page)=>page.locator('body').evaluate(e=>e.scrollWidth<=window.innerWidth+1);

test('a new person completes setup, adds education and their institution confirms it',async({browser,baseURL},testInfo)=>{
  test.setTimeout(120_000);
  const label=`${testInfo.project.name}-${Date.now().toString(36)}`;
  const {person}=await (await fetch(`${standin}/__control/seed-person`,{method:'POST',body:JSON.stringify({label})})).json() as {person:string};
  const device=testInfo.project.use;const page=await (await signIn(browser,baseURL!,person,device)).newPage();

  await page.goto('/workspace');
  const banner=page.getByRole('region',{name:'Finish setting up your Passport'});
  await expect(banner).toBeVisible();
  await banner.getByRole('link',{name:'Continue setup'}).click();
  await expect(page.getByRole('heading',{name:'Set up your Passport',level:1})).toBeVisible();
  await expect(page.getByText('0 of 4 steps done')).toBeVisible();

  // Step 1: about you.
  const about=page.locator('.setup-step').nth(0);
  await about.getByLabel('Full name').fill(`Ada ${label}`);await about.getByLabel('Location').fill('Ibadan');
  await about.getByRole('button',{name:/Save/}).click();await expect(about.getByRole('status')).toBeVisible();
  await expect(page.getByText('1 of 4 steps done')).toBeVisible();

  // Step 2: education, with an end date before the start date refused first.
  const education=page.locator('.setup-step').nth(1);
  await education.getByLabel('Institution').fill('Test Partner Organisation');
  await education.getByLabel('Programme / discipline').fill('BSc Statistics');
  await education.getByLabel('Start date').fill('2023-09-01');await education.getByLabel('End date').fill('2022-01-01');
  await education.getByRole('button',{name:/Add education/}).click();
  await expect(education.getByText('The end date must be on or after the start date.').first()).toBeVisible();
  await education.getByLabel('End date').fill('');
  await education.getByRole('button',{name:/Add education/}).click();
  const entry=education.locator('.education-entry');
  await expect(entry.getByRole('heading',{name:'Test Partner Organisation'})).toBeVisible();
  await expect(entry.getByText('Provisional')).toBeVisible();
  await expect(education.getByRole('textbox',{name:'Institution'})).toHaveValue('');

  // Ask the institution to confirm it.
  await entry.getByText('Ask your institution to confirm',{exact:true}).click();
  await entry.getByRole('combobox',{name:'Verifier'}).selectOption({label:'Test Verifier'});
  await entry.getByRole('button',{name:/Send request/}).click();
  await expect(entry.getByText('Waiting for your institution to confirm.')).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('welcome.png'),fullPage:true});

  // Step 4: finish. Setup ends on the overview without the prompt.
  const privacy=page.locator('.setup-step').nth(3);
  await privacy.getByRole('button',{name:/Finish setup/}).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('region',{name:'Finish setting up your Passport'})).toHaveCount(0);

  // The verifier confirms it from the console.
  const verifier=await (await signIn(browser,baseURL!,VERIFIER,device)).newPage();
  await verifier.goto('/workspace/console');
  const claim=verifier.locator('.list-card',{hasText:`Ada ${label}`});
  await expect(claim.getByText('BSc Statistics at Test Partner Organisation')).toBeVisible();
  await claim.getByLabel('Decision').selectOption('Verified');
  await claim.getByRole('button',{name:/Record decision/}).click();
  await expect(verifier.locator('.list-card',{hasText:`Ada ${label}`})).toHaveCount(0);

  await page.goto('/workspace/profile');
  await expect(page.locator('.education-entry').getByText('Confirmed by your institution.')).toBeVisible();
});
