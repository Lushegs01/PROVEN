import {describe,expect,it} from 'vitest';
import sharp from 'sharp';
import {normaliseAvatar,avatarUrl,AvatarError,AVATAR_SIZE} from '@/lib/avatar';

const photo=(width:number,height:number,format:'png'|'jpeg')=>sharp({create:{width,height,channels:3,background:{r:40,g:90,b:200}}})[format]().toBuffer();

describe('normaliseAvatar',()=>{
  it('turns any accepted photo into a 512px square WebP',async()=>{
    const out=await normaliseAvatar(await photo(1200,800,'png'));
    const meta=await sharp(out).metadata();
    expect(meta.format).toBe('webp');expect(meta.width).toBe(AVATAR_SIZE);expect(meta.height).toBe(AVATAR_SIZE);
  });
  it('drops camera metadata such as location',async()=>{
    const withExif=await sharp(await photo(600,600,'jpeg')).withExif({IFD0:{Make:'TestCam',Copyright:'secret'}}).jpeg().toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const meta=await sharp(await normaliseAvatar(withExif)).metadata();
    expect(meta.exif).toBeUndefined();
  });
  it('rejects files that are not images, whatever they claim to be',async()=>{
    await expect(normaliseAvatar(Buffer.from('<svg onload="alert(1)"></svg> pretending to be a png'))).rejects.toBeInstanceOf(AvatarError);
    await expect(normaliseAvatar(Buffer.alloc(0))).rejects.toThrow('Choose a photo');
  });
  it('rejects SVG, which can carry script',async()=>{
    await expect(normaliseAvatar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'))).rejects.toBeInstanceOf(AvatarError);
  });
  it('rejects photos over 10 MB',async()=>{
    await expect(normaliseAvatar(Buffer.alloc(10*1024*1024+1))).rejects.toThrow('larger than 10 MB');
  });
});

describe('avatarUrl',()=>{
  it('versions the URL by the stored file so a new photo is not served from cache',()=>{
    expect(avatarUrl('u1','u1/0b6c4f8e-2f6a-4c3e-9d6a-1d2e3f4a5b6c.webp')).toBe('/api/avatar/u1?v=0b6c4f8e-2f6a-4c3e-9d6a-1d2e3f4a5b6c');
  });
  it('is null without a photo',()=>{expect(avatarUrl('u1',null)).toBeNull();expect(avatarUrl(null,'x')).toBeNull()});
});
