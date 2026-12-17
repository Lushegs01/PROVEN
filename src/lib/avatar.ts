import sharp from 'sharp';
export {avatarUrl} from './avatar-url';

/** The largest upload accepted before re-encoding. Phone photos are typically 2–8 MB. */
export const AVATAR_MAX_BYTES=10*1024*1024;
export const AVATAR_SIZE=512;
const accepted=new Set(['jpeg','png','webp','avif','heif','gif']);

export class AvatarError extends Error{}

/**
 * Re-encodes an uploaded photo to a square WebP. Decoding the file proves it is an image, whatever its
 * name or declared type says; re-encoding drops camera metadata such as GPS location; `rotate()` applies
 * the EXIF orientation first so phone photos aren't sideways.
 */
export async function normaliseAvatar(input:Buffer):Promise<Buffer>{
  if(input.length===0)throw new AvatarError('Choose a photo to upload.');
  if(input.length>AVATAR_MAX_BYTES)throw new AvatarError('This photo is larger than 10 MB. Choose a smaller one.');
  let format:string|undefined;
  try{format=(await sharp(input,{limitInputPixels:50_000_000}).metadata()).format}catch{throw new AvatarError('This file isn’t a photo PROVEN can read. Use a JPEG, PNG or WebP image.')}
  if(!format||!accepted.has(format))throw new AvatarError('This file isn’t a photo PROVEN can read. Use a JPEG, PNG or WebP image.');
  try{
    return await sharp(input,{limitInputPixels:50_000_000,animated:false}).rotate().resize(AVATAR_SIZE,AVATAR_SIZE,{fit:'cover',position:'attention'}).webp({quality:82}).toBuffer();
  }catch{throw new AvatarError('This photo couldn’t be processed. Try a different image.')}
}
