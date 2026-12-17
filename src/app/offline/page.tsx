import type {Metadata} from 'next';
import {Logo} from '@/components/ui';
import {Retry} from './retry';
// Kept by the service worker and shown when a page that was never opened before is requested without a connection.
export const dynamic='force-static';
export const metadata:Metadata={title:'Offline',robots:{index:false}};
export default function Offline(){return <main id="main" className="panel not-found offline-page"><Logo/><h1>You’re offline</h1><p className="muted">PROVEN can’t reach the internet right now. Pages you opened recently are still available; everything else will load as soon as you reconnect.</p><Retry/></main>}
