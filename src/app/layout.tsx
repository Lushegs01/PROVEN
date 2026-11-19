import type {Metadata,Viewport} from 'next';
import './globals.css';
export const metadata:Metadata={title:{default:'PROVEN — Your work. Your proof. Your future.',template:'%s · PROVEN'},description:'Build a portable professional identity through your work, evidence and independently verified achievements.',manifest:'/manifest.webmanifest'};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#164d3f'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-NG"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>}
