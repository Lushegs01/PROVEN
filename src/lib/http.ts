import {NextResponse} from 'next/server';
import {ZodError} from 'zod';

const generic='The operation could not be completed. Check your access and the current record state, then retry.';
// Errors thrown by route handlers themselves, by message.
const appErrors:Record<string,{status:number;error:string}>={
  'Origin not permitted':{status:403,error:'This request origin is not permitted.'},
  'Record unavailable':{status:404,error:'The record was not found.'},
  'Evidence unavailable':{status:404,error:'The evidence was not found.'},
  'Education entry unavailable':{status:404,error:'That education entry was not found. Refresh the page and try again.'},
  'Education entry already under review or confirmed':{status:409,error:'This entry is already waiting for confirmation or confirmed.'},
  'Choose a verifier of a verified institution':{status:400,error:'Choose a verifier from a verified institution in the list.'},
  'No request to withdraw':{status:409,error:'There is no open confirmation request for this entry.'},
  'Explain why the entry is not confirmed':{status:400,error:'Explain why the entry is not confirmed (at least 10 characters).'},
  'Verifier authority required':{status:403,error:'Only the verifier this entry was sent to can decide it.'},
  'Withdraw the request before deleting':{status:409,error:'Withdraw the confirmation request before deleting this entry.'},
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
  'Invalid credential binding':{status:409,error:'This credential no longer matches its approved claim. Request a new review before issuing.'},
  'Issuance not authorised for approved claim':{status:403,error:'Only a credential issuer of the organisation that approved this claim can issue it.'},
  'Credential status change not authorised':{status:403,error:'Only the issuing organisation can change this credential. Revoked credentials cannot be restored.'},
  'Share unavailable or expired':{status:404,error:'This share link has expired or was revoked.'},
  'Share unavailable':{status:404,error:'This share link has expired or was revoked.'},
  'Invalid sharing scope or expiry':{status:400,error:'Choose at least one of your records and an expiry date in the future.'},
  'Cannot share another person':{status:403,error:'You can only share your own records.'},
  'Withdrawal not permitted':{status:409,error:'This application can no longer be withdrawn.'},
  'Transition not authorised':{status:403,error:'This application can’t be moved: it is already closed, or you are not a recruiter for this opportunity.'},
  'Interview unavailable':{status:404,error:'That interview was not found.'},
  'Interview already answered':{status:409,error:'You have already answered this invitation.'},
  'Interview response closed':{status:409,error:'This interview can no longer be answered: its time has passed or the application moved on.'},
  'Invalid interview response':{status:400,error:'Choose accept or decline, with a note of up to 1,000 characters.'},
  'Invalid stage transition':{status:409,error:'An application can’t move to that stage from its current stage. Choose one of the listed next steps.'},
  'Rationale required':{status:400,error:'Add a reason of at least 10 characters.'},
  'Feedback required':{status:400,error:'Add feedback of at least 10 characters.'},
  'A meaningful cover note is required':{status:400,error:'Write a cover note of at least 20 characters.'},
  'Future time and location required':{status:400,error:'Choose an interview time in the future and add a location or meeting link.'},
  'Opportunity not accepting applications':{status:409,error:'This opportunity is closed, past its deadline, or its organisation is under review.'},
  // Opportunities (migration 0018).
  'Deadline must be in the future':{status:400,error:'Choose a deadline in the future before publishing.'},
  'Required documents are fixed once people have applied':{status:409,error:'People have already applied, so the required documents can’t change. Everything else can still be edited.'},
  'An opportunity cannot move to another organisation':{status:400,error:'An opportunity can’t move to another organisation. Create a new one instead.'},
  'Eligibility confirmation required':{status:400,error:'Confirm that you meet the published eligibility before applying.'},
  'Required documents missing':{status:400,error:'Choose one of your evidence items for each required document.'},
  'Document evidence unavailable':{status:409,error:'One of the chosen documents is no longer available or has not passed its security check. Choose another.'},
  'Saved opportunity limit reached':{status:409,error:'You can save up to 200 opportunities. Remove some you no longer need, then retry.'},
  'Opportunity alert limit reached':{status:409,error:'You can keep up to 10 alerts. Delete one, then retry.'},
  'Application unavailable':{status:404,error:'That application was not found.'},
  'Request unavailable':{status:404,error:'That request was not found.'},
  'Assessment not assigned to you':{status:403,error:'Only the assessor assigned to this submission can evaluate it.'},
  'Assessment creation not authorised or invalid':{status:400,error:'Check the title (at least 3 characters), the instructions (at least 20) and the rubric, then retry.'},
  'Organisation metrics not authorised':{status:403,error:'Only staff of a verified organisation can view its figures.'},
  'Basic evidence storage limit is 100 MB':{status:409,error:'Your evidence storage is full (100 MB). Remove attachments you no longer need, then retry.'},
  'Evidence identity is immutable':{status:400,error:'An attachment’s file can’t be changed. Remove it and add the new file instead.'},
  'Authentication required':{status:401,error:'Please sign in to continue.'},
  'Invalid requirement set':{status:400,error:'Add the opportunity’s requirements before running an analysis.'},
  'Reanalysis source unavailable':{status:404,error:'The original analysis is no longer available. Start a new one.'},
  'MFA administrator and reason required':{status:403,error:'Verify your authenticator in Settings & privacy and give a reason, then retry.'},
  'Enrollment unavailable':{status:503,error:'Authenticator setup is unavailable right now. Retry in a minute.'},
  'Verification failed':{status:400,error:'That code is incorrect or expired. Enter the current code from your authenticator app.'},
  'Daily analysis limit reached':{status:429,error:'You’ve reached today’s limit of 40 analyses. Try again tomorrow.'},
};
// PostgREST / PostgreSQL error codes. Row-level security denials and missing rows look the same to
// the database, so both are reported without revealing whether a hidden record exists.
const dbCodes:Record<string,{status:number;error:string}>={
  '42501':{status:403,error:'You do not have permission to perform this action.'},
  PGRST116:{status:404,error:'The record was not found or is not available to you.'},
  '23505':{status:409,error:'This already exists.'},
  '23514':{status:400,error:'One of the values is outside what is allowed. Check the form, then retry.'},
  // Supabase Auth error codes.
  user_already_exists:{status:409,error:'This email can’t be used for a new account. If it’s yours, log in or reset your password.'},
  email_exists:{status:409,error:'This email can’t be used for a new account. If it’s yours, log in or reset your password.'},
  weak_password:{status:400,error:'Choose a stronger password: at least 12 characters that are hard to guess.'},
  same_password:{status:400,error:'Choose a password different from your current one.'},
  email_address_invalid:{status:400,error:'Enter a valid email address.'},
  over_email_send_rate_limit:{status:429,error:'Too many emails were sent to this address. Wait a few minutes, then retry.'},
  over_request_rate_limit:{status:429,error:'Too many requests. Wait a minute, then retry.'},
  mfa_verification_failed:{status:400,error:'That code is incorrect or expired. Enter the current code from your authenticator app.'},
  mfa_challenge_expired:{status:400,error:'That code expired. Enter the current code from your authenticator app.'},
  mfa_factor_not_found:{status:404,error:'That authenticator was not found. Set it up again.'},
  mfa_factor_name_conflict:{status:409,error:'An authenticator setup is already in progress. Reload the page and finish or restart it.'},
  signup_disabled:{status:403,error:'New sign-ups are closed at the moment.'},
  session_not_found:{status:401,error:'Your session ended. Sign in again.'},
  reauthentication_needed:{status:401,error:'Sign in again to change your password.'},
};
// Unique constraints, so a duplicate says what already exists.
const duplicates:Record<string,string>={
  one_pending_request:'A review is already open for this record. Wait for the verifier’s decision.',
  applications_opportunity_id_user_id_key:'You have already applied to this opportunity.',
  saved_opportunities_pkey:'You have already saved this opportunity.',
  opportunity_alerts_unique:'You already have an alert for this search.',
  shortlists_organisation_id_user_id_key:'This person is already on your organisation’s shortlist.',
  memberships_user_id_organisation_id_role_key:'This person already has that role in the organisation.',
  assessment_results_submission_id_key:'This submission has already been evaluated.',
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
  const constraint=dbCode(error)==='23505'?/unique constraint "([^"]+)"/.exec(message)?.[1]:undefined;
  if(constraint&&duplicates[constraint])return NextResponse.json({error:duplicates[constraint]},{status:409});
  const known=appErrors[message]??dbCodes[dbCode(error)??''];
  if(known)return NextResponse.json({error:known.error},{status:known.status});
  console.error(JSON.stringify({event:'request_failed',error_type:error instanceof Error?error.name:'database',code:dbCode(error),timestamp:new Date().toISOString()}));
  return NextResponse.json({error:generic},{status:400});
}
export function sameOrigin(request:Request){const origin=request.headers.get('origin');if(!origin)throw new Error('Origin not permitted');if(process.env.NEXT_PUBLIC_APP_URL){if(origin!==new URL(process.env.NEXT_PUBLIC_APP_URL).origin)throw new Error('Origin not permitted');return}const parsed=new URL(origin);if(!['http:','https:'].includes(parsed.protocol)||parsed.host!==request.headers.get('host'))throw new Error('Origin not permitted')}
export function checked<T extends {error:unknown}>(result:T):T{if(result.error)throw result.error;return result}
