/**
 * Vint Design Hairline 3D Isometric Geometry Kernel (TypeScript port of vint-draw/scripts/hairline-kernel.mjs).
 * Pure orthographic isometric math primitives:
 *   - Rule 09 (radius): outer rounded ring for silhouette + inset innerRing for dim top crease
 *   - Rule 06 (honesty): painter's-algorithm opaque plate occlusion
 *   - Rule 04 (accent): bright focal outline, dim interior creases
 */

export type Pt2 = [number, number]
export type Pt3 = [number, number, number]

export type RingPoint = {
  u: number
  v: number
  nu: number
  nv: number
}

export type IsoCamera = {
  az: number
  k: number
  S: number
  ox: number
  oy: number
}

export const rad = (d: number): number => (d * Math.PI) / 180
export const r2 = (n: number): number => Math.round(n * 100) / 100
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export const poly = (pts: Pt2[]): string =>
  pts.length < 3 ? '' : 'M' + pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join('L') + 'Z'

export const seg = (a: Pt2, b: Pt2): string => `M${r2(a[0])} ${r2(a[1])}L${r2(b[0])} ${r2(b[1])}`

export const openPath = (pts: Pt2[]): string =>
  pts.length < 2 ? '' : 'M' + pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join('L')

/** Build an SVG 2D affine matrix string mapping local (tx, ty) plane onto projected 3D points */
export function planeMatrix(origin: Pt2, rightStep: Pt2, downStep: Pt2): string {
  const a = r2(rightStep[0] - origin[0])
  const b = r2(rightStep[1] - origin[1])
  const c = r2(downStep[0] - origin[0])
  const d = r2(downStep[1] - origin[1])
  const e = r2(origin[0])
  const f = r2(origin[1])
  return `matrix(${a} ${b} ${c} ${d} ${e} ${f})`
}

export function createCamera({
  azDeg = 42,
  k = 0.5,
  scale = 1,
  ox = 0,
  oy = 0,
}: {
  azDeg?: number
  k?: number
  scale?: number
  ox?: number
  oy?: number
} = {}): IsoCamera {
  return { az: rad(azDeg), k, S: scale, ox, oy }
}

export function proj(C: IsoCamera): (x: number, y: number, z: number) => Pt2 {
  const c = Math.cos(C.az)
  const s = Math.sin(C.az)
  const zf = Math.sqrt(1 - C.k * C.k)
  return (x: number, y: number, z: number): Pt2 => {
    const X = x * c - y * s
    const Y = x * s + y * c
    return [C.ox + C.S * X, C.oy + C.S * (Y * C.k - z * zf)]
  }
}

export function fitCamera(C: IsoCamera, pts3d: Pt3[], cx: number, cy: number): IsoCamera {
  C.ox = 0
  C.oy = 0
  const P = proj(C)
  let minX = 1e9
  let maxX = -1e9
  let minY = 1e9
  let maxY = -1e9
  for (const p of pts3d) {
    const q = P(p[0], p[1], p[2])
    if (q[0] < minX) minX = q[0]
    if (q[0] > maxX) maxX = q[0]
    if (q[1] < minY) minY = q[1]
    if (q[1] > maxY) maxY = q[1]
  }
  C.ox = cx - (minX + maxX) / 2
  C.oy = cy - (minY + maxY) / 2
  return C
}

/** 3D rounded rectangle ring with outward normals (nu, nv) */
export function rrect(u0: number, v0: number, u1: number, v1: number, r = 5, n = 6): RingPoint[] {
  const radius = Math.max(0, Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2))
  const out: RingPoint[] = []
  const corners: [number, number, number][] = [
    [u1 - radius, v1 - radius, 0],
    [u0 + radius, v1 - radius, 90],
    [u0 + radius, v0 + radius, 180],
    [u1 - radius, v0 + radius, 270],
  ]
  for (const [cu, cv, a0] of corners) {
    for (let k = 0; k <= n; k++) {
      const a = rad(a0 + (90 * k) / n)
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      out.push({ u: cu + radius * ca, v: cv + radius * sa, nu: ca, nv: sa })
    }
  }
  return out
}

/** Paired outer + inset inner rings (Hairline Rule 09) */
export function rings(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  r = 5,
  inset = 1.4,
  n = 6,
): { outer: RingPoint[]; inner: RingPoint[] } {
  const b = Math.min(inset, Math.max(0, r * 0.45), (u1 - u0) * 0.12, (v1 - v0) * 0.12)
  const outer = rrect(u0, v0, u1, v1, r, n)
  const inner =
    b > 0.15 ? rrect(u0 + b, v0 + b, u1 - b, v1 - b, Math.max(0.5, r - b), n) : outer
  return { outer, inner }
}

/** Fillet any 2D polygon for beveled tabs, notches, or silhouettes */
export function fillet(pts: Pt2[], radii: number | number[], steps = 4): Pt2[] {
  const n = pts.length
  const out: Pt2[] = []
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const r = Array.isArray(radii) ? radii[i] : radii
    const v1x = p0[0] - p1[0]
    const v1y = p0[1] - p1[1]
    const l1 = Math.hypot(v1x, v1y) || 1
    const v2x = p2[0] - p1[0]
    const v2y = p2[1] - p1[1]
    const l2 = Math.hypot(v2x, v2y) || 1
    const d = Math.min(r, l1 * 0.45, l2 * 0.45)
    const ax = p1[0] + (v1x / l1) * d
    const ay = p1[1] + (v1y / l1) * d
    const bx = p1[0] + (v2x / l2) * d
    const by = p1[1] + (v2y / l2) * d
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const mt = 1 - t
      out.push([
        mt * mt * ax + 2 * mt * t * p1[0] + t * t * bx,
        mt * mt * ay + 2 * mt * t * p1[1] + t * t * by,
      ])
    }
  }
  return out
}

/** Monotone chain 2D convex hull */
export function hull(input: Pt2[]): Pt2[] {
  const pts = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Pt2, a: Pt2, b: Pt2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: Pt2[] = []
  const up: Pt2[] = []
  for (const p of pts) {
    while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop()
    lo.push(p)
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop()
    up.push(p)
  }
  lo.pop()
  up.pop()
  return lo.concat(up)
}

export const ringAt = (P: (x: number, y: number, z: number) => Pt2, ring: RingPoint[], z: number): Pt2[] =>
  ring.map((q) => P(q.u, q.v, z))

export function facing(C: IsoCamera): (q: RingPoint) => boolean {
  const s = Math.sin(C.az)
  const c = Math.cos(C.az)
  return (q: RingPoint) => q.nu * s + q.nv * c >= -1e-6
}

export function run(ring: RingPoint[], keep: (q: RingPoint) => boolean): RingPoint[] {
  const n = ring.length
  let start = -1
  for (let i = 0; i < n; i++) {
    if (keep(ring[i]) && !keep(ring[(i + n - 1) % n])) {
      start = i
      break
    }
  }
  if (start < 0) return keep(ring[0]) ? ring.slice() : []
  const out: RingPoint[] = []
  for (let k = 0; k < n && keep(ring[(start + k) % n]); k++) {
    out.push(ring[(start + k) % n])
  }
  return out
}

/** Extrude a 2D ring from z0 to z1 into silhouette hull + inset front top crease */
export function prism(
  P: (x: number, y: number, z: number) => Pt2,
  frontFn: (q: RingPoint) => boolean,
  ring: RingPoint[],
  innerRing: RingPoint[] | null,
  z0: number,
  z1: number,
): { sil: string; crease: string; topPoly: string } {
  const topPts = ringAt(P, ring, z1)
  const botPts = ringAt(P, ring, z0)
  const sil = poly(hull(topPts.concat(botPts)))
  const frontPts = run(innerRing || ring, frontFn)
  const crease = frontPts.length >= 2 ? openPath(ringAt(P, frontPts, z1)) : ''
  const topPoly = poly(topPts)
  return { sil, crease, topPoly }
}
