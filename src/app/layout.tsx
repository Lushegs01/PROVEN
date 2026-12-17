import type {Metadata,Viewport} from 'next';
import {Suspense} from 'react';
import {Instrument_Sans,Geist_Mono} from 'next/font/google';
import {RouteProgress,PointerGlow} from '@/components/motion';
import {SoftIconDefs} from '@/components/icons';
import {AppInstall} from '@/components/pwa';
import {Splash} from '@/components/splash';
import './globals.css';
// Instrument Sans carries the interface and headlines; Geist Mono sets identifiers and figures.
// globals.css reads them through --font-sans, --font-display and --font-mono.
const sans=Instrument_Sans({subsets:['latin'],display:'swap',variable:'--font-instrument-sans'});
const mono=Geist_Mono({subsets:['latin'],display:'swap',variable:'--font-geist-mono'});
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',applicationName:'PROVEN',
  // app/manifest.ts is linked automatically; these cover iOS, which reads its own tags for home-screen apps.
  appleWebApp:{capable:true,title:'PROVEN',statusBarStyle:'default'},formatDetection:{telephone:false},
  icons:{icon:[{url:'/icon.svg',type:'image/svg+xml'},{url:'/icons/favicon-32.png',sizes:'32x32',type:'image/png'}],apple:[{url:'/icons/apple-touch-icon.png',sizes:'180x180'}]}};
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#2f6bff'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning><body><Splash/><SoftIconDefs/><a className="skip-link" href="#main">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense><PointerGlow/>{children}<AppInstall/></body></html>}
