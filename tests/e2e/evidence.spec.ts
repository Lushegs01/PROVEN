import {test,expect,type Browser,type Page} from '@playwright/test';

// The full evidence journey in a real browser: a student creates a claim with several attachments, a verifier
// reviews them, and the student sees the feedback. It needs the app started against the in-memory Supabase
// stand-in (tests/e2e/support/supabase-standin.mjs); see docs/deployment.md, "Testing evidence uploads".
// The database rules behind each step are tested against PostgreSQL in tests/database/evidence.sql.
const standin=process.env.E2E_SUPABASE_STANDIN;
test.skip(!standin,'Set E2E_SUPABASE_STANDIN to the stand-in URL and start the app against it to run the evidence journey.');

const STUDENT='e1000000-0000-4000-8000-000000000001';
const VERIFIER='e1000000-0000-4000-8000-000000000002';
const ORG='e2000000-0000-4000-8000-000000000001';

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
const pad=(head:number[],size=2048)=>{const b=Buffer.alloc(size);Buffer.from(head).copy(b);return b};
const files={
  photo:{name:'workplace-photo.png',mimeType:'image/png',buffer:pad([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])},
  letter:{name:'completion-letter.pdf',mimeType:'application/pdf',buffer:Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(4000)])},
  audio:{name:'supervisor-note.mp3',mimeType:'audio/mpeg',buffer:pad([0x49,0x44,0x33,4,0,0])},
  disguised:{name:'certificate.pdf',mimeType:'application/pdf',buffer:Buffer.from('<!doctype html><script>alert(1)</script>')},
  executable:{name:'setup.exe',mimeType:'application/x-msdownload',buffer:pad([0x4d,0x5a])},
};
// The verifier picker lists verifiers grouped by organisation; its value carries both ids.
async function chooseVerifier(page:Page){
  const picker=page.locator('label.field',{hasText:'Verifier'}).locator('select');
  await picker.selectOption({label:'Test Verifier'});
  await expect(picker).toHaveValue(`${ORG}|${VERIFIER}`);
}
const noOverflow=(page:Page)=>page.locator('body').evaluate(e=>e.scrollWidth<=window.innerWidth+1);

test('a student attaches evidence, a verifier reviews it, and the student sees the feedback',async({browser,baseURL},testInfo)=>{
  test.setTimeout(120_000);
  const device=testInfo.project.use;const student=await (await signIn(browser,baseURL!,STUDENT,device)).newPage();
  const title=`Software engineering internship (${testInfo.project.name} ${Date.now().toString(36)})`;

  // 1. Create a claim with several attachments, from the Passport's journey section.
  await student.goto('/workspace/journey/new');
  await expect(student.getByRole('heading',{name:'Supporting evidence'})).toBeVisible();
  await student.getByLabel('Record title').fill(title);
  await student.getByLabel('Organisation or team').fill('Test Partner Organisation');
  await student.getByLabel('Start date').fill('2026-01-05');
  await student.getByLabel('End date').fill('2026-06-30');
  await student.getByLabel('What did you do?').fill('Six-month internship on the payments platform team, shipping two internal services.');
  await student.getByLabel('Your personal contribution').fill('Built the reconciliation job and its monitoring dashboard.');
  const chooser=student.waitForEvent('filechooser');await student.getByRole('button',{name:'Choose files'}).click();
  await (await chooser).setFiles([files.photo,files.letter,files.audio,files.disguised,files.executable]);
  const staged=student.getByRole('list',{name:'Selected evidence'});
  await expect(staged.getByText('workplace-photo.png')).toBeVisible();
  await expect(staged.locator('img')).toHaveCount(1);// image thumbnail preview
  await expect(staged.getByText('PDF document · 4 KB')).toBeVisible();
  // A renamed web page and an executable are refused in the browser before anything is uploaded.
  await expect(staged.getByRole('listitem').filter({hasText:'certificate.pdf'})).toContainText('The contents of this file do not match a PDF document');
  await expect(staged.getByRole('listitem').filter({hasText:'setup.exe'})).toContainText('Unsupported file');
  await expect(staged.getByRole('listitem').filter({hasText:'setup.exe'})).toContainText('This file type is not accepted.');
  await expect(staged.getByRole('listitem').filter({hasText:'setup.exe'}).getByLabel(/What does this show/)).toHaveCount(0);
  for(const name of ['certificate.pdf','setup.exe'])await student.getByRole('button',{name:`Remove ${name}`}).click();
  await staged.getByRole('listitem').filter({hasText:'completion-letter.pdf'}).getByLabel(/What does this show/).fill('Completion letter signed by my supervisor.');
  await staged.getByRole('listitem').filter({hasText:'completion-letter.pdf'}).getByLabel('Type of evidence').selectOption('official_document');
  await student.getByRole('button',{name:'Add a link'}).click();
  await student.getByLabel('Link name').fill('Service repository');
  await student.getByLabel('HTTPS address').fill('https://example.com/payments/reconciliation');
  await student.getByRole('button',{name:'Add link',exact:true}).click();
  expect(await noOverflow(student)).toBe(true);
  await student.screenshot({path:`.local/screenshots/evidence-form-${testInfo.project.name}.png`,fullPage:true});
  await student.getByRole('button',{name:'Create record and upload evidence'}).click();

  // 2. The record page lists each attachment as awaiting its security check, never as verified.
  await student.waitForURL(/\/workspace\/journey\/[0-9a-f-]{36}$/,{timeout:30_000});
  const recordId=student.url().split('/').pop()!;
  const attached=student.getByRole('list',{name:'Attached evidence'});
  await expect(attached.getByRole('listitem')).toHaveCount(4);
  await expect(attached.getByText('Awaiting security check')).toHaveCount(3);
  await expect(attached.getByText('Completion letter signed by my supervisor.')).toBeVisible();
  await expect(student.getByText(/\bVerified\b/)).toHaveCount(0);

  // 3. Verification cannot be requested while files await their check.
  await chooseVerifier(student);
  await student.getByRole('button',{name:'Request verification'}).click();
  await expect(student.locator('.form-error[role=alert]')).toContainText('awaiting their security check');

  // 4. Before any request, a verifier cannot open the files.
  const firstFile=(await (await fetch(`${standin}/__control/state`)).json() as {evidence:{id:string;record_id:string;kind:string}[]}).evidence.find(e=>e.record_id===recordId&&e.kind==='file')!;
  const verifierContext=await signIn(browser,baseURL!,VERIFIER,device);
  expect((await verifierContext.request.get(`/api/evidence/${firstFile.id}?mode=preview`,{maxRedirects:0})).status()).toBe(404);

  // 5. The worker's scan passes; files become available and open through a short-lived link.
  await fetch(`${standin}/__control/scan`,{method:'POST',body:JSON.stringify({verdict:'clean',record_id:recordId})});
  await student.reload();
  await expect(attached.getByText('Ready for review')).toHaveCount(4);
  await attached.getByRole('button',{name:'Preview workplace-photo.png'}).click();
  await expect(student.getByRole('dialog')).toBeVisible();
  await student.getByRole('button',{name:'Close preview'}).click();
  const open=await student.request.get(`/api/evidence/${firstFile.id}?mode=download`,{maxRedirects:0});
  expect(open.status()).toBe(303);expect(open.headers()['cache-control']).toContain('no-store');
  expect(open.headers().location).toMatch(/token=read-/);

  // 6. Request verification; four items are snapshotted with the request.
  await chooseVerifier(student);
  await student.getByRole('button',{name:'Request verification'}).click();
  await expect(student.getByText(/4 evidence item\(s\) at request/)).toBeVisible();
  const requestId=(await (await fetch(`${standin}/__control/state`)).json() as {verification_requests:{id:string;record_id:string}[]}).verification_requests.find(v=>v.record_id===recordId)!.id;

  // 7. The assigned verifier inspects the evidence, assesses one item, and asks for more.
  const verifier=await verifierContext.newPage();
  await verifier.goto(`/workspace/console/review/${requestId}`);
  await expect(verifier.getByRole('heading',{name:title})).toBeVisible();
  const reviewed=verifier.getByRole('list',{name:'Attached evidence'});
  await expect(reviewed.getByRole('listitem')).toHaveCount(4);
  await expect(reviewed.getByText('Completion letter signed by my supervisor.')).toBeVisible();
  await expect(reviewed.getByText(/SHA-256/).first()).toBeVisible();
  const letter=reviewed.getByRole('listitem').filter({hasText:'completion-letter.pdf'});
  await letter.getByRole('button',{name:'Record evidence review'}).click();
  await letter.getByLabel(/Assessment of/).selectOption('insufficient');
  await letter.getByLabel('Note for the student').fill('The letter is unsigned. Please attach the signed copy.');
  await letter.getByRole('button',{name:'Save evidence review'}).click();
  await expect(letter.locator('.ev-state',{hasText:'Evidence insufficient'})).toBeVisible();
  await expect(letter.getByText('The letter is unsigned. Please attach the signed copy.')).toBeVisible();
  await verifier.getByRole('combobox',{name:/^Decision/}).selectOption('more_information');
  await verifier.getByLabel('Review method').fill('Compared the letter with the organisation register');
  await verifier.getByLabel('Decision rationale').fill('The internship dates match, but the completion letter needs a signature.');
  await verifier.getByRole('button',{name:'Record decision'}).click();
  await expect(verifier.getByText(/no further decision can be recorded here|More information or additional evidence requested/).first()).toBeVisible();
  expect(await noOverflow(verifier)).toBe(true);
  await verifier.screenshot({path:`.local/screenshots/evidence-review-${testInfo.project.name}.png`,fullPage:true});

  // 8. The student sees the decision and the per-item feedback, and the claim is not verified.
  await student.goto('/workspace/verification');
  const card=student.locator('article').filter({has:student.getByRole('link',{name:title})});
  await expect(card).toContainText('More information or additional evidence requested');
  await expect(card).toContainText('The letter is unsigned. Please attach the signed copy.');
  await expect(card).toContainText('The internship dates match, but the completion letter needs a signature.');
  await expect(card.getByRole('link',{name:/Add evidence or update the claim/})).toBeVisible();
  await student.screenshot({path:`.local/screenshots/evidence-feedback-${testInfo.project.name}.png`,fullPage:true});
  const state=await (await fetch(`${standin}/__control/state`)).json() as {journey_records:{id:string;status:string}[]};
  expect(state.journey_records.find(r=>r.id===recordId)!.status).not.toBe('Verified');
});
