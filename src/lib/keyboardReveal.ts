/** How far to scroll so a focused field sits inside the visible area. Positive scrolls down. */
export function scrollDeltaToReveal(
  fieldTop: number,
  fieldHeight: number,
  visibleTop: number,
  visibleHeight: number,
  gap = 12
): number {
  if (visibleHeight <= 0) return 0;
  const visibleBottom = visibleTop + visibleHeight;
  const fieldBottom = fieldTop + fieldHeight;
  if (fieldBottom > visibleBottom - gap) return fieldBottom - (visibleBottom - gap);
  if (fieldTop < visibleTop + gap) return fieldTop - (visibleTop + gap);
  return 0;
}
