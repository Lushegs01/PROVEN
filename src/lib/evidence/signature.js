// Recognises evidence files by their leading bytes ("magic numbers"), never by name or browser-reported type.
// Plain JavaScript so the Next.js app, the browser and scripts/worker.mjs share one implementation.

/** Bytes needed from the start of a file to identify every accepted format. */
export const SIGNATURE_BYTES = 1024;

const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);
const QUICKTIME_ATOMS = new Set(['moov', 'mdat', 'wide', 'free', 'skip', 'pnot']);

/** The ISO base media "ftyp" brand at bytes 8-12, or null when the file is not an ISO media container. */
function ftypBrand(bytes) {
  return bytes.length >= 12 && ascii(bytes, 4, 8) === 'ftyp' ? ascii(bytes, 8, 12) : null;
}

/**
 * Whether the bytes are consistent with the declared canonical MIME type.
 * @param {string} mime canonical MIME type (see formats.ts)
 * @param {Uint8Array} bytes at least the first SIGNATURE_BYTES of the file (or the whole file if shorter)
 * @returns {boolean}
 */
export function signatureMatches(mime, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return false;
  const brand = ftypBrand(bytes);
  switch (mime) {
    case 'application/pdf': {
      // The PDF header may follow a few junk bytes; readers accept it within the first 1024.
      const head = ascii(bytes, 0, Math.min(bytes.length, SIGNATURE_BYTES));
      return head.includes('%PDF-');
    }
    case 'image/png':
      return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
    case 'image/jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/webp':
      return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP';
    case 'image/heic':
      return brand !== null && HEIF_BRANDS.has(brand);
    case 'video/mp4':
    case 'audio/mp4':
      return brand !== null && !HEIF_BRANDS.has(brand) && brand !== 'qt  ';
    case 'video/quicktime':
      return (brand !== null && !HEIF_BRANDS.has(brand)) || (bytes.length >= 8 && QUICKTIME_ATOMS.has(ascii(bytes, 4, 8)));
    case 'video/webm':
    case 'audio/webm':
      return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    case 'audio/mpeg':
      return ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    case 'audio/wav':
      return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE';
    default:
      return false;
  }
}
