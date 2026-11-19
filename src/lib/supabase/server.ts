import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
export const configured=()=>Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export async function database(){if(!configured())throw new Error('UNCONFIGURED'); const jar=await cookies();return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{cookies:{getAll(){return jar.getAll()},setAll(items){try{items.forEach(({name,value,options})=>jar.set(name,value,options))}catch{/* Server rendering cannot set cookies; proxy refreshes them. */}}}})}
export async function authenticated(){const db=await database();const {data:{user},error}=await db.auth.getUser();if(error||!user)throw new Error('UNAUTHENTICATED');const limit=await db.rpc('check_rate_limit');if(limit.error)throw limit.error;return {db,user}}
