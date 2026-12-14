import {NextResponse} from 'next/server';
import {ZodError} from 'zod';

const generic='The operation could not be completed. Check your access and the current record state, then retry.';
// Errors thrown by route handlers themselves, by message.
const appErrors:Record<string,{status:number;error:string}>={
  'Origin not permitted':{status:403,error:'This request origin is not permitted.'},
  'Issuance not authorised':{status:403,error:'You are not authorised to issue this credential.'},
  'Record unavailable':{status:404,error:'The record was not found.'},
  'Evidence unavailable':{status:404,error:'The evidence was not found.'},
  'Report unavailable':{status:404,error:'That analysis was not found.'},
  'Daily analysis limit reached':{status:429,error:'You’ve reached today’s limit of 40 analyses. Try again tomorrow.'},
};
// PostgREST / PostgreSQL error codes. Row-level security denials and missing rows look the same to
// the database, so both are reported without revealing whether a hidden record exists.
const dbCodes:Record<string,{status:number;error:string}>={
  '42501':{status:403,error:'You do not have permission to perform this action.'},
  PGRST116:{status:404,error:'The record was not found or is not available to you.'},
  '23505':{status:409,error:'This already exists.'},
};

function dbCode(error:unknown){return typeof error==='object'&&error!==null&&'code' in error&&typeof error.code==='string'?error.code:undefined}

export function failure(error:unknown){
  if(error instanceof ZodError)return NextResponse.json({error:'Check the highlighted fields.',issues:error.flatten()},{status:400});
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
