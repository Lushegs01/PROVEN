// Accepted evidence formats and how each one is shown. Size limits live in the database
// (public.evidence_formats) so operators can change them without a release; the list of MIME types here
// must match that table (tests/unit/evidence/formats.test.ts checks it against the migration).

export type MediaKind='image'|'video'|'audio'|'document';
export type PreviewKind='image'|'video'|'audio'|'pdf'|'none';
export type EvidenceFormat={mime:string;kind:MediaKind;label:string;extensions:string[];aliases:string[];preview:PreviewKind;maxBytes:number};

export const EVIDENCE_FORMATS:EvidenceFormat[]=[
  {mime:'image/jpeg',kind:'image',label:'JPEG image',extensions:['jpg','jpeg'],aliases:['image/jpg','image/pjpeg'],preview:'image',maxBytes:15728640},
  {mime:'image/png',kind:'image',label:'PNG image',extensions:['png'],aliases:[],preview:'image',maxBytes:15728640},
  {mime:'image/webp',kind:'image',label:'WebP image',extensions:['webp'],aliases:[],preview:'image',maxBytes:15728640},
  // Most browsers cannot display HEIC (Safari can). It is accepted and offered as a download; no server conversion.
  {mime:'image/heic',kind:'image',label:'HEIC photo',extensions:['heic','heif'],aliases:['image/heif','image/heic-sequence','image/heif-sequence'],preview:'image',maxBytes:15728640},
  {mime:'video/mp4',kind:'video',label:'MP4 video',extensions:['mp4','m4v'],aliases:['video/x-m4v'],preview:'video',maxBytes:52428800},
  {mime:'video/webm',kind:'video',label:'WebM video',extensions:['webm'],aliases:[],preview:'video',maxBytes:52428800},
  {mime:'video/quicktime',kind:'video',label:'MOV video',extensions:['mov','qt'],aliases:[],preview:'video',maxBytes:52428800},
  {mime:'audio/mpeg',kind:'audio',label:'MP3 audio',extensions:['mp3'],aliases:['audio/mp3','audio/mpeg3','audio/x-mpeg'],preview:'audio',maxBytes:26214400},
  {mime:'audio/wav',kind:'audio',label:'WAV audio',extensions:['wav'],aliases:['audio/x-wav','audio/wave','audio/vnd.wave'],preview:'audio',maxBytes:52428800},
  {mime:'audio/mp4',kind:'audio',label:'M4A audio',extensions:['m4a'],aliases:['audio/x-m4a','audio/m4a','audio/aac'],preview:'audio',maxBytes:26214400},
  {mime:'audio/webm',kind:'audio',label:'WebM audio',extensions:['weba'],aliases:[],preview:'audio',maxBytes:26214400},
  {mime:'application/pdf',kind:'document',label:'PDF document',extensions:['pdf'],aliases:['application/x-pdf'],preview:'pdf',maxBytes:26214400},
];

/** Limits as the database currently enforces them (evidence_formats / evidence_settings). */
export type EvidenceLimits={formats:{mime_type:string;max_bytes:number;enabled:boolean}[];maxItems:number};
export const defaultLimits:EvidenceLimits={formats:EVIDENCE_FORMATS.map(f=>({mime_type:f.mime,max_bytes:f.maxBytes,enabled:true})),maxItems:20};

export const ACCEPT_ATTRIBUTE=[...new Set(EVIDENCE_FORMATS.flatMap(f=>[f.mime,...f.extensions.map(e=>'.'+e)]))].join(',');

const byMime=new Map(EVIDENCE_FORMATS.flatMap(f=>[[f.mime,f] as const,...f.aliases.map(a=>[a,f] as const)]));
const byExtension=new Map(EVIDENCE_FORMATS.flatMap(f=>f.extensions.map(e=>[e,f] as const)));

export function formatFor(mime:string|null|undefined){return mime?byMime.get(mime.toLowerCase()):undefined}

/**
 * The canonical format for a selected file. Browsers report types inconsistently (".m4a" as audio/x-m4a,
 * HEIC as an empty string), so a known alias or, failing that, the extension decides. The server and the
 * worker still check the bytes, so this only chooses which type to declare.
 */
export function detectFormat(name:string,browserType:string):EvidenceFormat|undefined{
  const extension=name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]??'';
  const fromType=formatFor(browserType);
  const fromName=byExtension.get(extension);
  // A known browser type wins (it distinguishes audio/webm from video/webm); an unknown non-empty type is refused.
  return fromType??(browserType&&!['application/octet-stream',''].includes(browserType)?undefined:fromName);
}

export const EVIDENCE_CATEGORIES=[
  ['official_document','Official document'],['certificate','Certificate'],['photograph','Photograph'],['video_demonstration','Video demonstration'],
  ['project_artifact','Project artifact'],['published_work','Published work'],['third_party_confirmation','Third-party confirmation'],['other','Other supporting evidence'],
] as const;
export type EvidenceCategory=typeof EVIDENCE_CATEGORIES[number][0];
export const categoryLabel=(c:string|null|undefined)=>EVIDENCE_CATEGORIES.find(([k])=>k===c)?.[1]??null;
export function suggestedCategory(kind:MediaKind|'link'):EvidenceCategory{return kind==='image'?'photograph':kind==='video'?'video_demonstration':kind==='document'?'official_document':kind==='link'?'published_work':'other'}

export function formatBytes(n:number){if(!Number.isFinite(n)||n<0)return '';if(n<1024)return `${n} B`;if(n<1048576)return `${Math.round(n/1024)} KB`;const mb=n/1048576;return `${mb<10?mb.toFixed(1):Math.round(mb)} MB`}

export const REVIEW_OUTCOMES=[
  ['reviewed','Evidence reviewed'],['insufficient','Evidence insufficient'],['inconsistent','Inconsistent with the claim'],['clarification_requested','Clarification requested'],
] as const;
export const reviewLabel=(s:string)=>REVIEW_OUTCOMES.find(([k])=>k===s)?.[1]??null;

/** The evidence row fields the interface needs. */
export type EvidenceRow={id:string;record_id:string;kind:'file'|'url';label:string;description:string;category:string|null;external_url:string|null;mime_type:string|null;size_bytes:number|null;
  sha256:string|null;upload_status:string;scan_status:string;scan_detail:string|null;review_status:string;withdrawn_at:string|null;withdrawn_reason:string|null;created_at:string;finalized_at:string|null;scanned_at:string|null;record_revision:number|null};
export const EVIDENCE_COLUMNS='id,record_id,kind,label,description,category,external_url,mime_type,size_bytes,sha256,upload_status,scan_status,scan_detail,review_status,withdrawn_at,withdrawn_reason,created_at,finalized_at,scanned_at,record_revision';

export type EvidenceState='uploading'|'upload_failed'|'processing'|'awaiting_scan'|'available'|'quarantined'|'rejected'|'scan_failed'|'withdrawn';

/** One user-facing state per stored evidence row. Never "verified": evidence state and verification are separate. */
export function evidenceState(e:Pick<EvidenceRow,'kind'|'upload_status'|'scan_status'|'withdrawn_at'>):EvidenceState{
  if(e.withdrawn_at)return 'withdrawn';
  if(e.kind==='url')return 'available';
  if(e.upload_status==='pending')return 'uploading';
  if(e.upload_status==='failed'||e.upload_status==='abandoned')return 'upload_failed';
  if(e.scan_status==='clean')return 'available';
  if(e.scan_status==='quarantined')return 'quarantined';
  if(e.scan_status==='rejected')return 'rejected';
  if(e.scan_status==='scan_failed')return 'scan_failed';
  return 'awaiting_scan';
}
/** What a file's security check covered: the built-in checks alone, or also an external malware scan. */
export function checkSummary(e:Pick<EvidenceRow,'kind'|'scan_status'|'scan_detail'>){
  if(e.kind!=='file'||e.scan_status!=='clean')return null;
  return e.scan_detail==='basic_checks'?'Checked for file type and integrity. Not scanned by an antivirus service.':'Checked for file type and integrity, and scanned for malware.';
}
export const STATE_TEXT:Record<EvidenceState,{label:string;help:string;tone:'neutral'|'progress'|'good'|'bad'}>={
  uploading:{label:'Upload not finished',help:'The file has not finished uploading. Retry with the same file, or remove it.',tone:'bad'},
  upload_failed:{label:'Upload failed',help:'The stored file is missing or incomplete. Remove it and upload the file again.',tone:'bad'},
  processing:{label:'Processing',help:'Confirming the upload.',tone:'progress'},
  awaiting_scan:{label:'Awaiting security check',help:'Files stay private and unavailable to anyone, including you, until the security check passes. This usually takes a minute or two.',tone:'progress'},
  available:{label:'Ready for review',help:'Passed the upload checks. This does not mean the claim is verified.',tone:'good'},
  quarantined:{label:'Quarantined',help:'The security scan flagged this file. It cannot be opened or shared. Remove it.',tone:'bad'},
  rejected:{label:'Rejected',help:'The file’s contents did not match its type or the file that was uploaded. Remove it and upload the original.',tone:'bad'},
  scan_failed:{label:'Security check unavailable',help:'The check could not finish. Retry the check; the file stays private until it passes.',tone:'bad'},
  withdrawn:{label:'Withdrawn',help:'Removed from this claim. Kept in the claim’s history if a reviewer saw it.',tone:'neutral'},
};
