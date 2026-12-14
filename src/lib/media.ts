// Client-side image compression, Shield-on-Share metadata verification, and bounded audio/video media helpers

export interface ShieldMetadataReport {
  clean: boolean;
  format: 'jpeg' | 'png' | 'unknown';
  byteLength: number;
  appMarkerCount: number;
  exifDetected: boolean;
  gpsDetected: boolean;
  xmpDetected: boolean;
  strippedMarkers: string[];
}

function decodeBase64DataUrlBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function containsAsciiSequence(bytes: Uint8Array, needle: string): boolean {
  const target = Array.from(needle).map((c) => c.charCodeAt(0));
  if (target.length === 0 || bytes.length < target.length) return false;
  outer: for (let i = 0; i <= bytes.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer;
    }
    return true;
  }
  return false;
}

/**
 * Inspects raw JPEG or PNG binary segments to verify whether EXIF, GPS, XMP,
 * APP1-APP15, or ancillary text metadata chunks exist.
 */
export function inspectImageMetadataBytes(
  bytes: Uint8Array
): ShieldMetadataReport {
  const strippedMarkers: string[] = [];
  let appMarkerCount = 0;
  let exifDetected = false;
  let gpsDetected = false;
  let xmpDetected = false;
  let format: 'jpeg' | 'png' | 'unknown' = 'unknown';

  // Check JPEG signature (FF D8)
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'jpeg';
    let pos = 2;
    while (pos + 3 < bytes.length) {
      if (bytes[pos] !== 0xff) break;
      const marker = bytes[pos + 1];
      // Start of Scan (FF DA) or EOI (FF D9): stop scanning header segments
      if (marker === 0xda || marker === 0xd9) break;
      // Standalone markers without length
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        pos += 2;
        continue;
      }
      if (pos + 4 > bytes.length) break;
      const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (segLen < 2) break;
      const segEnd = Math.min(bytes.length, pos + 2 + segLen);
      const segSlice = bytes.subarray(pos + 4, segEnd);

      // APP1..APP15 (E1..EF) & COM (FE)
      if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
        // Ignore pure JFIF APP0 (E0)
        appMarkerCount += 1;
        strippedMarkers.push(
          marker === 0xfe ? 'COM' : `APP${marker - 0xe0}`
        );
        if (containsAsciiSequence(segSlice, 'Exif')) {
          exifDetected = true;
        }
        if (
          containsAsciiSequence(segSlice, 'GPS') ||
          containsAsciiSequence(segSlice, 'Latitude') ||
          containsAsciiSequence(segSlice, 'Longitude')
        ) {
          gpsDetected = true;
        }
        if (
          containsAsciiSequence(segSlice, 'http://ns.adobe.com/xap') ||
          containsAsciiSequence(segSlice, '<x:xmpmeta')
        ) {
          xmpDetected = true;
        }
      }
      pos = segEnd;
    }
  } else if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    format = 'png';
    let pos = 8;
    while (pos + 8 <= bytes.length) {
      const len =
        ((bytes[pos] << 24) >>> 0) |
        (bytes[pos + 1] << 16) |
        (bytes[pos + 2] << 8) |
        bytes[pos + 3];
      const chunkType = String.fromCharCode(
        bytes[pos + 4],
        bytes[pos + 5],
        bytes[pos + 6],
        bytes[pos + 7]
      );
      if (
        chunkType === 'eXIf' ||
        chunkType === 'tEXt' ||
        chunkType === 'zTXt' ||
        chunkType === 'iTXt'
      ) {
        appMarkerCount += 1;
        strippedMarkers.push(chunkType);
        if (chunkType === 'eXIf') exifDetected = true;
        const chunkBody = bytes.subarray(
          pos + 8,
          Math.min(bytes.length, pos + 8 + len)
        );
        if (containsAsciiSequence(chunkBody, 'GPS')) gpsDetected = true;
        if (containsAsciiSequence(chunkBody, 'xmp')) xmpDetected = true;
      }
      if (chunkType === 'IEND') break;
      pos += 12 + len;
    }
  }

  return {
    clean: !exifDetected && !gpsDetected && !xmpDetected && appMarkerCount === 0,
    format,
    byteLength: bytes.length,
    appMarkerCount,
    exifDetected,
    gpsDetected,
    xmpDetected,
    strippedMarkers,
  };
}

export function inspectImageMetadataDataUrl(
  dataUrl: string
): ShieldMetadataReport {
  return inspectImageMetadataBytes(decodeBase64DataUrlBytes(dataUrl));
}

export async function compressImageFile(
  file: File,
  maxDimension = 1100,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        // Pixel-only canvas rasterization strips EXIF, GPS, IPTC, XMP, and camera headers
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export async function shieldImageBeforeShare(
  file: File,
  maxDimension = 1100,
  quality = 0.78
): Promise<{
  dataUrl: string;
  beforeReport: ShieldMetadataReport;
  afterReport: ShieldMetadataReport;
}> {
  const originalBuffer = new Uint8Array(await file.arrayBuffer());
  const beforeReport = inspectImageMetadataBytes(originalBuffer);
  const dataUrl = await compressImageFile(file, maxDimension, quality);
  const afterReport = inspectImageMetadataDataUrl(dataUrl);
  if (!afterReport.clean) {
    throw new Error('Shield-on-Share verification failed: residual metadata detected.');
  }
  return { dataUrl, beforeReport, afterReport };
}

export async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
        const sy = Math.max(0, Math.floor((img.height - minSide) / 2));

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 90000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.56);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid photo selected'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read photo'));
    reader.readAsDataURL(file);
  });
}

export async function readBoundedVideoFile(file: File): Promise<string> {
  // Keep under Firestore 1 MiB ceiling (max ~560 KB raw -> ~750 KB base64)
  if (file.size > 560 * 1024) {
    throw new Error('Video exceeds 560 KB compressed Moment limit. Try a shorter clip or photo.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read video file'));
    reader.readAsDataURL(file);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode audio recording'));
    reader.readAsDataURL(blob);
  });
}

export function formatShortTime(value: unknown): string {
  const date = toDateSafe(value);
  if (!date) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function toDateSafe(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    typeof (value as { seconds: number }).seconds === 'number'
  ) {
    return new Date((value as { seconds: number }).seconds * 1000);
  }
  return null;
}

export function toEpochMs(value: unknown): number {
  const d = toDateSafe(value);
  return d ? d.getTime() : 0;
}
