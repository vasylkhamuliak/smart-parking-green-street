import { PHOTO_LIMITS, type PhotoPlacement } from '@spgs/shared';
import type { Point } from '@spgs/yard';

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });

/** Draws the picture anew, scaled and compressed until it fits the limits. Metadata stays behind. */
export async function shrink(file: Blob): Promise<{ image: string; width: number }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  let side: number = PHOTO_LIMITS.side;
  for (let quality = 0.85; quality > 0.2; quality -= 0.1, side = Math.round(side * 0.85)) {
    const ratio = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= PHOTO_LIMITS.bytes) {
      bitmap.close();
      return { image: (await dataUrl(blob)).split(',')[1]!, width: canvas.width };
    }
  }
  bitmap.close();
  throw new Error('The picture does not fit the limits');
}

/** Scales the photo so that two points on it are as far apart as in the yard. The first point stays put. */
export function rescale(placement: PhotoPlacement, [a, b]: [Point, Point], metres: number): PhotoPlacement {
  const factor = metres / Math.hypot(b.x - a.x, b.y - a.y);
  return {
    ...placement,
    x: a.x + (placement.x - a.x) * factor,
    y: a.y + (placement.y - a.y) * factor,
    metresPerPixel: placement.metresPerPixel * factor,
  };
}
