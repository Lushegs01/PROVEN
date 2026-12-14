import {describe,it,expect,afterAll,beforeAll,beforeEach} from 'vitest';
import {extractFromHtml,findJobPostings} from '../../../src/lib/fit/extract';
import {retrieveJobPosting,clearRetrievalCache} from '../../../src/lib/fit/retrieve';
import {parseRobots,robotsAllows,clearRobotsCache} from '../../../src/lib/fit/robots';
import {greenhouse,lever,ashby} from '../../../src/lib/fit/adapters';
import {fixtureServer,jobHtml,longDescription} from './helpers';

const jsonLd=(o:unknown)=>`<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const posting={'@context':'https://schema.org','@type':'JobPosting',title:'Graduate Software Engineer',hiringOrganization:{'@type':'Organization',name:'Acme Agritech'},description:`<p>${longDescription.replace(/\n/g,'<br>')}</p>`,employmentType:'FULL_TIME',datePosted:'2026-11-20',validThrough:'2027-01-15T23:59:00Z',jobLocation:{'@type':'Place',address:{addressLocality:'Lagos',addressCountry:'NG'}},baseSalary:{'@type':'MonetaryAmount',currency:'NGN',value:{'@type':'QuantitativeValue',minValue:400000,maxValue:600000,unitText:'MONTH'}},skills:'TypeScript, React'};

describe('JobContentExtractor',()=>{
  // Next.js App Router: JSON-LD rendered by a component exists only inside the streamed payload.
  const flightPage=(payload:string,body='<div id="shell"></div>')=>{
    const chunks=[payload.slice(0,40),payload.slice(40)]; // split across pushes, as React streams it
    const push=(c:string)=>`<script>self.__next_f.push([1,${JSON.stringify(c).replace(/</g,'\\u003c')}])</script>`;
    return `<!DOCTYPE html><html><head><title>Graduate Software Engineer | Careers</title></head><body>${body}<script>(self.__next_f=self.__next_f||[]).push([0])</script>${chunks.map(push).join('')}</body></html>`;
  };
  it('reads JobPosting JSON-LD streamed in a Next.js payload, as data',()=>{
    const r=extractFromHtml(flightPage(`17:T13b2,${JSON.stringify(posting)}\n18:["$","div",null,{}]`),'https://careers.example.com/jobs/1');
    expect(r.method).toBe('json_ld');
    expect(r.job.title).toBe('Graduate Software Engineer');expect(r.job.organisation).toBe('Acme Agritech');
    expect(r.job.description).toContain('build and maintain web applications');expect(r.job.description).not.toContain('<p>');
  });
  it('ignores streamed JSON that is not a job posting, and flags the page as script-rendered',()=>{
    const r=extractFromHtml(flightPage(`5:{"@context":"https://schema.org","@type":"Organization","name":"x"}\n6:{"@type":"JobPosting","title":"broken"`),'https://careers.example.com/jobs/2');
    expect(r.method).toBe('html');expect(r.job.description).toBe('');expect(r.signals.jsRequired).toBe(true);
  });
  it('extracts schema.org JobPosting JSON-LD, including from @graph',()=>{
    const html=jobHtml('<div>Apply now</div>',jsonLd({'@context':'https://schema.org','@graph':[{'@type':'WebPage'},posting]}));
    const x=extractFromHtml(html,'https://jobs.example.com/1');
    expect(x.method).toBe('json_ld');
    expect(x.job.title).toBe('Graduate Software Engineer');
    expect(x.job.organisation).toBe('Acme Agritech');
    expect(x.job.location).toBe('Lagos, NG');
    expect(x.job.employment_type).toBe('full time');
    expect(x.job.salary).toContain('400000–600000');
    expect(x.job.valid_through.startsWith('2027-01-15')).toBe(true);
    expect(x.job.description).toContain('Must have strong experience with TypeScript and React.');
    expect(x.job.description).not.toContain('<p>');
    expect(x.job.structured.skills).toBe('TypeScript, React');
  });
  it('ignores malformed JSON-LD and falls back to the visible job description without navigation, cookie banners or footers',()=>{
    const body=`<nav><a href="/">Home</a><a href="/jobs">All jobs</a></nav>
      <div class="cookie-banner">We use cookies to improve your experience. Accept all cookies?</div>
      <header class="site-header"><a href="/">Acme</a></header>
      <div class="layout"><div class="job-description"><h1>Graduate Software Engineer</h1>${longDescription.split('\n').map(l=>`<p>${l}</p>`).join('')}</div>
      <aside class="related-jobs"><h2>Similar jobs</h2><a href="/2">Data Analyst</a><a href="/3">Designer</a></aside></div>
      <footer>© Acme. Privacy · Terms · Careers</footer><script>window.track("x")</script>`;
    const x=extractFromHtml(jobHtml(body,'<script type="application/ld+json">{not json</script><meta property="og:site_name" content="Acme">'),'https://acme.example/jobs/1');
    expect(x.method).toBe('html');
    expect(x.job.organisation).toBe('Acme');
    expect(x.job.description).toContain('2+ years of professional software development experience');
    for(const junk of ['cookies','Similar jobs','Privacy','window.track','All jobs'])expect(x.job.description,junk).not.toContain(junk);
  });
  it('flags bot-check pages, login walls and script-only pages',()=>{
    expect(extractFromHtml('<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>','https://x.example').signals.blocked).toBe(true);
    expect(extractFromHtml(jobHtml('<p>Sign in to view this job and thousands more.</p>'),'https://x.example').signals.loginWall).toBe(true);
    expect(extractFromHtml(jobHtml('<div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript>'),'https://x.example').signals.jsRequired).toBe(true);
  });
  it('finds postings nested in arrays and ignores other schema types',()=>{
    expect(findJobPostings([{'@type':'Organization'},{'@type':['Thing','JobPosting'],title:'A'}])).toHaveLength(1);
    expect(findJobPostings({'@type':'Article'})).toHaveLength(0);
  });
});

describe('robots.txt',()=>{
  const groups=parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/jobs\n\nUser-agent: ProvenFitBot\nDisallow: /careers/internal$\n');
  it('uses the product-specific group over *',()=>{expect(robotsAllows(groups,'/private/x')).toBe(true);expect(robotsAllows(groups,'/careers/internal')).toBe(false);expect(robotsAllows(groups,'/careers/internal/1')).toBe(true)});
  it('applies longest-match with Allow winning ties for the * group',()=>{const g=parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/jobs');expect(robotsAllows(g,'/private/jobs/1')).toBe(true);expect(robotsAllows(g,'/private/x')).toBe(false);expect(robotsAllows(g,'/jobs')).toBe(true)});
});

describe('Provider adapters',()=>{
  it('recognise only exact Greenhouse, Lever and Ashby posting URLs',()=>{
    expect(greenhouse.match(new URL('https://boards.greenhouse.io/acme/jobs/4012345'))?.api).toBe('https://boards-api.greenhouse.io/v1/boards/acme/jobs/4012345');
    expect(greenhouse.match(new URL('https://boards.greenhouse.io/acme'))).toBeNull();
    expect(greenhouse.match(new URL('https://evil.example/acme/jobs/1'))).toBeNull();
    expect(lever.match(new URL('https://jobs.lever.co/acme/0f1b5c6e-1111-4a2b-9c3d-123456789abc'))?.api).toBe('https://api.lever.co/v0/postings/acme/0f1b5c6e-1111-4a2b-9c3d-123456789abc');
    expect(ashby.match(new URL('https://jobs.ashbyhq.com/acme/0f1b5c6e-1111-4a2b-9c3d-123456789abc'))?.jobId).toBe('0f1b5c6e-1111-4a2b-9c3d-123456789abc');
  });
  it('parse provider JSON into a job',()=>{
    const g=greenhouse.parse(JSON.stringify({title:'Intern',company_name:'Acme',location:{name:'Remote'},content:'&lt;p&gt;Build things with &lt;strong&gt;React&lt;/strong&gt;&lt;/p&gt;',first_published:'2026-10-01T00:00:00Z'}))!;
    expect(g.description).toBe('Build things with React');expect(g.location).toBe('Remote');
    const l=lever.parse(JSON.stringify({text:'Data Intern',descriptionPlain:'Join us.',lists:[{text:'Requirements',content:'<li>SQL</li><li>Python</li>'}],categories:{location:'Lagos',commitment:'Internship'},workplaceType:'hybrid'}))!;
    expect(l.description).toContain('• SQL');expect(l.work_arrangement).toBe('Hybrid');
    const a=ashby.parse(JSON.stringify({jobs:[{id:'x',title:'Other'},{id:'y',title:'Designer',descriptionPlain:'Figma',employmentType:'FullTime',isRemote:true}]}),'y')!;
    expect(a.title).toBe('Designer');expect(a.work_arrangement).toBe('Remote');expect(a.employment_type).toBe('full time');
    expect(lever.parse(JSON.stringify({unexpected:true}))).toBeNull();
  });
});

let fx:Awaited<ReturnType<typeof fixtureServer>>;
beforeAll(async()=>{
  fx=await fixtureServer((req,res)=>{
    const u=new URL(req.url!,'http://x');
    if(u.pathname==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('User-agent: *\nDisallow: /no-bots\n')}
    const html=(s:number,b:string)=>{res.writeHead(s,{'Content-Type':'text/html'});res.end(b)};
    switch(u.pathname){
      case '/structured':return html(200,jobHtml('<p>Apply</p>',jsonLd(posting)));
      case '/plain':return html(200,jobHtml(`<main>${longDescription.split('\n').map(l=>`<p>${l}</p>`).join('')}</main>`));
      case '/no-bots':return html(200,jobHtml(`<main>${longDescription}</main>`));
      case '/blocked':return html(403,'<html><head><title>Access denied</title></head></html>');
      case '/captcha':return html(200,'<html><head><title>Attention Required! | Cloudflare</title></head><body>Please complete the security check</body></html>');
      case '/spa':return html(200,'<html><body><div id="root"></div><script src="/app.js"></script><noscript>You need to enable JavaScript to run this app.</noscript></body></html>');
      case '/empty':return html(200,jobHtml('<p>Welcome to our careers site.</p>'));
      case '/gone':return html(410,'gone');
      default:return html(404,'');
    }
  });
});
afterAll(()=>fx.close());
beforeEach(()=>{clearRetrievalCache();clearRobotsCache()});

describe('retrieveJobPosting',()=>{
  const get=(p:string)=>retrieveJobPosting(`${fx.base}${p}`,fx.options);
  it('retrieves a posting with JSON-LD',async()=>{const r=await get('/structured');expect(r.ok&&r.method).toBe('json_ld');if(r.ok)expect(r.job.organisation).toBe('Acme Agritech')});
  it('retrieves a posting from visible HTML',async()=>{const r=await get('/plain');expect(r.ok&&r.method).toBe('html')});
  it('honours robots.txt',async()=>{const r=await get('/no-bots');expect(!r.ok&&r.reason).toBe('robots_disallowed')});
  it('reports blocked recruitment platforms, CAPTCHAs, script-only pages, empty pages and removed postings honestly',async()=>{
    for(const [p,reason] of [['/blocked','blocked'],['/captcha','blocked'],['/spa','js_required'],['/empty','no_job_content'],['/gone','not_found']])expect(await get(p).then(r=>!r.ok&&r.reason),p).toBe(reason);
  });
  it('refuses unsafe links before any network access',async()=>{
    expect(await retrieveJobPosting('http://169.254.169.254/latest/meta-data').then(r=>!r.ok&&r.reason)).toBe('unsafe_destination');
    expect(await retrieveJobPosting('nonsense').then(r=>!r.ok&&r.reason)).toBe('invalid_url');
  });
  it('caches successful retrievals by normalised URL',async()=>{const a=await get('/structured?utm_source=x');const b=await get('/structured');expect(a.ok&&b.ok&&a.retrievedAt===b.retrievedAt).toBe(true)});
});
