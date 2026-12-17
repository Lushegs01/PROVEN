import {NextResponse} from 'next/server';
import {ZodError} from 'zod';

const generic='The operation could not be completed. Check your access and the current record state, then retry.';
// Errors thrown by route handlers themselves, by message.
const appErrors:Record<string,{status:number;error:string}>={
  'Origin not permitted':{status:403,error:'This request origin is not permitted.'},
  'Record unavailable':{status:404,error:'The record was not found.'},
  'Evidence unavailable':{status:404,error:'The evidence was not found.'},
  'Report unavailable':{status:404,error:'That analysis was not found.'},
  // Evidence (raised by the database functions in migration 0010).
  'Evidence file type not accepted':{status:415,error:'This file type is not accepted. Use JPEG, PNG, WebP or HEIC images, MP4, WebM or MOV video, MP3, WAV, M4A or WebM audio, or PDF.'},
  'Evidence file too large':{status:413,error:'This file is larger than the limit for its type.'},
  'Evidence limit reached for this record':{status:409,error:'This claim already has the maximum number of attachments. Remove one before adding another.'},
  'Evidence storage quota reached':{status:409,error:'Your evidence storage is full. Remove attachments you no longer need, then retry.'},
  'Duplicate evidence':{status:409,error:'This file or link is already attached to this claim.'},
  'Invalid evidence':{status:400,error:'Check the file and its details, then retry.'},
  'Upload not confirmed':{status:409,error:'The upload has not reached storage yet. Retry the upload.'},
  'Upload expired':{status:410,error:'This upload expired. Remove it and upload the file again.'},
  'Attachments not ready':{status:409,error:'Some attachments are still uploading, awaiting their security check, or failed it. Wait for them to finish or remove them, then submit.'},
  'Supporting evidence required':{status:409,error:'Attach the supporting evidence this kind of claim needs before requesting verification.'},
  'Eligible independent verifier required':{status:403,error:'Choose an active verifier from a verified organisation. You cannot verify your own claim.'},
  'Review not authorised':{status:403,error:'Only the verifier assigned to this claim can review it.'},
  'Decision, method and rationale required':{status:400,error:'Add a review note of at least 10 characters.'},
  'Record changed; new review required':{status:409,error:'The claim was edited after this request; a new review is required.'},
  // Administration and provider workflows (migrations 0003 and 0012).
  'Account unavailable':{status:404,error:'No PROVEN account uses that email address. Ask the person to register first, then retry.'},
  'MFA-verified administrator required':{status:403,error:'Verify your authenticator in Settings & privacy, then retry. Only platform administrators can grant memberships.'},
  'MFA-verified administrator and documented review required':{status:403,error:'Verify your authenticator in Settings & privacy, then retry. Reviews need an evidence source and a rationale of at least 10 characters.'},
  'Organisation unavailable':{status:404,error:'That organisation was not found.'},
  'Assessor assignment not authorised':{status:403,error:'Choose an assessor from your organisation who did not make the submission.'},
  'Issuance not authorised':{status:403,error:'You are not authorised to issue this credential.'},
  'Daily analysis limit reached':{status:429,error:'You’ve reached today’s limit of 40 analyses. Try again tomorrow.'},
};
// PostgREST / PostgreSQL error codes. Row-level security denials and missing rows look the same to
// the database, so both are reported without revealing whether a hidden record exists.
const dbCodes:Record<string,{status:number;error:string}>={
  '42501':{status:403,error:'You do not have permission to perform this action.'},
  PGRST116:{status:404,error:'The record was not found or is not available to you.'},
  '23505':{status:409,error:'This already exists.'},
};

type Issue=ZodError['issues'][number]&{origin?:string;format?:string;minimum?:number|bigint;maximum?:number|bigint};
const formats:Record<string,string>={uuid:'Choose an option from the list.',datetime:'Enter a valid date and time.',date:'Enter a valid date.',url:'Enter a full web address, starting with https://.',email:'Enter a valid email address.'};
/** A message a person can act on, for one validation issue. Messages written into a schema are kept. */
export function friendlyIssue(issue:Issue):string{
  if(issue.code==='custom'||!/^(Too (small|big)|Invalid)/.test(issue.message))return issue.message;
  const n=(v:number|bigint|undefined)=>Number(v);
  switch(issue.code){
    case 'too_small':return issue.origin==='string'?(n(issue.minimum)<=1?'This field is required.':`Use at least ${n(issue.minimum)} characters.`):issue.origin==='array'?(n(issue.minimum)<=1?'Select at least one.':`Select at least ${n(issue.minimum)}.`):`Enter ${n(issue.minimum)} or more.`;
    case 'too_big':return issue.origin==='string'?`Use at most ${n(issue.maximum)} characters.`:issue.origin==='array'?`Select at most ${n(issue.maximum)}.`:`Enter ${n(issue.maximum)} or less.`;
    case 'invalid_format':return formats[issue.format??'']??'Check the format of this value.';
    case 'invalid_value':return 'Choose one of the options.';
    case 'invalid_type':return 'This field is required.';
    default:return 'Check this value.';
  }
}
/** The first message for each field, keyed by the field's form name, so forms can show it beside the field. */
export function fieldMessages(error:ZodError){const out:Record<string,string>={};for(const issue of error.issues){const key=issue.path.length?String(issue.path[0]):'';if(key&&!(key in out))out[key]=friendlyIssue(issue as Issue)}return out}

function dbCode(error:unknown){return typeof error==='object'&&error!==null&&'code' in error&&typeof error.code==='string'?error.code:undefined}

export function failure(error:unknown){
  if(error instanceof ZodError)return NextResponse.json({error:'Check the highlighted fields.',fields:fieldMessages(error),issues:error.flatten()},{status:400});
  const message=typeof error==='object'&&error!==null&&'message' in error&&typeof error.message==='string'?error.message:'';
  if(message==='UNCONFIGURED')return NextResponse.json({error:'Database connection is not configured. Follow README setup before saving.'},{status:503});
  if(message==='UNAUTHENTICATED')return NextResponse.json({error:'Please sign in to continue.'},{status:401});
  if(message==='Rate limit exceeded')return NextResponse.json({error:'Too many requests. Wait a minute, then retry.'},{status:429});
  const known=appErrors[message]??dbCodes[dbCode(error)??''];
  if(known)return NextResponse.json({error:known.error},{status:known.status});
  console.error(JSON.stringify({event:'request_failed',error_type:error instanceof Error?error.name:'database',code:dbCode(error),timestamp:new Date().toISOString()}));
  return NextResponse.json({error:generic},{status:400});
}
export function sameOrigin(request:Request){const origin=request.headers.get('origin');if(!origin)throw new Error('Origin not permitted');if(process.env.NEXT_PUBLIC_APP_URL){if(origin!==new URL(process.env.NEXT_PUBLIC_APP_URL).origin)throw new Error('Origin not permitted');return}const parsed=new URL(origin);if(!['http:','https:'].includes(parsed.protocol)||parsed.host!==request.headers.get('host'))throw new Error('Origin not permitted')}
export function checked<T extends {error:unknown}>(result:T):T{if(result.error)throw result.error;return result}
