// Renders the app icons the web app manifest, Android and iOS ask for from one source mark.
// Run after changing the brand mark: node scripts/generate-icons.mjs
import sharp from 'sharp';
import {mkdirSync} from 'node:fs';
const out='public/icons';mkdirSync(out,{recursive:true});
const gradient='<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1678e6"/><stop offset="1" stop-color="#0b56ae"/></linearGradient></defs>';
// The tick, drawn on a 128 grid; scale shrinks it toward the centre so maskable crops never cut it.
const tick=(scale=1)=>`<g transform="translate(64 64) scale(${scale}) translate(-64 -64)"><path d="m32 66 22 22 43-48" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const rounded=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${gradient}<rect width="128" height="128" rx="28" fill="url(#g)"/>${tick()}</svg>`;
// Maskable and Apple icons are full-bleed squares: the platform applies its own mask and corner radius.
const square=scale=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${gradient}<rect width="128" height="128" fill="url(#g)"/>${tick(scale)}</svg>`;
const monochrome=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${tick(.7)}</svg>`;
const jobs=[
  ['icon-192.png',rounded,192],['icon-512.png',rounded,512],
  ['maskable-192.png',square(.7),192],['maskable-512.png',square(.7),512],
  ['monochrome-512.png',monochrome,512],
  ['apple-touch-icon.png',square(.82),180],
  ['favicon-32.png',rounded,32],
];
for(const [name,svg,size] of jobs){await sharp(Buffer.from(svg),{density:Math.ceil(72*size/128)}).resize(size,size).png({compressionLevel:9}).toFile(`${out}/${name}`);console.log(`${out}/${name}`)}
