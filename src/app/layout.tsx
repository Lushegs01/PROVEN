import type {Metadata,Viewport} from 'next';
import {Suspense} from 'react';
import {Geist,Geist_Mono,Instrument_Serif} from 'next/font/google';
import {RouteProgress,PointerGlow} from '@/components/motion';
import {AppInstall} from '@/components/pwa';
import './globals.css';
// Geist carries the interface, Instrument Serif adds editorial accents to headlines, Geist Mono sets identifiers and figures.
// globals.css reads them through --font-sans, --font-display and --font-mono.
const sans=Geist({subsets:['latin'],display:'swap',variable:'--font-geist'});
const mono=Geist_Mono({subsets:['latin'],display:'swap',variable:'--font-geist-mono'});
const serif=Instrument_Serif({subsets:['latin'],weight:'400',style:['normal','italic'],display:'swap',variable:'--font-instrument'});
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',applicationName:'PROVEN',
  // app/manifest.ts is linked automatically; these cover iOS, which reads its own tags for home-screen apps.
  appleWebApp:{capable:true,title:'PROVEN',statusBarStyle:'default'},formatDetection:{telephone:false},
  icons:{icon:[{url:'/icon.svg',type:'image/svg+xml'},{url:'/icons/favicon-32.png',sizes:'32x32',type:'image/png'}],apple:[{url:'/icons/apple-touch-icon.png',sizes:'180x180'}]}};
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#2f6bff'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG" className={`${sans.variable} ${mono.variable} ${serif.variable}`}><body><a className="skip-link" href="#main">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense><PointerGlow/>{children}<AppInstall/></body></html>}
