import { sha256Hex } from '../security/crypto';

/**
 * Compresses an uploaded receipt image client-side to max 1080px JPEG (~80-150 KB)
 * and computes its SHA-256 hash for space-efficient backup deduplication.
 */
export async function compressReceiptImage(
  file: File
): Promise<{ dataUrl: string; hash: string; sizeBytes: number }> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1080;
  let { width, height } = bitmap;

  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  const hash = await sha256Hex(dataUrl);
  const sizeBytes = Math.round((dataUrl.length * 3) / 4);

  return { dataUrl, hash, sizeBytes };
}
