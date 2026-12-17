import type {MetadataRoute} from 'next';

// Served at /manifest.webmanifest and linked from every page by Next.js. This is what lets Android, desktop
// Chrome/Edge and iOS install PROVEN as an app with its own icon, window and launcher shortcuts.
const icon=(src:string,sizes:string,purpose:'any'|'maskable'|'monochrome'='any')=>({src,sizes,type:'image/png',purpose});
export default function manifest():MetadataRoute.Manifest{
  return {
    id:'/',
    name:'PROVEN — Professional Identity',
    short_name:'PROVEN',
    description:'Build a portable professional identity through your work, evidence and independently verified achievements.',
    start_url:'/workspace?source=app',
    scope:'/',
    display:'standalone',
    display_override:['standalone','minimal-ui'],
    orientation:'any',
    background_color:'#1d4fe6',
    theme_color:'#2f6bff',
    lang:'en-NG',
    dir:'ltr',
    categories:['business','productivity','education'],
    prefer_related_applications:false,
    launch_handler:{client_mode:['navigate-existing','auto']},
    icons:[
      icon('/icons/icon-192.png','192x192'),
      icon('/icons/icon-512.png','512x512'),
      icon('/icons/maskable-192.png','192x192','maskable'),
      icon('/icons/maskable-512.png','512x512','maskable'),
      icon('/icons/monochrome-512.png','512x512','monochrome'),
    ],
    shortcuts:[
      {name:'Add to your journey',short_name:'Add record',url:'/workspace/journey/new?source=shortcut',icons:[icon('/icons/icon-192.png','192x192')]},
      {name:'Evidence',url:'/workspace/evidence?source=shortcut',icons:[icon('/icons/icon-192.png','192x192')]},
      {name:'Notifications',url:'/workspace/notifications?source=shortcut',icons:[icon('/icons/icon-192.png','192x192')]},
      {name:'My profile',short_name:'Profile',url:'/workspace/profile?source=shortcut',icons:[icon('/icons/icon-192.png','192x192')]},
    ],
  };
}
