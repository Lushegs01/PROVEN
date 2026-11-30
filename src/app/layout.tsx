import type {Metadata,Viewport} from 'next';
import {Inter} from 'next/font/google';
import './globals.css';
// One typeface for every page; globals.css reads it through --font-sans.
const inter=Inter({subsets:['latin'],display:'swap',variable:'--font-inter'});
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',manifest:'/manifest.webmanifest'};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#0b56ae'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG" className={inter.variable}><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>}
