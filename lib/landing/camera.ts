// =============================================================================
// The landing page's press-box camera (Jed's demo, Dec 3). The booth is one
// 1280x720 picture; the camera scales it to cover the hero and keeps a focus
// point centred without showing past its edges. The laptop's board is laid
// onto the picture's laptop screen with a perspective (matrix3d) transform.
// Pure numbers, so they're tested without a browser.
// =============================================================================

/** The booth picture's own size. */
export const IMAGE_W = 1280;
export const IMAGE_H = 720;

/** Where the laptop's screen is in the booth picture: top left, top right, bottom right, bottom left. */
export const LAPTOP_QUAD: Quad = [
  [895, 340],
  [1211, 342],
  [1189, 550],
  [868, 507],
];

export type Point = readonly [number, number];
export type Quad = readonly [Point, Point, Point, Point];

export type Camera = { tx: number; ty: number; s: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The picture scaled to cover a `w` x `h` box (times `zoom`), moved so the
 * focus point (fx, fy, as fractions of the picture) sits as near the centre as
 * the picture's edges allow.
 */
export function camera(w: number, h: number, fx: number, fy: number, zoom: number): Camera {
  const s = Math.max(w / IMAGE_W, h / IMAGE_H) * zoom;
  const width = IMAGE_W * s;
  const height = IMAGE_H * s;
  return { tx: clamp(w / 2 - fx * width, w - width, 0), ty: clamp(h / 2 - fy * height, h - height, 0), s };
}

export const cameraTransform = (c: Camera) => `translate3d(${c.tx.toFixed(2)}px,${c.ty.toFixed(2)}px,0) scale(${c.s.toFixed(5)})`;

/**
 * The matrix3d that maps a `w` x `h` box (origin top left) onto the quad: its
 * corners land on the quad's four points.
 */
export function quadMatrix(w: number, h: number, q: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  return [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
}

export const matrix3d = (m: number[]) => `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;

/** Where a point of the box lands under the matrix (what the browser draws). */
export function project(m: number[], x: number, y: number): [number, number] {
  const X = m[0] * x + m[4] * y + m[12];
  const Y = m[1] * x + m[5] * y + m[13];
  const W = m[3] * x + m[7] * y + m[15];
  return [X / W, Y / W];
}
