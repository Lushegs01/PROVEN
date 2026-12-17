import {describe,it,expect,beforeAll,afterAll,afterEach} from 'vitest';
import http from 'node:http';
import type {AddressInfo} from 'node:net';
import {parseJobDescription,geminiComplete,aiProvider,aiModel,aiProviderLabel,SYSTEM_PROMPT} from '../../../src/lib/fit/ai';
import {emptyJob} from '../../../src/lib/fit/extract';

/** A local stand-in for the Gemini API so the real adapter code (fetch, headers, parsing) is exercised. */
type Reply={status:number;body:unknown};
let reply:Reply;let queue:Reply[]=[];let calls:Record<string,any>[]=[];let seen:{url:string;headers:http.IncomingHttpHeaders;body:Record<string,any>}|null=null;
const server=http.createServer((req,res)=>{let data='';req.on('data',c=>data+=c);req.on('end',()=>{seen={url:req.url!,headers:req.headers,body:JSON.parse(data||'{}')};calls.push(seen.body);const r=queue.shift()??reply;res.writeHead(r.status,{'content-type':'application/json'});res.end(typeof r.body==='string'?r.body:JSON.stringify(r.body))})});
const env={...process.env};
beforeAll(async()=>{await new Promise<void>(r=>server.listen(0,'127.0.0.1',()=>r()))});
afterAll(()=>new Promise<void>(r=>server.close(()=>r())));
afterEach(()=>{process.env={...env};seen=null;queue=[];calls=[]});
function useGemini(){const {port}=server.address() as AddressInfo;Object.assign(process.env,{PROVEN_AI_PROVIDER:'gemini',PROVEN_AI_API_KEY:'test-key',PROVEN_AI_BASE_URL:`http://127.0.0.1:${port}/v1beta/`});delete process.env.PROVEN_AI_MODEL}

const job={...emptyJob(),title:'Junior Data Analyst',description:'We are hiring a Junior Data Analyst. Must have SQL and Excel.'};
const output={is_job_posting:true,job:{title:null,organisation:'Acme',location:null,employment_type:null,experience_level:null,work_arrangement:'unspecified',date_posted:null,application_deadline:null,salary:null},requirements:[{text:'SQL and Excel',quote:'Must have SQL and Excel',category:'skills',priority:'essential',kind:'skill',match_mode:'all',terms:['SQL','Excel'],min_years:null,education_level:null}]};
const ok=(text=JSON.stringify(output),extra:object={})=>({status:200,body:{candidates:[{content:{role:'model',parts:[{text:'thinking…',thought:true},{text}]},finishReason:'STOP',...extra}]}});

describe('Gemini adapter',()=>{
  it('is selected by PROVEN_AI_PROVIDER and defaults to a free-tier Flash model',()=>{
    delete process.env.PROVEN_AI_PROVIDER;delete process.env.PROVEN_AI_MODEL;
    expect(aiProvider()).toBe('anthropic');expect(aiModel()).toBe('claude-opus-5-5');
    process.env.PROVEN_AI_PROVIDER='Gemini';
    expect(aiProvider()).toBe('gemini');expect(aiModel()).toBe('gemini-3.6-flash');expect(aiProviderLabel()).toContain('Google');
    process.env.PROVEN_AI_MODEL='gemini-3.8-flash';expect(aiModel()).toBe('gemini-3.8-flash');
  });
  it('sends only the posting, with the key in a header and a JSON Schema for the output',async()=>{
    useGemini();reply=ok();
    const r=await parseJobDescription(job);
    expect(seen!.url).toBe('/v1beta/models/gemini-3.6-flash:generateContent');
    expect(seen!.headers['x-goog-api-key']).toBe('test-key');
    expect(seen!.url).not.toContain('test-key');
    expect(seen!.body.systemInstruction.parts[0].text).toBe(SYSTEM_PROMPT);
    expect(seen!.body.contents[0].parts[0].text).toContain('Must have SQL and Excel');
    const cfg=seen!.body.generationConfig;
    expect(cfg.responseMimeType).toBe('application/json');
    expect(cfg.responseJsonSchema.$schema).toBeUndefined();
    expect(cfg.responseJsonSchema.required).toEqual(['is_job_posting','job','requirements']);
    expect(r.identity).toMatchObject({title:'Junior Data Analyst',organisation:'Acme'});
    expect(r.raw).toHaveLength(1);expect(r.model).toBe('gemini-3.6-flash');
  });
  it('asks for low thinking by default, and can leave the model default',async()=>{
    useGemini();reply=ok();
    await geminiComplete({system:'s',user:'u'});
    expect(seen!.body.generationConfig.thinkingConfig).toEqual({thinkingLevel:'LOW'});
    process.env.PROVEN_AI_THINKING='minimal';await geminiComplete({system:'s',user:'u'});
    expect(seen!.body.generationConfig.thinkingConfig).toEqual({thinkingLevel:'MINIMAL'});
    process.env.PROVEN_AI_THINKING='default';await geminiComplete({system:'s',user:'u'});
    expect(seen!.body.generationConfig.thinkingConfig).toBeUndefined();
  });
  it('retries once without the thinking setting when the model rejects it',async()=>{
    useGemini();queue=[{status:400,body:{error:{code:400,message:'thinking_level is not supported by this model.',status:'INVALID_ARGUMENT'}}}];reply=ok();
    await expect(parseJobDescription(job)).resolves.toMatchObject({model:'gemini-3.6-flash'});
    expect(calls).toHaveLength(2);
    expect(calls[0].generationConfig.thinkingConfig).toBeDefined();expect(calls[1].generationConfig.thinkingConfig).toBeUndefined();
  });
  it('does not retry other rejected requests',async()=>{
    useGemini();reply={status:400,body:{error:{code:400,message:'Invalid JSON payload received.',status:'INVALID_ARGUMENT'}}};
    await expect(parseJobDescription(job)).rejects.toMatchObject({reason:'provider'});
    expect(calls).toHaveLength(1);
  });
  it('retries once after a busy (503) answer, then succeeds',async()=>{
    useGemini();queue=[{status:503,body:{error:{code:503,message:'The model is overloaded.',status:'UNAVAILABLE'}}}];reply=ok();
    await expect(parseJobDescription(job)).resolves.toMatchObject({model:'gemini-3.6-flash'});
    expect(calls).toHaveLength(2);
  });
  it('reports a busy service when the retry is busy too',async()=>{
    useGemini();reply={status:503,body:{error:{code:503,status:'UNAVAILABLE'}}};
    await expect(parseJobDescription(job)).rejects.toMatchObject({reason:'provider',message:expect.stringMatching(/busy/)});
    expect(calls).toHaveLength(2);
  });
  it('ignores thought parts and joins the answer text',async()=>{
    useGemini();const t=JSON.stringify(output);reply={status:200,body:{candidates:[{content:{parts:[{text:'reasoning',thought:true},{text:t.slice(0,40)},{text:t.slice(40)}]},finishReason:'STOP'}]}};
    await expect(geminiComplete({system:'s',user:'u'})).resolves.toMatchObject({is_job_posting:true});
  });
  it.each([
    [{status:429,body:{error:{code:429,status:'RESOURCE_EXHAUSTED'}}},'provider',/usage limit/],
    [{status:401,body:{}},'unconfigured',/credentials/],
    [{status:403,body:{}},'unconfigured',/credentials/],
    [{status:500,body:{}},'provider',/busy/],
    [{status:400,body:{}},'provider',/unavailable/],
    [{status:400,body:{error:{code:400,status:'INVALID_ARGUMENT',message:'API key not valid. Please pass a valid API key.'}}},'unconfigured',/credentials/],
    [{status:404,body:{error:{code:404,status:'NOT_FOUND'}}},'unconfigured',/PROVEN_AI_MODEL/],
    [{status:200,body:{promptFeedback:{blockReason:'SAFETY'}}},'refused',/declined/],
    [ok(JSON.stringify(output),{finishReason:'SAFETY'}),'refused',/declined/],
    [ok('{"is_job_posting":true,"job":{',{finishReason:'MAX_TOKENS'}),'invalid_output',/incomplete/],
    [ok('not json'),'invalid_output',/unreadable/],
    [{status:200,body:{candidates:[]}},'invalid_output',/empty/],
    [{status:200,body:'<html>proxy error</html>'},'invalid_output',/unreadable/],
  ])('fails honestly: %#',async(r,reason,message)=>{
    useGemini();reply=r as Reply;
    await expect(parseJobDescription(job)).rejects.toMatchObject({name:'AiUnavailableError',reason,message:expect.stringMatching(message)});
  });
  it('re-validates output even when the provider claims success',async()=>{
    useGemini();reply=ok(JSON.stringify({...output,requirements:[{text:'x'}]}));
    await expect(parseJobDescription(job)).rejects.toMatchObject({reason:'invalid_output'});
  });
  it('reports an unreachable provider as unavailable, not as a result',async()=>{
    useGemini();process.env.PROVEN_AI_BASE_URL='http://127.0.0.1:1/v1beta';
    await expect(parseJobDescription(job)).rejects.toMatchObject({reason:'provider'});
  });
  it('refuses to run without a key',async()=>{
    useGemini();delete process.env.PROVEN_AI_API_KEY;
    await expect(parseJobDescription(job)).rejects.toMatchObject({reason:'unconfigured'});
  });
});
