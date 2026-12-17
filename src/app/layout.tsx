import type {Metadata,Viewport} from 'next';
import {Suspense} from 'react';
import {Instrument_Sans,Geist_Mono} from 'next/font/google';
import {RouteProgress,PointerGlow} from '@/components/motion';
import {SoftIconDefs} from '@/components/icons';
import './globals.css';
// Instrument Sans carries the interface and headlines; Geist Mono sets identifiers and figures.
// globals.css reads them through --font-sans, --font-display and --font-mono.
const sans=Instrument_Sans({subsets:['latin'],display:'swap',variable:'--font-instrument-sans'});
const mono=Geist_Mono({subsets:['latin'],display:'swap',variable:'--font-geist-mono'});
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',manifest:'/manifest.webmanifest'};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#2f6bff'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG" className={`${sans.variable} ${mono.variable}`}><body><SoftIconDefs/><a className="skip-link" href="#main">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense><PointerGlow/>{children}</body></html>}
