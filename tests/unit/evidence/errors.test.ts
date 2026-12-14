import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {failure} from '../../../src/lib/http';

// Every message the evidence migration can raise to a client must map to a specific, non-generic response.
const migration=readFileSync('supabase/migrations/0010_evidence_attachments.sql','utf8');
const internal=new Set(['Evidence identity is immutable','Share unavailable or expired']);
const raised=[...new Set([...migration.matchAll(/raise exception '([^']+)'/g)].map(m=>m[1]))].filter(m=>!internal.has(m));

describe('evidence error responses',()=>{
  for(const message of raised)it(`maps "${message}"`,async()=>{
    const response=failure(Object.assign(new Error(message),{code:'P0001'}));
    const body=await response.json() as {error:string};
    expect(body.error).not.toMatch(/The operation could not be completed/);
  });
  it('reports a too-large file as 413 and a refused type as 415',()=>{
    expect(failure(new Error('Evidence file too large')).status).toBe(413);
    expect(failure(new Error('Evidence file type not accepted')).status).toBe(415);
  });
  it('blocks submission while attachments are unfinished with a 409',()=>expect(failure(new Error('Attachments not ready')).status).toBe(409));
  it('refuses unauthorised reviewers with a 403',()=>expect(failure(new Error('Review not authorised')).status).toBe(403));
});
