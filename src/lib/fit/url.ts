import {BlockList,isIP} from 'node:net';

/** JobUrlValidator: decides whether a job posting URL may be retrieved at all, before any network access. */
export class UnsafeUrlError extends Error{constructor(public reason:'invalid'|'protocol'|'credentials'|'port'|'hostname'|'private_address'|'length',message:string){super(message);this.name='UnsafeUrlError'}}

export const MAX_URL_LENGTH=2048;

// Every range that is not ordinary public unicast. A destination resolving to any of these is refused.
const blocked=new BlockList();
for(const [net,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)blocked.addSubnet(net,prefix,'ipv4');
for(const [net,prefix] of [['::',128],['::1',128],['::',96],['100::',64],['2001::',23],['2001:db8::',32],['2002::',16],['fc00::',7],['fe80::',10],['fec0::',10],['ff00::',8]] as const)blocked.addSubnet(net,prefix,'ipv6');

/** Embedded IPv4 in IPv4-mapped (::ffff:a.b.c.d) and NAT64 (64:ff9b::a.b.c.d) addresses, so they are judged as the IPv4 they reach. */
function embeddedIpv4(address:string){
  const lower=address.toLowerCase();
  const m=lower.match(/^(?:::ffff:|64:ff9b::|::ffff:0:)(\d+\.\d+\.\d+\.\d+)$/);if(m)return m[1];
  const hex=lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if(hex){const hi=parseInt(hex[1],16),lo=parseInt(hex[2],16);return [hi>>8,hi&255,lo>>8,lo&255].join('.')}
  return null;
}

/** True only for public unicast addresses. */
export function isPublicAddress(address:string){
  const bare=address.replace(/^\[|\]$/g,'').split('%')[0];
  const family=isIP(bare);if(!family)return false;
  if(family===6){const v4=embeddedIpv4(bare);if(v4)return isPublicAddress(v4);return !blocked.check(bare,'ipv6')}
  return !blocked.check(bare,'ipv4');
}

const internalSuffixes=['.localhost','.local','.internal','.intranet','.lan','.home','.corp','.home.arpa','.localdomain','.test','.invalid','.example','.onion'];
// Cloud metadata names that resolve to link-local addresses inside some providers.
const internalHosts=new Set(['localhost','metadata','metadata.google.internal','instance-data','kubernetes','kubernetes.default']);

export type UrlCheckOptions={allowedPorts?:number[]};

/** Parses and checks a submitted URL. Throws UnsafeUrlError; never touches the network. */
export function validateJobUrl(input:string,options:UrlCheckOptions={}):URL{
  const raw=input.trim();
  if(raw.length>MAX_URL_LENGTH)throw new UnsafeUrlError('length','The link is too long.');
  if(/[\u0000-\u001f\u007f\s]/.test(raw))throw new UnsafeUrlError('invalid','The link contains spaces or control characters.');
  let url:URL;try{url=new URL(raw)}catch{throw new UnsafeUrlError('invalid','Enter a complete link beginning with https://')}
  if(url.protocol!=='https:'&&url.protocol!=='http:')throw new UnsafeUrlError('protocol','Only http and https links can be analysed.');
  if(url.username||url.password)throw new UnsafeUrlError('credentials','Links containing a username or password are not accepted.');
  const port=url.port?Number(url.port):url.protocol==='https:'?443:80;
  if(!(options.allowedPorts??[80,443]).includes(port))throw new UnsafeUrlError('port','Links to non-standard ports are not accepted.');
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(isIP(host.replace(/^\[|\]$/g,''))){if(!isPublicAddress(host))throw new UnsafeUrlError('private_address','Links to private or internal network addresses are not accepted.');return url}
  if(!host.includes('.')||internalHosts.has(host)||internalSuffixes.some(s=>host.endsWith(s)))throw new UnsafeUrlError('hostname','This link points to a local or internal host and cannot be retrieved.');
  if(!/^[a-z0-9.-]+$/.test(host)||host.split('.').some(l=>!l||l.length>63||l.startsWith('-')||l.endsWith('-')))throw new UnsafeUrlError('hostname','The link’s host name is not valid.');
  if(/^[0-9.]+$/.test(host))throw new UnsafeUrlError('hostname','The link’s host name is not valid.');
  return url;
}

// Tracking parameters that never identify a different posting.
const tracking=/^(utm_[a-z]+|gclid|fbclid|msclkid|mc_cid|mc_eid|_hsenc|_hsmi|trk|trackingid|refid|src|source|ref|referrer|lipi)$/i;
/** Canonical form for history grouping and caching: lower-case host, no fragment, no tracking parameters. */
export function normalizeJobUrl(url:URL){
  const n=new URL(url.toString());n.hash='';n.hostname=n.hostname.toLowerCase();
  for(const key of [...n.searchParams.keys()])if(tracking.test(key))n.searchParams.delete(key);
  n.searchParams.sort();
  if(n.pathname.length>1&&n.pathname.endsWith('/'))n.pathname=n.pathname.slice(0,-1);
  return n.toString();
}
