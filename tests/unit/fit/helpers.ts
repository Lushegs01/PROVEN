import http from 'node:http';
import type {AddressInfo} from 'node:net';
import type {FetcherOptions} from '../../../src/lib/fit/fetcher';

/** A local HTTP fixture server. Tests map fake public host names to it through an injected resolver. */
export async function fixtureServer(handler:http.RequestListener){
  const server=http.createServer(handler);
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',()=>r()));
  const port=(server.address() as AddressInfo).port;
  const hosts:Record<string,string>={'jobs.fixture-site.com':'127.0.0.1','other.fixture-site.com':'127.0.0.1','rebind.fixture-site.com':'169.254.169.254','mixed.fixture-site.com':'127.0.0.1'};
  // Loopback stands in for "the public internet" only for this fixture; every other address keeps the real policy.
  const options:FetcherOptions={
    allowedPorts:[port,80,443],
    resolve:async host=>{if(host==='mixed.fixture-site.com')return [{address:'127.0.0.1',family:4},{address:'10.0.0.5',family:4}];const a=hosts[host];if(!a)throw new Error('ENOTFOUND');return [{address:a,family:4}]},
    addressAllowed:a=>a==='127.0.0.1',
    timeoutMs:2000,
  };
  return {port,base:`http://jobs.fixture-site.com:${port}`,options,close:()=>new Promise<void>(r=>{server.closeAllConnections?.();server.close(()=>r())})};
}

export const jobHtml=(body:string,head='')=>`<!doctype html><html><head><title>Graduate Software Engineer | Acme</title>${head}</head><body>${body}</body></html>`;
export const longDescription=`About the role
You will build and maintain web applications used by thousands of farmers across Nigeria.

Requirements
• Must have strong experience with TypeScript and React.
• 2+ years of professional software development experience.
• Bachelor's degree in Computer Science or a related field.
• Experience with PostgreSQL is preferred.
• Familiarity with Docker is a nice to have.
• You must be eligible to work in Nigeria.

Responsibilities
• Ship features end to end with the product team.
• Review code and mentor interns.`;
