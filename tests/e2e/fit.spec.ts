import {test,expect,type Page} from '@playwright/test';

const ndjson=(events:object[])=>events.map(e=>JSON.stringify(e)).join('\n')+'\n';
const noOverflow=(page:Page)=>page.locator('body').evaluate(e=>e.scrollWidth<=window.innerWidth);
const description='We are hiring a Junior Data Analyst to join our analytics team in Lagos. Must have SQL and Excel. Experience with Python is preferred. Tableau is a plus. You will build dashboards, clean data and present findings to stakeholders across the business every week.';

test('PROVEN Fit is in the workspace navigation on desktop and in the mobile menu',async({page},testInfo)=>{
  await page.goto('/workspace');
  if(testInfo.project.name==='mobile')await page.getByRole('navigation',{name:'Quick navigation'}).getByRole('button',{name:'More'}).click();
  const nav=page.getByRole('navigation',{name:'Workspace'});
  await nav.getByRole('link',{name:'PROVEN Fit'}).click();
  await expect(page).toHaveURL(/\/workspace\/fit$/);
  await expect(page.getByRole('heading',{name:'Find out where you stand.',level:1})).toBeVisible();
  await expect(page.getByRole('navigation',{name:'Workspace'}).getByRole('link',{name:'PROVEN Fit'})).toHaveAttribute('aria-current','page');
  await expect(page.locator('.breadcrumb')).toContainText('PROVEN Fit');
  await expect(page.getByLabel('Paste a job posting link')).toHaveAttribute('placeholder','https://company.com/careers/software-engineer-intern');
  await expect(page.getByRole('button',{name:'Analyse my compatibility'})).toBeVisible();
  await expect(page.getByText('It is not a prediction of interviews or offers',{exact:false}).first()).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  await page.screenshot({path:`.local/screenshots/fit-${testInfo.project.name}.png`,fullPage:true});
});

test('an unconfigured deployment fails honestly instead of inventing a score',async({page})=>{
  await page.goto('/workspace/fit');
  await page.getByLabel('Paste a job posting link').fill('https://jobs.example.com/careers/data-analyst');
  await page.getByRole('button',{name:'Analyse my compatibility'}).click();
  await expect(page.locator('.form-error[role=alert]')).toContainText(/not configured|unavailable/i);
  await expect(page.getByText('Your Compatibility Score')).toHaveCount(0);
  await expect(page.getByLabel('Paste a job posting link')).toHaveValue('https://jobs.example.com/careers/data-analyst');
});

test('the analyse API refuses unauthenticated and cross-origin requests',async({request,baseURL})=>{
  const origin=new URL(baseURL!).origin;
  const cross=await request.post('/api/compatibility/analyze',{data:{url:'https://jobs.example.com/a'},headers:{origin:'https://evil.example'}});
  expect(cross.status()).toBe(403);
  const forged=await request.post('/api/compatibility/analyze',{data:{url:'https://jobs.example.com/a',score:100},headers:{origin}});
  expect(forged.status()).toBe(400);
  const anonymous=await request.post('/api/compatibility/analyze',{data:{url:'https://jobs.example.com/a'},headers:{origin}});
  expect([401,503]).toContain(anonymous.status());
  expect((await request.get('/api/compatibility/history')).status()).not.toBe(200);
  expect((await request.get('/api/compatibility/11111111-1111-4111-8111-111111111111')).status()).not.toBe(200);
});

test('progress shows only stages that really started, then falls back to a pasted description',async({page})=>{
  const bodies:unknown[]=[];
  await page.route('**/api/compatibility/analyze',async route=>{
    const body=route.request().postDataJSON();bodies.push(body);
    if(!body.description)return route.fulfill({status:200,contentType:'application/x-ndjson',body:ndjson([{type:'stage',stage:'validating'},{type:'stage',stage:'retrieving'},{type:'retrieval_failed',reason:'login_required',message:'This job board requires signing in to view the posting.',url:body.url}])});
    return route.fulfill({status:200,contentType:'application/x-ndjson',body:ndjson([{type:'stage',stage:'validating'},{type:'stage',stage:'extracting'},{type:'error',code:'ai_unavailable',message:'The analysis service is unavailable right now. Your link is kept; please try again shortly.'}])});
  });
  await page.goto('/workspace/fit');
  await page.getByLabel('Paste a job posting link').fill('https://www.linkedin.com/jobs/view/123');
  await page.getByRole('button',{name:'Analyse my compatibility'}).click();
  const alert=page.locator('.form-error[role=alert]').first();
  await expect(alert).toContainText('PROVEN could not access the job description.');
  await expect(alert).toContainText('requires signing in');
  const progress=page.getByRole('list',{name:'Analysis progress'});
  await expect(progress).toContainText('Retrieving job posting');
  await expect(progress).not.toContainText('Analysing your PROVEN Passport');
  const box=page.getByLabel('Job description');
  await expect(box).toBeFocused();
  await box.fill(description);
  await page.getByLabel('Job title').fill('Junior Data Analyst');
  await page.getByRole('button',{name:'Analyse my compatibility'}).click();
  await expect(page.getByText('The analysis service is unavailable right now.')).toBeVisible();
  await expect(page.getByLabel('Job description')).toHaveValue(description);
  expect(bodies[1]).toMatchObject({url:'https://www.linkedin.com/jobs/view/123',description,title:'Junior Data Analyst'});
  expect(await noOverflow(page)).toBe(true);
});

test('a finished analysis opens its saved report',async({page})=>{
  await page.route('**/api/compatibility/analyze',route=>route.fulfill({status:200,contentType:'application/x-ndjson',body:ndjson(['validating','retrieving','extracting','passport','evaluating','saving'].map(stage=>({type:'stage',stage})).concat([{type:'complete',id:'11111111-1111-4111-8111-111111111111',status:'completed'} as never]))}));
  await page.goto('/workspace/fit');
  await page.getByLabel('Paste a job posting link').fill('https://jobs.example.com/careers/data-analyst');
  await page.getByRole('button',{name:'Analyse my compatibility'}).click();
  await expect(page).toHaveURL(/\/workspace\/fit\/11111111-1111-4111-8111-111111111111$/);
});
