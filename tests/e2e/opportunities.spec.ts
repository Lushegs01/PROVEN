import {test,expect,type Browser,type Page} from '@playwright/test';

// The opportunities journey in a real browser: a candidate finds, saves and applies to a posting with a required
// document; a recruiter sees the application and its document, edits the posting and saves a new draft.
// Needs the app started against the in-memory Supabase stand-in (tests/e2e/support/supabase-standin.mjs); see
// docs/deployment.md. The database rules behind each step are tested in tests/database/opportunities.sql.
const standin=process.env.E2E_SUPABASE_STANDIN;
test.skip(!standin,'Set E2E_SUPABASE_STANDIN to the stand-in URL and start the app against it to run the opportunities journey.');

const RECRUITER='e1000000-0000-4000-8000-000000000003';

async function signIn(browser:Browser,baseURL:string,uid:string,options:object){
  const b64=(s:string)=>Buffer.from(s).toString('base64url');const exp=Math.floor(Date.now()/1000)+3600;
  const jwt=[b64('{"alg":"HS256"}'),b64(JSON.stringify({sub:uid,exp,role:'authenticated'})),'signature'].join('.');
  const session={access_token:jwt,refresh_token:'refresh',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:uid,aud:'authenticated',role:'authenticated'}};
  const context=await browser.newContext(options);const host=new URL(baseURL).hostname;
  // The phone install prompt would cover the bottom of forms; this journey is not about it.
  await context.addInitScript(()=>localStorage.setItem('proven-install-dismissed',String(Date.now())));
  await context.addCookies([{name:`sb-${new URL(standin!).hostname.split('.')[0]}-auth-token`,value:'base64-'+b64(JSON.stringify(session)),domain:host,path:'/'}]);
  return context;
}
const noOverflow=(page:Page)=>page.locator('body').evaluate(e=>e.scrollWidth<=window.innerWidth+1);

test('a candidate saves and applies with a required document; the recruiter reviews it and manages postings',async({browser,baseURL},testInfo)=>{
  test.setTimeout(120_000);
  const label=`${testInfo.project.name}-${Date.now().toString(36)}`;
  const seed=await (await fetch(`${standin}/__control/seed-opportunity`,{method:'POST',body:JSON.stringify({label})})).json() as {candidate:string;opportunity:string};
  const title=`Operations analyst ${label}`;
  const device=testInfo.project.use;
  const candidate=await (await signIn(browser,baseURL!,seed.candidate,device)).newPage();

  // 1. The listing shows open postings of verified organisations, soonest deadline first, with who posted them.
  await candidate.goto('/workspace/opportunities');
  await expect(candidate.getByRole('heading',{name:'Opportunities',level:1})).toBeVisible();
  const card=candidate.locator('article.opportunity-card',{hasText:title});
  await expect(card).toBeVisible();
  await expect(card.getByText('Test Employer')).toBeVisible();
  await expect(card.getByText(/Closes .* WAT · 1 day left/)).toBeVisible();
  await expect(candidate.getByText('Paused listing')).toHaveCount(0);
  expect(await noOverflow(candidate)).toBe(true);

  // 2. Filters narrow the list and are kept in the address.
  await candidate.getByLabel('Type').selectOption('SIWES');
  await candidate.getByRole('button',{name:'Search'}).click();
  await expect(candidate).toHaveURL(/type=SIWES/);
  await expect(candidate.locator('article.opportunity-card')).toHaveCount(1);
  await expect(candidate.getByRole('link',{name:'Field engineering placement'})).toBeVisible();
  await candidate.goto(`/workspace/opportunities?q=${encodeURIComponent(label)}`);
  await expect(candidate.locator('article.opportunity-card')).toHaveCount(1);

  // 3. An alert for this search, then save the posting.
  await candidate.getByRole('button',{name:'Alert me about this search'}).click();
  await expect(candidate.getByRole('list',{name:'Your alerts'}).getByText(`“${label}”`)).toBeVisible();
  await expect(candidate.getByRole('button',{name:/Alert me about/})).toHaveCount(0);
  await card.getByRole('button',{name:'Save'}).click();
  await expect(card.getByRole('button',{name:'Saved'})).toHaveAttribute('aria-pressed','true');
  await candidate.goto('/workspace/opportunities?saved=1');
  await expect(candidate.locator('article.opportunity-card')).toHaveCount(1);
  await expect(candidate.getByText('Saved opportunities get one reminder 48 hours before they close.')).toBeVisible();

  // 4. The posting in full, and the application with its required document and the eligibility declaration.
  await candidate.getByRole('link',{name:title}).click();
  await expect(candidate.getByRole('heading',{name:title,level:1})).toBeVisible();
  await expect(candidate.getByText('Clean delivery data and build weekly dashboards.')).toBeVisible();
  await expect(candidate.locator('.facts')).toContainText('Undergraduate');
  await expect(candidate.locator('.document-list')).toContainText('CV');
  expect(await noOverflow(candidate)).toBe(true);
  await candidate.getByLabel('Why this opportunity?').fill('I built a delivery dashboard and want to do this every day.');
  await candidate.locator('select[name="doc_0"]').selectOption({label:'Final-year CV.pdf'});
  const submit=candidate.getByRole('button',{name:'Submit application'});
  await submit.click();
  await expect(candidate.getByText('Saved successfully.')).toHaveCount(0);
  expect(await candidate.getByLabel(/I confirm that I meet the published eligibility/).evaluate((e:HTMLInputElement)=>e.validity.valueMissing)).toBe(true);
  await candidate.getByLabel(/I confirm that I meet the published eligibility/).check();
  await submit.click();
  await expect(candidate.getByRole('heading',{name:'You applied'})).toBeVisible();
  await expect(candidate.getByText('CV: Final-year CV.pdf')).toBeVisible();
  await candidate.goto('/workspace/applications');
  await expect(candidate.getByText('Documents provided: CV (Final-year CV.pdf)')).toBeVisible();

  // 5. A suspended organisation's posting is not reachable.
  // (The workspace streams behind a loading screen, so the not-found page arrives with status 200.)
  await candidate.goto('/workspace/opportunities/e5000000-0000-4000-8000-000000000003');
  await expect(candidate.getByRole('heading',{name:/This page isn’t/})).toBeVisible();
  await expect(candidate.getByText('Paused listing')).toHaveCount(0);

  // 6. The recruiter sees the application and opens the document's record.
  const recruiter=await (await signIn(browser,baseURL!,RECRUITER,device)).newPage();
  await recruiter.goto('/workspace/employer');
  const mine=recruiter.locator('article.list-card',{hasText:title}).filter({has:recruiter.getByRole('link',{name:'Edit'})});
  await expect(mine).toContainText('1 application');
  await recruiter.getByRole('link',{name:/Open application and 1 document/}).first().click();
  await expect(recruiter.getByRole('heading',{name:`Candidate ${label}`,level:1})).toBeVisible();
  await expect(recruiter.getByText('I built a delivery dashboard and want to do this every day.')).toBeVisible();
  await expect(recruiter.getByText(/confirmed they meet the published eligibility/)).toBeVisible();
  await expect(recruiter.locator('.document-list')).toContainText('CV: Final-year CV.pdf');
  await expect(recruiter.getByRole('heading',{name:'Delivery data dashboard'})).toBeVisible();
  expect(await noOverflow(recruiter)).toBe(true);

  // 7. Editing: the documents are fixed now that someone applied; other details can change.
  await recruiter.goto(`/workspace/employer/opportunities/${seed.opportunity}`);
  await expect(recruiter.getByText('People have applied, so the required documents are fixed.')).toBeVisible();
  await recruiter.getByLabel('Title').fill(`${title} (updated)`);
  await recruiter.getByRole('button',{name:'Save changes'}).click();
  await expect(recruiter.getByText('Saved successfully.')).toBeVisible();
  await recruiter.goto(`/workspace/opportunities/${seed.opportunity}`);
  await expect(recruiter.getByRole('heading',{name:`${title} (updated)`,level:1})).toBeVisible();
  await expect(recruiter.getByText('You manage this opportunity.')).toBeVisible();

  // 8. A new posting saved as a draft is the recruiter's alone.
  await recruiter.goto('/workspace/employer');
  const form=recruiter.locator('form',{has:recruiter.getByRole('heading',{name:'Create an opportunity'})});
  const draft=`Draft role ${label}`;
  await form.getByLabel('Title').fill(draft);
  await form.getByLabel('Description').fill('A draft opportunity created by the browser test.');
  await form.getByLabel('Eligibility').fill('Anyone studying statistics.');
  await form.getByLabel('Location').fill('Abuja');
  await form.getByLabel('Compensation').fill('Not disclosed');
  await form.getByLabel('Required documents').fill('CV\nTranscript\ncv');
  await form.getByLabel('Status').selectOption('draft');
  await form.getByRole('button',{name:'Save opportunity'}).click();
  await expect(form.getByText('Saved successfully.')).toBeVisible();
  await expect(recruiter.locator('article.list-card',{hasText:draft})).toContainText('Draft');
  const state=await (await fetch(`${standin}/__control/state`)).json() as {opportunities:{title:string;status:string;documents:string[]}[]};
  expect(state.opportunities.find(o=>o.title===draft)).toMatchObject({status:'draft',documents:['CV','Transcript']});
  await candidate.goto(`/workspace/opportunities?q=${encodeURIComponent('Draft role')}`);
  await expect(candidate.getByText(draft)).toHaveCount(0);
});

test('listings from other sites are labelled, filterable and open the original site',async({browser,baseURL},testInfo)=>{
  const seed=await (await fetch(`${standin}/__control/seed-opportunity`,{method:'POST',body:JSON.stringify({label:`outside-${testInfo.project.name}-${Date.now().toString(36)}`})})).json() as {candidate:string};
  const page=await (await signIn(browser,baseURL!,seed.candidate,testInfo.project.use)).newPage();
  await page.goto('/workspace/opportunities');
  // The PROVEN view previews the newest outside listings and links to the full view.
  const preview=page.getByRole('region',{name:'From other sites'});
  await expect(preview.getByRole('link',{name:/Mechanical engineering intern/})).toBeVisible();
  await expect(page.getByRole('link',{name:'On PROVEN'})).toHaveAttribute('aria-current','page');
  await page.getByRole('link',{name:'From other sites',exact:true}).click();
  await expect(page).toHaveURL(/source=external/);
  await expect(page.getByRole('note')).toContainText('PROVEN has not verified these employers');
  const listing=page.getByRole('link',{name:/Mechanical engineering intern/});
  await expect(listing).toHaveAttribute('href','https://ng.jooble.org/jdp/1001');
  await expect(listing).toHaveAttribute('target','_blank');
  await expect(listing).toHaveAttribute('rel',/noopener/);
  await expect(page.getByText('via Jooble').first()).toBeVisible();
  // Filters that apply to outside listings; discipline, level and saved are not offered.
  await expect(page.getByLabel('Discipline')).toHaveCount(0);
  await page.getByLabel('Type').selectOption('Graduate trainee');
  await page.getByRole('button',{name:'Search'}).click();
  await expect(page).toHaveURL(/source=external.*type=Graduate/);
  await expect(page.getByRole('link',{name:/Graduate trainee, finance/})).toBeVisible();
  await expect(page.getByRole('link',{name:/Mechanical engineering intern/})).toHaveCount(0);
  expect(await noOverflow(page)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('outside-listings.png'),fullPage:true});
});

