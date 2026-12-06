type Crop = { x: number; y: number; w: number; h: number };

/**
 * Stored pins are 0-100 on the original photo.
 * Baked looks (an original file exists) show the crop, so the pin moves into that window.
 */
export function pinFramePercent(
  tag: { x: number; y: number },
  look: { crop?: Crop; images?: { original?: string } },
): { x: number; y: number; visible: boolean } {
  const crop = look.crop;
  const baked = Boolean(look.images?.original);
  if (baked && crop && crop.w > 0 && crop.h > 0) {
    const x = ((tag.x / 100 - crop.x) / crop.w) * 100;
    const y = ((tag.y / 100 - crop.y) / crop.h) * 100;
    const visible = x >= -0.5 && x <= 100.5 && y >= -0.5 && y <= 100.5;
    return { x, y, visible };
  }
  const visible = tag.x >= 0 && tag.x <= 100 && tag.y >= 0 && tag.y <= 100;
  return { x: tag.x, y: tag.y, visible };
}
