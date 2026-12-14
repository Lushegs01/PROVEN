import {describe,expect,it} from 'vitest';
import {signatureMatches,SIGNATURE_BYTES} from '../../../src/lib/evidence/signature.js';

const bytes=(...parts:(number[]|string)[])=>{const out:number[]=[];for(const p of parts)out.push(...(typeof p==='string'?[...p].map(c=>c.charCodeAt(0)):p));while(out.length<32)out.push(0);return new Uint8Array(out)};
const ftyp=(brand:string)=>bytes([0,0,0,0x20],'ftyp',brand,[0,0,0,0]);

const samples:Record<string,Uint8Array>={
  'application/pdf':bytes('%PDF-1.7\n'),
  'image/png':bytes([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),
  'image/jpeg':bytes([0xff,0xd8,0xff,0xe0]),
  'image/webp':bytes('RIFF',[0x10,0,0,0],'WEBPVP8 '),
  'image/heic':ftyp('heic'),
  'video/mp4':ftyp('isom'),
  'audio/mp4':ftyp('M4A '),
  'video/quicktime':ftyp('qt  '),
  'video/webm':bytes([0x1a,0x45,0xdf,0xa3]),
  'audio/webm':bytes([0x1a,0x45,0xdf,0xa3]),
  'audio/mpeg':bytes('ID3',[4,0,0]),
  'audio/wav':bytes('RIFF',[0x10,0,0,0],'WAVEfmt '),
};

describe('evidence file signatures',()=>{
  for(const [mime,sample] of Object.entries(samples))it(`accepts a real ${mime} header`,()=>expect(signatureMatches(mime,sample)).toBe(true));

  it('rejects a renamed HTML page declared as PDF or image',()=>{
    const html=bytes('<!doctype html><script>alert(1)</script>');
    for(const mime of Object.keys(samples))expect(signatureMatches(mime,html)).toBe(false);
  });
  it('rejects a Windows executable whatever type is declared',()=>{
    const exe=bytes('MZ',[0x90,0,3,0]);
    for(const mime of Object.keys(samples))expect(signatureMatches(mime,exe)).toBe(false);
  });
  it('rejects a ZIP archive declared as a document',()=>expect(signatureMatches('application/pdf',bytes('PK',[3,4]))).toBe(false));
  it('distinguishes WebP from WAV inside RIFF',()=>{
    expect(signatureMatches('image/webp',samples['audio/wav'])).toBe(false);
    expect(signatureMatches('audio/wav',samples['image/webp'])).toBe(false);
  });
  it('does not accept HEIC as MP4 or MP4 as HEIC',()=>{
    expect(signatureMatches('video/mp4',samples['image/heic'])).toBe(false);
    expect(signatureMatches('image/heic',samples['video/mp4'])).toBe(false);
  });
  it('does not accept a QuickTime brand as MP4',()=>expect(signatureMatches('video/mp4',samples['video/quicktime'])).toBe(false));
  it('accepts a legacy QuickTime file that starts with a moov atom',()=>expect(signatureMatches('video/quicktime',bytes([0,0,0,8],'moov'))).toBe(true));
  it('accepts an MP3 with no ID3 tag (frame sync)',()=>expect(signatureMatches('audio/mpeg',bytes([0xff,0xfb,0x90,0x64]))).toBe(true));
  it('accepts a PDF header after leading junk within the first kilobyte',()=>{
    const b=new Uint8Array(SIGNATURE_BYTES);b.set([...'%PDF-1.4'].map(c=>c.charCodeAt(0)),500);expect(signatureMatches('application/pdf',b)).toBe(true);
  });
  it('rejects a PDF header beyond the first kilobyte',()=>{
    const b=new Uint8Array(2048);b.set([...'%PDF-1.4'].map(c=>c.charCodeAt(0)),1500);expect(signatureMatches('application/pdf',b)).toBe(false);
  });
  it('rejects unlisted types, empty and tiny inputs, and non-byte input',()=>{
    expect(signatureMatches('text/html',samples['application/pdf'])).toBe(false);
    expect(signatureMatches('application/zip',bytes('PK',[3,4]))).toBe(false);
    expect(signatureMatches('application/pdf',new Uint8Array(0))).toBe(false);
    expect(signatureMatches('image/jpeg',new Uint8Array([0xff,0xd8]))).toBe(false);
    expect(signatureMatches('application/pdf','%PDF-1.7' as unknown as Uint8Array)).toBe(false);
  });
});
