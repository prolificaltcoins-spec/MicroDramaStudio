/**
 * Client-side image downscaling. Rendered stills and reference images are
 * stored and transmitted as base64 data URLs; uncompressed they reach several
 * megabytes, which exceeds edge-function request limits and bloats project
 * saves. Downscaling to a bounded dimension keeps quality while cutting size
 * by ~5-10x.
 */

export function dataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.length - idx - 1 : dataUrl.length;
}

/**
 * Downscales a base64 data URL image to at most maxDim pixels on its longest
 * side, re-encoding as JPEG at the given quality. Returns the input unchanged
 * when it is already small enough or the browser cannot decode it.
 */
export async function downscaleDataUrl(dataUrl: string, maxDim: number, quality = 0.85): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (longest <= maxDim && dataUrl.startsWith('data:image/jpeg')) return dataUrl;

    const scale = longest > maxDim ? maxDim / longest : 1;
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', quality);
    return out.length < dataUrl.length ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });
}

/** Wraps bare base64 (no data: prefix) into a data URL for display or decode. */
export function toDataUrl(base64: string, mime = 'image/png'): string {
  return base64.startsWith('data:') ? base64 : `data:${mime};base64,${base64}`;
}

/**
 * Compresses a stored image (bare base64 or data URL) for persistence.
 * Returns the base64 payload and its mime type; when the input is already
 * small it is returned untouched with its original mime type.
 */
export async function compressStoredImage(imageData: string, mimeType = 'image/png'): Promise<{ imageData: string; mimeType: string }> {
  const compressed = await downscaleDataUrl(toDataUrl(imageData, mimeType), 1024, 0.8);
  const m = compressed.match(/^data:(.+?);base64,(.*)$/);
  if (m && m[2] !== imageData) return { imageData: m[2], mimeType: m[1] };
  return { imageData, mimeType };
}
