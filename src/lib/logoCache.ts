/**
 * Device Internal Storage Cache for the Official Barangay Logo
 *
 * Persists ONLY the lightweight barangay seal image in localStorage so mobile
 * (and desktop) devices render the login screen & header seal instantaneously
 * on subsequent visits without re-downloading the logo over the network.
 */

export const BARANGAY_LOGO_CACHE_KEY = 'bpms_device_barangay_logo_v1';

const MAX_INLINE_LOGO_CHARS = 450_000;

export interface CachedBarangayLogo {
  /** Deterministic fingerprint of the source logoUrl from server/settings */
  fingerprint: string;
  /** Inline data:image/... string (or fallback URL) saved in device storage */
  dataUrl: string;
  cachedAt: number;
}

/**
 * Fast, deterministic FNV-1a fingerprint (matches server-side handleSyncStatus).
 */
export function computeLogoFingerprint(logoUrl: string): string {
  const input = (logoUrl || '').trim();
  if (!input) return '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${input.length}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function readCachedBarangayLogo(): CachedBarangayLogo | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(BARANGAY_LOGO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedBarangayLogo>;
    if (
      typeof parsed?.fingerprint === 'string' &&
      parsed.fingerprint.length > 0 &&
      typeof parsed?.dataUrl === 'string' &&
      parsed.dataUrl.length > 0
    ) {
      return {
        fingerprint: parsed.fingerprint,
        dataUrl: parsed.dataUrl,
        cachedAt: Number(parsed.cachedAt || 0),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearCachedBarangayLogo(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(BARANGAY_LOGO_CACHE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

function writeCachedBarangayLogo(entry: CachedBarangayLogo): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(BARANGAY_LOGO_CACHE_KEY, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

function optimizeImageDataUrl(
  src: string,
  maxDim = 384,
  mime: 'image/png' | 'image/webp' | 'image/jpeg' = 'image/png',
  quality = 0.88
): Promise<string> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(src);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || maxDim;
        const h = img.naturalHeight || img.height || maxDim;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const out = mime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL(mime, quality);
        resolve(out && out.startsWith('data:image/') ? out : src);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : null;
      resolve(res && res.startsWith('data:image/') ? res : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

/**
 * Ensures the given barangay logo is stored in device internal storage.
 * - If already cached (by source fingerprint or exact cached dataUrl), returns immediately without network work.
 * - If it is a remote/relative URL, downloads it once and converts it to an inline data URL saved on-device.
 * - If it is an oversized data URL, optimizes it cleanly to fit well within mobile localStorage limits.
 */
export async function cacheBarangayLogoInDeviceStorage(
  logoUrl: string,
  knownFingerprint?: string
): Promise<CachedBarangayLogo | null> {
  const cleanUrl = (logoUrl || '').trim();
  if (!cleanUrl) return null;

  const existing = readCachedBarangayLogo();
  const fingerprint = (knownFingerprint || '').trim() || computeLogoFingerprint(cleanUrl);

  if (existing && (existing.dataUrl === cleanUrl || existing.fingerprint === fingerprint)) {
    return existing;
  }

  let dataUrlToStore = cleanUrl;

  if (cleanUrl.startsWith('data:image/')) {
    if (cleanUrl.length > MAX_INLINE_LOGO_CHARS) {
      const webp = await optimizeImageDataUrl(cleanUrl, 384, 'image/webp', 0.88);
      if (webp.length <= MAX_INLINE_LOGO_CHARS) {
        dataUrlToStore = webp;
      } else {
        dataUrlToStore = await optimizeImageDataUrl(cleanUrl, 320, 'image/jpeg', 0.84);
      }
    }
  } else {
    // External or relative URL: fetch once and convert into an offline-ready inline data URL
    try {
      const res = await fetch(cleanUrl, { mode: 'cors', credentials: 'same-origin' });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.type.startsWith('image/')) {
          const inline = await blobToDataUrl(blob);
          if (inline) {
            dataUrlToStore =
              inline.length > MAX_INLINE_LOGO_CHARS
                ? await optimizeImageDataUrl(inline, 384, 'image/webp', 0.88)
                : inline;
          }
        }
      }
    } catch {
      // Fallback: try canvas conversion via CORS-enabled Image element
      const canvasUrl = await optimizeImageDataUrl(cleanUrl, 384, 'image/png');
      if (canvasUrl.startsWith('data:image/')) {
        dataUrlToStore =
          canvasUrl.length > MAX_INLINE_LOGO_CHARS
            ? await optimizeImageDataUrl(canvasUrl, 320, 'image/jpeg', 0.84)
            : canvasUrl;
      }
    }
  }

  let entry: CachedBarangayLogo = {
    fingerprint,
    dataUrl: dataUrlToStore,
    cachedAt: Date.now(),
  };

  if (writeCachedBarangayLogo(entry)) {
    return entry;
  }

  // Quota fallback: re-encode more compactly if device localStorage is tight
  if (dataUrlToStore.startsWith('data:image/')) {
    const compact = await optimizeImageDataUrl(dataUrlToStore, 256, 'image/jpeg', 0.78);
    entry = {
      fingerprint,
      dataUrl: compact,
      cachedAt: Date.now(),
    };
    if (writeCachedBarangayLogo(entry)) {
      return entry;
    }
  }

  return entry;
}
