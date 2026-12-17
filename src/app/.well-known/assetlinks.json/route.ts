// Digital Asset Links: proves to Android that the Play Store build of PROVEN (a Trusted Web Activity wrapping this
// site) belongs to this domain, so it opens full screen with no browser address bar. See docs/android-app.md.
// ANDROID_PACKAGE_NAME: e.g. app.proven.twa. ANDROID_SHA256_CERT_FINGERPRINTS: comma-separated, from Play Console →
// App integrity → App signing (and your upload key if you sideload test builds).
export const dynamic='force-dynamic';
export function GET(){
  const pkg=process.env.ANDROID_PACKAGE_NAME?.trim();
  const fingerprints=(process.env.ANDROID_SHA256_CERT_FINGERPRINTS||'').split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
  const body=pkg&&fingerprints.length?[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:pkg,sha256_cert_fingerprints:fingerprints}}]:[];
  return Response.json(body,{headers:{'Cache-Control':'public, max-age=3600'}});
}
