import {describe,it,expect} from 'vitest';
import {z} from 'zod';
import {failure,fieldMessages} from '../../src/lib/http';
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
describe('field messages',()=>{
  const messages=(schema:z.ZodType,value:unknown)=>fieldMessages(schema.safeParse(value).error!);
  it('turns length, number and format errors into plain language per field',()=>expect(messages(z.object({reason:z.string().min(10),note:z.string().max(5),score:z.number().max(100),org:z.uuid(),at:z.iso.datetime(),day:z.iso.date(),kind:z.enum(['a','b'])}),{reason:'ok',note:'too long',score:150,org:'x',at:'2027-01-01',day:'x',kind:'c'})).toEqual({reason:'Use at least 10 characters.',note:'Use at most 5 characters.',score:'Enter 100 or less.',org:'Choose an option from the list.',at:'Enter a valid date and time.',day:'Enter a valid date.',kind:'Choose one of the options.'}));
  it('keeps messages written into the schema',()=>expect(messages(z.object({d:z.string()}).refine(()=>false,{message:'End date must follow start date',path:['end_date']}),{d:'x'})).toEqual({end_date:'End date must follow start date'}));
  it('treats a missing value or empty selection as required',()=>expect(messages(z.object({name:z.string().min(1),records:z.array(z.string()).min(1)}),{name:'',records:[]})).toEqual({name:'This field is required.',records:'Select at least one.'}));
  it('sends the messages with a 400 response',async()=>{const body=await failure(z.object({reason:z.string().min(10)}).safeParse({reason:''}).error).json();expect(body.fields).toEqual({reason:'Use at least 10 characters.'})});
});
describe('specific failure messages',()=>{
  const body=async(e:unknown)=>(await failure(e).json()).error as string;
  it('names what a duplicate is',async()=>{expect(await body(Object.assign(new Error('duplicate key value violates unique constraint "applications_opportunity_id_user_id_key"'),{code:'23505'}))).toBe('You have already applied to this opportunity.');expect(await body(Object.assign(new Error('duplicate key value violates unique constraint "one_pending_request"'),{code:'23505'}))).toMatch(/review is already open/)});
  it('explains database workflow refusals',async()=>{expect(await body(Object.assign(new Error('Invalid stage transition'),{code:'P0001'}))).toMatch(/can’t move to that stage/);expect(await body(Object.assign(new Error('Future time and location required'),{code:'P0001'}))).toMatch(/in the future/)});
  it('explains Supabase Auth errors by code',async()=>{const auth=(code:string)=>Object.assign(new Error('auth'),{name:'AuthApiError',code});expect(await body(auth('mfa_verification_failed'))).toMatch(/code is incorrect/);expect(failure(auth('user_already_exists')).status).toBe(409);expect(await body(auth('weak_password'))).toMatch(/stronger password/)});
});
