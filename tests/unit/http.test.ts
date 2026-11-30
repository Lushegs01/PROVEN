import {describe,it,expect} from 'vitest';
import {z} from 'zod';
import {failure} from '../../src/lib/http';
const status=(e:unknown)=>failure(e).status;
const dbError=(code:string)=>Object.assign(new Error('db'),{code,details:'',hint:''});
describe('failure status mapping',()=>{
  it('keeps validation, configuration and sign-in statuses',()=>{expect(status(z.string().safeParse(1).error))
    .toBe(400);expect(status(new Error('UNCONFIGURED'))).toBe(503);expect(status(new Error('UNAUTHENTICATED'))).toBe(401)});
  it('rejects a disallowed origin as forbidden',()=>expect(status(new Error('Origin not permitted'))).toBe(403));
  it('maps database permission, missing row and duplicate errors',()=>{expect(status(dbError('42501'))).toBe(403);expect(status(dbError('PGRST116'))).toBe(404);expect(status(dbError('23505'))).toBe(409)});
  it('maps plain PostgREST error objects too',()=>expect(status({code:'PGRST116',message:'no rows',details:'',hint:''})).toBe(404));
  it('reports rate limiting as 429',()=>expect(status(Object.assign(new Error('Rate limit exceeded'),{code:'P0001'}))).toBe(429));
  it('maps missing records thrown by routes to 404',()=>expect(status(new Error('Evidence unavailable'))).toBe(404));
  it('falls back to 400 without leaking the message',async()=>{const response=failure(new Error('secret internal detail'));expect(response.status).toBe(400);expect(JSON.stringify(await response.json())).not.toContain('secret')});
});
