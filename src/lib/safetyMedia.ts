// Veil Guard: 100% On-Device Client-Side Nudity / Sensitive Media Classifier
// Inspects decrypted image pixel buffers locally in the browser; never uploads unencrypted images externally.

export type VeilGuardMode = 'off' | 'blur' | 'block';

export interface VeilGuardResult {
  flagged: boolean;
  score: number; // 0..1 overall skin-region ratio
  centralRatio: number; // 0..1 skin ratio inside central 60% crop
  reason: string;
}

function isSkinChromaPixel(r: number, g: number, b: number): boolean {
  // Classic RGB + YCbCr peer-reviewed skin chromaticity bounding rule
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const rgbSkin =
    r > 95 &&
    g > 40 &&
    b > 20 &&
    maxC - minC > 15 &&
    Math.abs(r - g) > 15 &&
    r > g &&
    r > b;
  if (!rgbSkin) return false;

  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;
}

export function analyzeSkinExposurePixels(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): VeilGuardResult {
  if (!width || !height || rgba.length < width * height * 4) {
    return { flagged: false, score: 0, centralRatio: 0, reason: 'Empty pixel buffer' };
  }

  let totalPixels = 0;
  let skinPixels = 0;
  let centralTotal = 0;
  let centralSkin = 0;

  const xMin = Math.floor(width * 0.2);
  const xMax = Math.ceil(width * 0.8);
  const yMin = Math.floor(height * 0.18);
  const yMax = Math.ceil(height * 0.85);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const alpha = rgba[idx + 3];
      if (alpha < 32) continue;

      totalPixels += 1;
      const inCenter = x >= xMin && x <= xMax && y >= yMin && y <= yMax;
      if (inCenter) centralTotal += 1;

      if (isSkinChromaPixel(rgba[idx], rgba[idx + 1], rgba[idx + 2])) {
        skinPixels += 1;
        if (inCenter) centralSkin += 1;
      }
    }
  }

  if (totalPixels === 0) {
    return { flagged: false, score: 0, centralRatio: 0, reason: 'No opaque pixels' };
  }

  const score = skinPixels / totalPixels;
  const centralRatio = centralTotal > 0 ? centralSkin / centralTotal : score;
  const flagged =
    score >= 0.42 || (centralRatio >= 0.48 && score >= 0.3);

  return {
    flagged,
    score: Number(score.toFixed(3)),
    centralRatio: Number(centralRatio.toFixed(3)),
    reason: flagged
      ? 'Veil Guard detected high skin-tone concentration on-device before rendering.'
      : 'No sensitive media heuristic triggered.',
  };
}

export async function analyzeImageSafetyOnDevice(
  dataUrl: string
): Promise<VeilGuardResult> {
  if (
    !dataUrl ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return { flagged: false, score: 0, centralRatio: 0, reason: 'Offscreen unavailable' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 96;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(8, Math.round((img.width || maxDim) * scale));
        const h = Math.max(8, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ flagged: false, score: 0, centralRatio: 0, reason: 'No canvas context' });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const frame = ctx.getImageData(0, 0, w, h);
        resolve(analyzeSkinExposurePixels(frame.data, w, h));
      } catch {
        resolve({ flagged: false, score: 0, centralRatio: 0, reason: 'Inspection skipped' });
      }
    };
    img.onerror = () =>
      resolve({ flagged: false, score: 0, centralRatio: 0, reason: 'Image decode error' });
    img.src = dataUrl;
  });
}
