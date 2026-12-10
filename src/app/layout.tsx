import type {Metadata,Viewport} from 'next';
import {Suspense} from 'react';
import {Geist,Geist_Mono,Instrument_Serif} from 'next/font/google';
import {RouteProgress,PointerGlow} from '@/components/motion';
import './globals.css';
// Geist carries the interface, Instrument Serif adds editorial accents to headlines, Geist Mono sets identifiers and figures.
// globals.css reads them through --font-sans, --font-display and --font-mono.
const sans=Geist({subsets:['latin'],display:'swap',variable:'--font-geist'});
const mono=Geist_Mono({subsets:['latin'],display:'swap',variable:'--font-geist-mono'});
const serif=Instrument_Serif({subsets:['latin'],weight:'400',style:['normal','italic'],display:'swap',variable:'--font-instrument'});
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',manifest:'/manifest.webmanifest'};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#2f6bff'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG" className={`${sans.variable} ${mono.variable} ${serif.variable}`}><body><a className="skip-link" href="#main">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense><PointerGlow/>{children}</body></html>}
