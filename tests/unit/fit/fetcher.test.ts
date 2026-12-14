import {describe,it,expect,afterAll,beforeAll} from 'vitest';
import zlib from 'node:zlib';
import {safeFetch,FetchError} from '../../../src/lib/fit/fetcher';
import {fixtureServer,jobHtml} from './helpers';

let fx:Awaited<ReturnType<typeof fixtureServer>>;
beforeAll(async()=>{
  fx=await fixtureServer((req,res)=>{
    const u=new URL(req.url!,'http://x');
    switch(u.pathname){
      case '/job':res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(jobHtml('<main><h1>Engineer</h1><p>Hello</p></main>'));
      case '/gzip':res.writeHead(200,{'Content-Type':'text/html','Content-Encoding':'gzip'});return res.end(zlib.gzipSync(jobHtml('<p>compressed page</p>')));
      case '/bomb':res.writeHead(200,{'Content-Type':'text/html','Content-Encoding':'gzip'});return res.end(zlib.gzipSync(Buffer.alloc(20*1024*1024,32)));
      case '/huge':res.writeHead(200,{'Content-Type':'text/html'});return res.end('x'.repeat(3*1024*1024));
      case '/image':res.writeHead(200,{'Content-Type':'image/png'});return res.end(Buffer.from([137,80,78,71]));
      case '/hang':return; // never responds
      case '/missing':res.writeHead(404,{'Content-Type':'text/html'});return res.end('nope');
      case '/to-job':res.writeHead(302,{Location:'/job'});return res.end();
      case '/to-private':res.writeHead(302,{Location:'http://10.0.0.1/admin'});return res.end();
      case '/to-metadata':res.writeHead(301,{Location:'http://169.254.169.254/latest/meta-data/'});return res.end();
      case '/to-rebind':res.writeHead(302,{Location:`http://rebind.fixture-site.com:${fx.port}/`});return res.end();
      case '/to-localhost':res.writeHead(302,{Location:'http://localhost/'});return res.end();
      case '/to-file':res.writeHead(302,{Location:'file:///etc/passwd'});return res.end();
      case '/loop':res.writeHead(302,{Location:'/loop'});return res.end();
      default:res.writeHead(404);res.end();
    }
  });
});
afterAll(()=>fx.close());
const fails=async(p:Promise<unknown>)=>{try{await p;return 'ok'}catch(e){return e instanceof FetchError?e.reason:String(e)}};

describe('JobPostingFetcher',()=>{
  it('retrieves a public HTML page and follows a safe redirect',async()=>{
    const doc=await safeFetch(`${fx.base}/to-job`,fx.options);
    expect(doc.status).toBe(200);expect(doc.body).toContain('Engineer');expect(doc.redirects).toHaveLength(1);
  });
  it('decodes compressed responses',async()=>{expect((await safeFetch(`${fx.base}/gzip`,fx.options)).body).toContain('compressed page')});
  it('refuses redirects to private, metadata, localhost and non-http destinations',async()=>{
    for(const p of ['/to-private','/to-metadata','/to-localhost','/to-file'])expect(await fails(safeFetch(`${fx.base}${p}`,fx.options)),p).toBe('unsafe_destination');
  });
  it('refuses a redirect to a host name that resolves to an internal address (DNS rebinding)',async()=>{expect(await fails(safeFetch(`${fx.base}/to-rebind`,fx.options))).toBe('unsafe_destination')});
  it('refuses a host whose DNS answers mix public and private addresses',async()=>{expect(await fails(safeFetch(`http://mixed.fixture-site.com:${fx.port}/job`,fx.options))).toBe('unsafe_destination')});
  it('with the production address policy, refuses a host resolving to loopback',async()=>{expect(await fails(safeFetch(`${fx.base}/job`,{...fx.options,addressAllowed:undefined}))).toBe('unsafe_destination')});
  it('limits response size, including decompression bombs',async()=>{
    expect(await fails(safeFetch(`${fx.base}/huge`,{...fx.options,maxBytes:1024*1024}))).toBe('too_large');
    expect(await fails(safeFetch(`${fx.base}/bomb`,fx.options))).toBe('too_large');
  });
  it('rejects non-page content types',async()=>{expect(await fails(safeFetch(`${fx.base}/image`,fx.options))).toBe('unsupported_content')});
  it('times out',async()=>{expect(await fails(safeFetch(`${fx.base}/hang`,{...fx.options,timeoutMs:300}))).toBe('timeout')});
  it('stops redirect loops',async()=>{expect(await fails(safeFetch(`${fx.base}/loop`,fx.options))).toBe('too_many_redirects')});
  it('reports HTTP errors with their status',async()=>{try{await safeFetch(`${fx.base}/missing`,fx.options);expect.unreachable()}catch(e){expect((e as FetchError).status).toBe(404)}});
});
