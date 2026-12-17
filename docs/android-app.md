# Installing PROVEN as an app

PROVEN is a Progressive Web App (PWA). Once deployed over HTTPS it installs like a store app on every platform,
with its own icon, full-screen window, launcher shortcuts and offline access to recently opened pages.

## What makes it installable

| Piece | File |
| --- | --- |
| Web app manifest (name, icons, colours, start page, shortcuts) | `src/app/manifest.ts` → `/manifest.webmanifest` |
| App icons (regular, maskable, monochrome, Apple) | `public/icons/`, regenerate with `node scripts/generate-icons.mjs` |
| Service worker (offline, fast start-up, auto-update) | `public/sw.js` |
| Registration, "Install" banner, iOS instructions | `src/components/pwa.tsx` (banner in the root layout, panel in Settings) |
| Offline fallback page | `src/app/offline/` |
| Play Store domain verification | `src/app/.well-known/assetlinks.json/route.ts` |

The service worker only registers in production builds (`npm run build && npm start`), and browsers only allow
installation over HTTPS (or `localhost`).

## How people install it

- **Android (Chrome, Edge, Samsung Internet):** PROVEN shows a "Get the PROVEN app" card; tap **Install**. It can
  also be installed from **Settings & privacy → PROVEN app**, or from the browser menu → **Install app**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**. The card explains this on iOS.
- **Windows, macOS, ChromeOS, Linux (Chrome/Edge):** the install icon in the address bar, or the card.

When a new version is deployed, installed apps pick it up the next time they are opened or brought to the foreground.
Signing out clears the pages kept for offline use.

## Publishing on Google Play

Google Play accepts PWAs packaged as a **Trusted Web Activity** (TWA): a small Android app that opens PROVEN full
screen in Chrome, with no address bar. The website stays the single source of truth, so every deploy updates the
Play Store app too.

1. Deploy PROVEN to its production HTTPS domain and check `https://<domain>/manifest.webmanifest` loads.
2. Generate the Android project with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap)
   (`npx @bubblewrap/cli init --manifest https://<domain>/manifest.webmanifest`, then `npx @bubblewrap/cli build`)
   or with [PWABuilder](https://www.pwabuilder.com) → Package for stores → Android.
   Choose a package name such as `app.proven.twa`.
3. Upload the generated `.aab` to the Play Console. Under **Setup → App integrity → App signing**, copy the
   **SHA-256 certificate fingerprint**.
4. Set these environment variables on the production server and redeploy:

   ```
   ANDROID_PACKAGE_NAME=app.proven.twa
   ANDROID_SHA256_CERT_FINGERPRINTS=AB:CD:...   # comma-separate several (Play signing key, upload key)
   ```

5. Confirm `https://<domain>/.well-known/assetlinks.json` lists the package and fingerprint. Without it, the app
   still works but shows a browser address bar at the top.
