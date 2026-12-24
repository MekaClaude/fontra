// Layers can draw outside of the glyph they belong to, so allow for a margin
export function isGlyphInView(positionedGlyph, viewBox, margin) {
  const { x, y, glyph } = positionedGlyph;
  if (glyph?.backgroundImage) {
    return true; // Could be anywhere
  }
  const { xMin, yMin, xMax, yMax } = glyph?.controlBounds ?? {
    xMin: 0,
    yMin: 0,
    xMax: 0,
    yMax: 0,
  };
  return (
    x + Math.min(xMin, 0) - margin <= viewBox.xMax &&
    x + Math.max(xMax, glyph?.xAdvance ?? 0) + margin >= viewBox.xMin &&
    y + Math.min(yMin, 0) - margin <= viewBox.yMax &&
    y + Math.max(yMax, 0) + margin >= viewBox.yMin
  );
}
