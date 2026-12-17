import {z} from 'zod';
import {database,configured} from '@/lib/supabase/server';

/**
 * Serves a profile photo to whoever may see that profile. Both lookups run under the caller's own
 * session (or as a visitor), so row-level security decides: a private profile's photo is a 404 to others.
 */
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const notFound=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(!configured())return notFound();
  const id=z.uuid().safeParse((await params).id);if(!id.success)return notFound();
  const db=await database();
  const {data:profile}=await db.from('profiles').select('avatar_path').eq('id',id.data).maybeSingle();
  if(!profile?.avatar_path)return notFound();
  const {data:file}=await db.storage.from('avatars').download(profile.avatar_path);
  if(!file)return notFound();
  // The URL carries the file's version (?v=…), so a browser may keep it; "private" keeps shared caches out,
  // because who may see the photo depends on the viewer.
  return new Response(file,{headers:{'Content-Type':'image/webp','Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}});
}
