import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {authenticated} from '@/lib/supabase/server';
import {sameOrigin,failure,checked} from '@/lib/http';
import {normaliseAvatar,AvatarError,avatarUrl,AVATAR_MAX_BYTES} from '@/lib/avatar';

const bucket='avatars';
/** The photo limit plus room for the multipart wrapping, checked before the body is read into memory. */
const MAX_REQUEST_BYTES=AVATAR_MAX_BYTES+512*1024;
async function previous(db:Awaited<ReturnType<typeof authenticated>>['db'],id:string){const {data}=await db.from('profiles').select('avatar_path').eq('id',id).single();return (data?.avatar_path as string|null)??null}

/** Uploads a new profile photo (multipart field "photo"), then removes the old one. */
export async function POST(request:Request){try{
  sameOrigin(request);const {db,user}=await authenticated();
  const length=Number(request.headers.get('content-length'));
  if(!Number.isFinite(length)||length<=0)return NextResponse.json({error:'Choose a photo to upload.'},{status:411});
  if(length>MAX_REQUEST_BYTES)return NextResponse.json({error:'This photo is larger than 10 MB. Choose a smaller one.'},{status:413});
  const form=await request.formData().catch(()=>null);const file=form?.get('photo');
  if(!(file instanceof File))throw new AvatarError('Choose a photo to upload.');
  const image=await normaliseAvatar(Buffer.from(await file.arrayBuffer()));
  const old=await previous(db,user.id);
  const path=`${user.id}/${randomUUID()}.webp`;
  checked(await db.storage.from(bucket).upload(path,image,{contentType:'image/webp',upsert:false,cacheControl:'31536000'}));
  const saved=await db.from('profiles').update({avatar_path:path}).eq('id',user.id);
  if(saved.error){await db.storage.from(bucket).remove([path]);throw saved.error}
  if(old&&old!==path)await db.storage.from(bucket).remove([old]);
  return NextResponse.json({ok:true,path,url:avatarUrl(user.id,path)});
}catch(e){if(e instanceof AvatarError)return NextResponse.json({error:e.message},{status:400});return failure(e)}}

/** Removes the profile photo; initials are shown instead. */
export async function DELETE(request:Request){try{
  sameOrigin(request);const {db,user}=await authenticated();
  const old=await previous(db,user.id);
  checked(await db.from('profiles').update({avatar_path:null}).eq('id',user.id));
  if(old)await db.storage.from(bucket).remove([old]);
  return NextResponse.json({ok:true});
}catch(e){return failure(e)}}
