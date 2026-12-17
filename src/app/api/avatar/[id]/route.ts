import {z} from 'zod';
import {database,configured} from '@/lib/supabase/server';

/**
 * Serves a profile photo to whoever may see that profile. Both lookups run under the caller's own
 * session (or as a visitor), so row-level security decides: a private profile's photo is a 404 to others.
 */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const notFound=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(!configured())return notFound();
  const id=z.uuid().safeParse((await params).id);if(!id.success)return notFound();
  const db=await database();
  const {data:profile}=await db.from('profiles').select('avatar_path').eq('id',id.data).maybeSingle();
  if(!profile?.avatar_path)return notFound();
  // The file name changes with every upload, so it identifies this exact image. The access check above
  // runs on every request; only the bytes are skipped when the browser already has them.
  const etag=`"${profile.avatar_path.split('/').pop()}"`;
  const headers={'Cache-Control':'private, no-cache','ETag':etag,'X-Content-Type-Options':'nosniff'};
  if(request.headers.get('if-none-match')?.split(',').some(t=>t.trim()===etag))return new Response(null,{status:304,headers});
  const {data:file}=await db.storage.from('avatars').download(profile.avatar_path);
  if(!file)return notFound();
  // "private" keeps shared caches out and "no-cache" makes the browser ask again each time, because who may
  // see the photo depends on the viewer and can change (a profile made private stops showing at once).
  return new Response(file,{headers:{...headers,'Content-Type':'image/webp','Content-Security-Policy':"default-src 'none'"}});
}
