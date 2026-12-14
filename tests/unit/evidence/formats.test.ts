import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {ACCEPT_ATTRIBUTE,EVIDENCE_FORMATS,detectFormat,evidenceState,formatBytes,formatFor,STATE_TEXT,suggestedCategory,EVIDENCE_CATEGORIES} from '../../../src/lib/evidence/formats';

const migration=readFileSync('supabase/migrations/0010_evidence_attachments.sql','utf8');

describe('evidence format registry',()=>{
  it('matches the evidence_formats seed in migration 0010 (type, kind and size)',()=>{
    const seed=migration.match(/insert into public\.evidence_formats\(mime_type,media_kind,max_bytes\) values([\s\S]*?);/)![1];
    const rows=[...seed.matchAll(/\('([^']+)','([^']+)',(\d+)\)/g)].map(m=>({mime:m[1],kind:m[2],max:Number(m[3])}));
    expect(rows.map(r=>r.mime).sort()).toEqual(EVIDENCE_FORMATS.map(f=>f.mime).sort());
    for(const r of rows){const f=formatFor(r.mime)!;expect(f.kind).toBe(r.kind);expect(f.maxBytes).toBe(r.max)}
  });
  it('matches the storage bucket allow-list and never exceeds its size limit',()=>{
    const list=migration.match(/allowed_mime_types=array\[([^\]]+)\]/)![1].match(/'([^']+)'/g)!.map(s=>s.slice(1,-1));
    expect(list.sort()).toEqual(EVIDENCE_FORMATS.map(f=>f.mime).sort());
    const bucketLimit=Number(migration.match(/file_size_limit=(\d+)/)![1]);
    for(const f of EVIDENCE_FORMATS)expect(f.maxBytes).toBeLessThanOrEqual(bucketLimit);
  });
  it('accepts no executable, script, HTML or archive types',()=>{
    for(const t of ['text/html','application/javascript','application/x-msdownload','application/zip','image/svg+xml','application/x-sh','text/plain'])expect(formatFor(t)).toBeUndefined();
    expect(ACCEPT_ATTRIBUTE).not.toMatch(/\.(html?|svg|exe|zip|js)\b/);
  });
});

describe('detectFormat',()=>{
  it('uses the browser type when it is known, including aliases',()=>{
    expect(detectFormat('clip.m4a','audio/x-m4a')?.mime).toBe('audio/mp4');
    expect(detectFormat('photo.jpg','image/pjpeg')?.mime).toBe('image/jpeg');
    expect(detectFormat('voice.webm','audio/webm')?.mime).toBe('audio/webm');
    expect(detectFormat('demo.webm','video/webm')?.mime).toBe('video/webm');
  });
  it('falls back to the extension only when the browser reports nothing useful',()=>{
    expect(detectFormat('IMG_0001.HEIC','')?.mime).toBe('image/heic');
    expect(detectFormat('letter.pdf','application/octet-stream')?.mime).toBe('application/pdf');
  });
  it('refuses an unknown browser type even with an accepted extension',()=>{
    expect(detectFormat('page.pdf','text/html')).toBeUndefined();
    expect(detectFormat('payload.exe','')).toBeUndefined();
    expect(detectFormat('noextension','')).toBeUndefined();
  });
});

describe('evidenceState',()=>{
  const base={kind:'file' as const,upload_status:'uploaded',scan_status:'pending',withdrawn_at:null};
  it('maps each storage and scan state to one user-facing state',()=>{
    expect(evidenceState({...base,upload_status:'pending'})).toBe('uploading');
    expect(evidenceState({...base,upload_status:'failed'})).toBe('upload_failed');
    expect(evidenceState({...base,upload_status:'abandoned'})).toBe('upload_failed');
    expect(evidenceState(base)).toBe('awaiting_scan');
    expect(evidenceState({...base,scan_status:'clean'})).toBe('available');
    expect(evidenceState({...base,scan_status:'quarantined'})).toBe('quarantined');
    expect(evidenceState({...base,scan_status:'rejected'})).toBe('rejected');
    expect(evidenceState({...base,scan_status:'scan_failed'})).toBe('scan_failed');
  });
  it('treats a scan failure as not clean',()=>expect(evidenceState({...base,scan_status:'scan_failed'})).not.toBe('available'));
  it('shows withdrawn evidence as withdrawn whatever its scan state',()=>expect(evidenceState({...base,scan_status:'clean',withdrawn_at:'2026-01-01'})).toBe('withdrawn'));
  it('treats links as available with no file checks',()=>expect(evidenceState({kind:'url',upload_status:'uploaded',scan_status:'not_required',withdrawn_at:null})).toBe('available'));
  it('never describes evidence as verified',()=>{for(const t of Object.values(STATE_TEXT))expect(t.label).not.toMatch(/verif/i);expect(STATE_TEXT.available.help).toMatch(/does not mean the claim is verified/)});
});

describe('helpers',()=>{
  it('formats sizes',()=>{expect(formatBytes(512)).toBe('512 B');expect(formatBytes(2048)).toBe('2 KB');expect(formatBytes(5*1048576)).toBe('5.0 MB');expect(formatBytes(50*1048576)).toBe('50 MB');expect(formatBytes(-1)).toBe('')});
  it('suggests a valid category for every kind',()=>{const keys=EVIDENCE_CATEGORIES.map(([k])=>k) as string[];for(const k of ['image','video','audio','document','link'] as const)expect(keys).toContain(suggestedCategory(k))});
  it('category list matches the database check constraint',()=>{
    const check=migration.match(/category in \(([^)]+)\)/)![1].match(/'([^']+)'/g)!.map(s=>s.slice(1,-1));
    expect(check.sort()).toEqual(EVIDENCE_CATEGORIES.map(([k])=>k).sort());
  });
});
