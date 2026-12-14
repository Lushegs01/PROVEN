import {describe,it,expect} from 'vitest';
import {validateJobUrl,normalizeJobUrl,isPublicAddress,UnsafeUrlError} from '../../../src/lib/fit/url';

const reason=(u:string)=>{try{validateJobUrl(u);return 'ok'}catch(e){return e instanceof UnsafeUrlError?e.reason:'other'}};

describe('JobUrlValidator',()=>{
  it('accepts public http and https job links',()=>{
    expect(reason('https://boards.greenhouse.io/acme/jobs/123')).toBe('ok');
    expect(reason('http://careers.example.org/jobs/9')).toBe('ok');
  });
  it('rejects malformed input, unsupported protocols and embedded credentials',()=>{
    expect(reason('not a url')).toBe('invalid');
    expect(reason('https://exa mple.com')).toBe('invalid');
    expect(reason('ftp://example.com/job')).toBe('protocol');
    expect(reason('javascript:alert(1)')).toBe('protocol');
    expect(reason('file:///etc/passwd')).toBe('protocol');
    expect(reason('https://user:pass@example.com/job')).toBe('credentials');
    expect(reason('https://example.com/'+'a'.repeat(2100))).toBe('length');
  });
  it('rejects localhost, internal names and non-standard ports',()=>{
    for(const u of ['http://localhost/','http://LOCALHOST:80/','http://app.localhost/','http://printer.local/','http://metadata.google.internal/','http://intranet/','http://db.corp/'])expect(reason(u),u).toBe('hostname');
    expect(reason('https://example.com:8443/job')).toBe('port');
    expect(reason('http://example.com:6379/')).toBe('port');
  });
  it('rejects private, loopback, link-local and metadata addresses in every notation',()=>{
    for(const u of ['http://127.0.0.1/','http://10.1.2.3/','http://172.16.0.1/','http://192.168.1.1/','http://169.254.169.254/latest/meta-data','http://100.64.0.1/','http://0.0.0.0/','http://2130706433/','http://0x7f.0.0.1/','http://017700000001/','http://[::1]/','http://[::ffff:127.0.0.1]/','http://[::ffff:a9fe:a9fe]/','http://[fd00::1]/','http://[fe80::1]/','http://[64:ff9b::a00:1]/'])expect(reason(u),u).toBe('private_address');
  });
  it('classifies addresses',()=>{
    expect(isPublicAddress('8.8.8.8')).toBe(true);
    expect(isPublicAddress('2606:4700:4700::1111')).toBe(true);
    expect(isPublicAddress('::ffff:8.8.8.8')).toBe(true);
    expect(isPublicAddress('192.168.0.10')).toBe(false);
    expect(isPublicAddress('fc00::1')).toBe(false);
    expect(isPublicAddress('not-an-ip')).toBe(false);
  });
  it('normalises tracking parameters, fragments and host case without changing the posting',()=>{
    expect(normalizeJobUrl(new URL('https://Jobs.Example.com/roles/42/?utm_source=x&gh_jid=7&fbclid=y#apply'))).toBe('https://jobs.example.com/roles/42?gh_jid=7');
  });
});
