/**
 * The square close-up of a face, as feature 051 built it for the website (FaceTile.jsx).
 * Pure: a face box (fractions of the photo, 0..1) and the photo's natural size give the
 * width/height/left/top, as percentages of the square tile, for an absolutely positioned
 * image inside an overflow-hidden tile. Never stretched: W/side and H/side keep the photo's
 * own proportions. Returns null while the size or box is unknown or unusable.
 *
 *   side = min(1.4 * max(w*W, h*H), W, H)
 *   left = clamp((x + w/2)*W - side/2, 0, W - side)   top likewise
 */
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

export function faceCrop(box, size) {
  if (!box || !size) return null;
  const { x, y, w, h } = box;
  const { W, H } = size;
  if (!(W > 0) || !(H > 0)) return null;
  const side = Math.min(1.4 * Math.max(w * W, h * H), W, H);
  if (!(side > 0) || !Number.isFinite(side)) return null;
  const left = clamp((x + w / 2) * W - side / 2, 0, W - side);
  const top = clamp((y + h / 2) * H - side / 2, 0, H - side);
  return {
    width: `${(W / side) * 100}%`,
    height: `${(H / side) * 100}%`,
    left: `${(-left / side) * 100}%`,
    top: `${(-top / side) * 100}%`,
  };
}
