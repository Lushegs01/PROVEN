/** Cache-busting URL for a profile photo; the stored file name changes with every upload. Safe for client code. */
export function avatarUrl(userId:string|null|undefined,path:string|null|undefined){if(!userId||!path)return null;const version=path.split('/').pop()?.replace(/\.webp$/,'')??'';return `/api/avatar/${userId}?v=${version}`}
