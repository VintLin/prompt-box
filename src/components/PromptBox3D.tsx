import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PromptCard, PromptCategory } from '../data/prompts'
import {
  clamp,
  createCamera,
  fillet,
  fitCamera,
  openPath,
  planeMatrix,
  poly,
  proj,
  r2,
  seg,
  type Pt2,
  type Pt3,
} from '../lib/hairlineKernel'

const TRAY_WINDOW = 7

const CATEGORY_TINT: Record<PromptCategory, string> = {
  Repository: 'var(--accent-blue-fill)',
  Evidence: 'var(--accent-emerald-fill)',
  Vocabulary: 'var(--accent-violet-fill)',
  'Personal agent': 'var(--accent-amber-fill)',
  Automation: 'var(--accent-rose-fill)',
}

const CATEGORY_TEXT: Record<PromptCategory, string> = {
  Repository: 'var(--accent-blue-text)',
  Evidence: 'var(--accent-emerald-text)',
  Vocabulary: 'var(--accent-violet-text)',
  'Personal agent': 'var(--accent-amber-text)',
  Automation: 'var(--accent-rose-text)',
}

// Shared physical box geometry (single source of truth, Gate 2 zContact)
const BOX = {
  x0: -84,
  x1: 84,
  y0: -70,
  y1: 70,
  z0: 0,
  zFloor: 7, // zContact: inner cavity floor where all cards rest
  zWall: 56,
  wallT: 6,
  notchHalfW: 22,
  notchDepth: 13,
} as const

const CARD = {
  x0: -75,
  x1: 75,
  width: 150,
  height: 96,
  tabHeight: 12,
  tabWidth: 52,
  thickness: 1.6,
  leanRad: (-10 * Math.PI) / 180,
  hoverLift: 44,
  selectedLift: 28,
} as const

const VIEW_W = 620
const VIEW_H = 470

function buildCamera() {
  const cam = createCamera({ azDeg: 30, k: 0.48, scale: 1.88 })
  const bounds: Pt3[] = [
    [BOX.x0, BOX.y0, BOX.z0],
    [BOX.x1, BOX.y0, BOX.z0],
    [BOX.x0, BOX.y1, BOX.z0],
    [BOX.x1, BOX.y1, BOX.z0],
    [BOX.x0, BOX.y0, BOX.zFloor + CARD.height + CARD.tabHeight + CARD.hoverLift],
    [BOX.x1, BOX.y1, BOX.zWall],
  ]
  fitCamera(cam, bounds, VIEW_W / 2, VIEW_H / 2 + 12)
  return cam
}

/** Map a 2D point (u along card width, h along card height) onto a leaning 3D card plane */
function cardPoint(
  P: (x: number, y: number, z: number) => Pt2,
  u: number,
  h: number,
  yBase: number,
  lift: number,
  dy = 0,
): Pt2 {
  const sinL = Math.sin(CARD.leanRad)
  const cosL = Math.cos(CARD.leanRad)
  const y = yBase + dy + h * sinL
  const z = BOX.zFloor + lift + h * cosL
  return P(u, y, z)
}

/** Wrap prompt text into clean short lines that fit inside the 3D card surface */
function wrapPromptLines(text: string, maxChars: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const words = normalized.split(' ')
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxChars) {
      current = candidate
    } else {
      if (current) {
        lines.push(current)
        if (lines.length === maxLines) {
          lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxChars - 1)}…`
          return lines
        }
      }
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  return lines
}

function truncateLine(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text
}

/** Build a card silhouette polygon with a staggered beveled index tab on top */
function buildCardOutline2D(tabSlot: number): { outline: Pt2[]; t0: number; t1: number } {
  const { x0, x1, height: H, tabHeight: TH, tabWidth: TW } = CARD
  const span = x1 - x0 - 16
  const slotStep = (span - TW) / 2
  const t0 = x0 + 8 + tabSlot * slotStep
  const t1 = t0 + TW
  const bevel = 4.5

  const raw: Pt2[] = [
    [x0, 0],
    [x1, 0],
    [x1, H],
    [t1 + bevel, H],
    [t1, H + TH],
    [t0, H + TH],
    [t0 - bevel, H],
    [x0, H],
  ]
  return { outline: fillet(raw, [2, 2, 3, 2, 2.5, 2.5, 2, 3], 3), t0, t1 }
}

/** Build the near front wall face with a curved U-shaped finger-pull notch */
function buildFrontWallFace(
  P: (x: number, y: number, z: number) => Pt2,
  yPlane: number,
  xLeft: number,
  xRight: number,
): string {
  const { z0, zWall, notchHalfW: nw, notchDepth: nd } = BOX
  const pts: Pt2[] = [
    P(xLeft, yPlane, z0),
    P(xRight, yPlane, z0),
    P(xRight, yPlane, zWall),
    P(nw + 4, yPlane, zWall),
  ]
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI
    const nx = Math.cos(a) * nw
    const nz = zWall - Math.sin(a) * nd
    pts.push(P(nx, yPlane, nz))
  }
  pts.push(P(-nw - 4, yPlane, zWall), P(xLeft, yPlane, zWall))
  return poly(pts)
}

/** Build the top rim strip of the near front wall (left and right of the U-notch) */
function buildFrontWallRims(P: (x: number, y: number, z: number) => Pt2): {
  leftRim: string
  rightRim: string
  notchInnerWall: string
  notchEdge: string
} {
  const { x0, x1, y1, zWall, wallT, notchHalfW: nw, notchDepth: nd } = BOX
  const yIn = y1 - wallT

  const leftRim = poly([
    P(x0, y1, zWall),
    P(-nw - 4, y1, zWall),
    P(-nw - 4, yIn, zWall),
    P(x0 + wallT, yIn, zWall),
  ])

  const rightRim = poly([
    P(nw + 4, y1, zWall),
    P(x1, y1, zWall),
    P(x1 - wallT, yIn, zWall),
    P(nw + 4, yIn, zWall),
  ])

  const frontCurve: Pt2[] = []
  const backCurve: Pt2[] = []
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI
    const nx = Math.cos(a) * nw
    const nz = zWall - Math.sin(a) * nd
    frontCurve.push(P(nx, y1, nz))
    backCurve.push(P(nx, yIn, nz))
  }
  const notchInnerWall = poly([...frontCurve, ...backCurve.slice().reverse()])
  const notchEdge = openPath(backCurve)

  return { leftRim, rightRim, notchInnerWall, notchEdge }
}

type PromptBox3DProps = {
  prompts: PromptCard[]
  totalCount: number
  hoveredId: string | null
  selectedId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}

export function PromptBox3D({
  prompts,
  totalCount,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
}: PromptBox3DProps) {
  const [windowStart, setWindowStart] = useState(0)
  const maxStart = Math.max(0, prompts.length - TRAY_WINDOW)
  const safeStart = clamp(windowStart, 0, maxStart)

  useEffect(() => {
    setWindowStart((prev) => clamp(prev, 0, Math.max(0, prompts.length - TRAY_WINDOW)))
  }, [prompts.length])

  const trayCards = useMemo(
    () => prompts.slice(safeStart, safeStart + TRAY_WINDOW),
    [prompts, safeStart],
  )

  const camera = useMemo(() => buildCamera(), [])
  const P = useMemo(() => proj(camera), [camera])

  // Smooth exponential damping for 3D card lift (vint-draw hairline-figures spec)
  const [lifts, setLifts] = useState<Record<string, number>>({})
  const liftsRef = useRef<Record<string, number>>({})
  const rafRef = useRef<number>(0)

  useEffect(() => {
    const targets: Record<string, number> = {}
    for (const card of trayCards) {
      if (card.id === hoveredId) {
        targets[card.id] = CARD.hoverLift
      } else if (card.id === selectedId) {
        targets[card.id] = CARD.selectedLift
      } else {
        targets[card.id] = 0
      }
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced) {
      liftsRef.current = targets
      setLifts(targets)
      return
    }

    let lastTime = 0
    const step = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
      lastTime = now
      const rate = 1 - Math.exp(-16 * dt)

      const next: Record<string, number> = {}
      let moving = false
      for (const card of trayCards) {
        const cur = liftsRef.current[card.id] ?? 0
        const tgt = targets[card.id] ?? 0
        const delta = tgt - cur
        if (Math.abs(delta) > 0.08) {
          next[card.id] = cur + delta * rate
          moving = true
        } else {
          next[card.id] = tgt
        }
      }

      liftsRef.current = next
      setLifts(next)

      if (moving) {
        rafRef.current = window.requestAnimationFrame(step)
      } else {
        rafRef.current = 0
      }
    }

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    rafRef.current = window.requestAnimationFrame(step)

    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
    }
  }, [trayCards, hoveredId, selectedId])

  // Static 3D tray geometry (memoized)
  const boxGeom = useMemo(() => {
    const { x0, x1, y0, y1, z0, zFloor, zWall, wallT } = BOX
    const xIn0 = x0 + wallT
    const xIn1 = x1 - wallT
    const yIn0 = y0 + wallT
    const yIn1 = y1 - wallT

    const groundOutline = poly([
      P(x0 - 4, y0 - 4, z0),
      P(x1 + 4, y0 - 4, z0),
      P(x1 + 4, y1 + 4, z0),
      P(x0 - 4, y1 + 4, z0),
    ])

    const backWallOuter = poly([
      P(x0, y0, z0),
      P(x1, y0, z0),
      P(x1, y0, zWall),
      P(x0, y0, zWall),
    ])
    const backWallInner = poly([
      P(xIn0, yIn0, zFloor),
      P(xIn1, yIn0, zFloor),
      P(xIn1, yIn0, zWall),
      P(xIn0, yIn0, zWall),
    ])
    const backWallTop = poly([
      P(x0, y0, zWall),
      P(x1, y0, zWall),
      P(xIn1, yIn0, zWall),
      P(xIn0, yIn0, zWall),
    ])

    const leftWallOuter = poly([
      P(x0, y0, z0),
      P(x0, y1, z0),
      P(x0, y1, zWall),
      P(x0, y0, zWall),
    ])
    const leftWallInner = poly([
      P(xIn0, yIn0, zFloor),
      P(xIn0, yIn1, zFloor),
      P(xIn0, yIn1, zWall),
      P(xIn0, yIn0, zWall),
    ])
    const leftWallTop = poly([
      P(x0, y0, zWall),
      P(xIn0, yIn0, zWall),
      P(xIn0, yIn1, zWall),
      P(x0, y1, zWall),
    ])

    const cavityFloor = poly([
      P(xIn0, yIn0, zFloor),
      P(xIn1, yIn0, zFloor),
      P(xIn1, yIn1, zFloor),
      P(xIn0, yIn1, zFloor),
    ])

    const rightWallOuter = poly([
      P(x1, y0, z0),
      P(x1, y1, z0),
      P(x1, y1, zWall),
      P(x1, y0, zWall),
    ])
    const rightWallTop = poly([
      P(x1, y0, zWall),
      P(x1, y1, zWall),
      P(xIn1, yIn1, zWall),
      P(xIn1, yIn0, zWall),
    ])

    const frontWallFace = buildFrontWallFace(P, y1, x0, x1)
    const frontRims = buildFrontWallRims(P)

    const labelOuter = poly([
      P(-30, y1, 14),
      P(30, y1, 14),
      P(30, y1, 33),
      P(-30, y1, 33),
    ])
    const labelInner = poly([
      P(-26, y1, 17),
      P(26, y1, 17),
      P(26, y1, 30),
      P(-26, y1, 30),
    ])
    const labelLine1 = seg(P(-16, y1, 25.5), P(16, y1, 25.5))
    const labelLine2 = seg(P(-10, y1, 21), P(10, y1, 21))
    const rivetLeft = P(-27.5, y1, 23.5)
    const rivetRight = P(27.5, y1, 23.5)

    const frontCornerCrease = seg(P(x1, y1, z0), P(x1, y1, zWall))
    const leftCornerCrease = seg(P(x0, y1, z0), P(x0, y1, zWall))

    return {
      groundOutline,
      backWallOuter,
      backWallInner,
      backWallTop,
      leftWallOuter,
      leftWallInner,
      leftWallTop,
      cavityFloor,
      rightWallOuter,
      rightWallTop,
      frontWallFace,
      frontRims,
      labelOuter,
      labelInner,
      labelLine1,
      labelLine2,
      rivetLeft,
      rivetRight,
      frontCornerCrease,
      leftCornerCrease,
    }
  }, [P])

  const cardPositionsY = useMemo(() => {
    const count = trayCards.length
    if (count === 0) return []
    if (count === 1) return [0]
    const yStart = -45
    const yEnd = 47
    return trayCards.map((_, i) => yStart + (i / (count - 1)) * (yEnd - yStart))
  }, [trayCards])

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (maxStart <= 0) return
    if (Math.abs(event.deltaY) < 4 && Math.abs(event.deltaX) < 4) return
    event.preventDefault()
    const dir = event.deltaY + event.deltaX > 0 ? 1 : -1
    setWindowStart((prev) => clamp(prev + dir, 0, maxStart))
  }

  return (
    <div className="box3d-shell" onWheel={handleWheel}>
      <div className="box3d-canvas" onMouseLeave={() => onHover(null)}>
        {trayCards.length > 0 ? (
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="box3d-svg"
            role="group"
            aria-label="3D isometric prompt archive box"
          >
            {/* Ground registration guide */}
            <path
              d={boxGeom.groundOutline}
              fill="none"
              stroke="var(--hairline-lo)"
              strokeWidth={0.9}
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />

            {/* LAYER 1: Far tray walls & recessed cavity floor (Painter's back) */}
            <g className="box3d-far-walls" pointerEvents="none">
              <path d={boxGeom.backWallOuter} className="hl-plate hl-edge" />
              <path d={boxGeom.leftWallOuter} className="hl-plate hl-edge" />
              <path d={boxGeom.cavityFloor} className="hl-plate-subtle hl-lo" />
              <path d={boxGeom.backWallInner} className="hl-plate-subtle hl-lo" />
              <path d={boxGeom.leftWallInner} className="hl-plate-subtle hl-lo" />
              <path d={boxGeom.backWallTop} className="hl-plate hl-mid" />
              <path d={boxGeom.leftWallTop} className="hl-plate hl-mid" />
            </g>

            {/* LAYER 2: Leaning upright prompt index cards with surface-projected text */}
            <g className="box3d-cards">
              {trayCards.map((card, i) => {
                const globalIndex = safeStart + i
                const yBase = cardPositionsY[i]
                const lift = lifts[card.id] ?? 0
                const isHovered = card.id === hoveredId
                const isSelected = card.id === selectedId
                const isFocused = isHovered || isSelected
                const tabSlot = globalIndex % 3

                const { outline: outline2D, t0, t1 } = buildCardOutline2D(tabSlot)
                const frontPts = outline2D.map(([u, h]) => cardPoint(P, u, h, yBase, lift, 0))
                const backPts = outline2D.map(([u, h]) =>
                  cardPoint(P, u, h, yBase, lift, -CARD.thickness),
                )

                const cardFrontPoly = poly(frontPts)
                const cardBackPoly = poly(backPts)

                const tabFillPoly = poly([
                  cardPoint(P, t0 - 3, CARD.height, yBase, lift),
                  cardPoint(P, t0, CARD.height + CARD.tabHeight, yBase, lift),
                  cardPoint(P, t1, CARD.height + CARD.tabHeight, yBase, lift),
                  cardPoint(P, t1 + 3, CARD.height, yBase, lift),
                ])

                // Exact 2D affine matrix mapping local card coordinates (tx: 0..150, ty: -12..96)
                // directly onto the 3D leaning isometric card face
                const origin = cardPoint(P, CARD.x0, CARD.height, yBase, lift)
                const rightStep = cardPoint(P, CARD.x0 + 1, CARD.height, yBase, lift)
                const downStep = cardPoint(P, CARD.x0, CARD.height - 1, yBase, lift)
                const faceMatrix = planeMatrix(origin, rightStep, downStep)

                const tabCenterX = (t0 + t1) / 2 - CARD.x0
                const excerptLines = wrapPromptLines(card.prompt, 36, 3)
                const clipId = `card-clip-${card.id}`

                return (
                  <g
                    key={card.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open ${card.title}`}
                    aria-pressed={isSelected}
                    className={`box3d-card ${isHovered ? 'box3d-card--hovered' : ''} ${isSelected ? 'box3d-card--active' : ''}`}
                    onMouseEnter={() => onHover(card.id)}
                    onFocus={() => onHover(card.id)}
                    onBlur={() => onHover(null)}
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(card.id)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(card.id)
                      }
                    }}
                  >
                    {/* Card stock back thickness */}
                    <path
                      d={cardBackPoly}
                      className={isFocused ? 'hl-plate hl-mid' : 'hl-plate hl-lo'}
                    />
                    {/* Card opaque front face */}
                    <path
                      d={cardFrontPoly}
                      className={isFocused ? 'hl-plate hl-hi' : 'hl-plate hl-edge'}
                    />
                    {/* Borderless macaron tint on the beveled index tab */}
                    <path
                      d={tabFillPoly}
                      fill={CATEGORY_TINT[card.category]}
                      fillOpacity={isFocused ? 1 : 0.78}
                      stroke="none"
                      pointerEvents="none"
                    />
                    {/* Crisp card outline re-stroked over tint */}
                    <path
                      d={cardFrontPoly}
                      fill="none"
                      className={isFocused ? 'hl-hi-line' : 'hl-edge-line'}
                      pointerEvents="none"
                    />

                    {/* Card surface typography projected onto the 3D card plane */}
                    <defs>
                      <clipPath id={clipId}>
                        <rect x={0} y={-CARD.tabHeight} width={CARD.width} height={CARD.height + CARD.tabHeight} />
                      </clipPath>
                    </defs>

                    <g transform={faceMatrix} clipPath={`url(#${clipId})`} pointerEvents="none">
                      {/* Beveled tab label: index + category */}
                      <text
                        x={r2(tabCenterX)}
                        y={-5.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="box3d-face__tab"
                        fill={CATEGORY_TEXT[card.category]}
                      >
                        {String(globalIndex + 1).padStart(2, '0')} · {card.category}
                      </text>

                      {/* Card title directly on the upper face */}
                      <text
                        x={9}
                        y={11}
                        className={`box3d-face__title ${isFocused ? 'box3d-face__title--active' : ''}`}
                      >
                        {truncateLine(card.title, 26)}
                      </text>

                      {/* Subtle hairline divider below title */}
                      <line
                        x1={9}
                        y1={16}
                        x2={CARD.width - 9}
                        y2={16}
                        stroke={isFocused ? 'var(--hairline-mid)' : 'var(--hairline-lo)'}
                        strokeWidth={0.5}
                      />

                      {/* Prompt body preview lines revealed when hovering / lifting the 3D card */}
                      {excerptLines.map((line, lineIdx) => (
                        <text
                          key={lineIdx}
                          x={9}
                          y={24.5 + lineIdx * 8.2}
                          className={`box3d-face__preview ${isFocused ? 'box3d-face__preview--active' : ''}`}
                        >
                          {line}
                        </text>
                      ))}
                    </g>
                  </g>
                )
              })}
            </g>

            {/* LAYER 3: Near opaque front & right walls with U-notch & index label plate */}
            <g className="box3d-near-walls" pointerEvents="none">
              <path d={boxGeom.rightWallOuter} className="hl-plate hl-edge" />
              <path d={boxGeom.rightWallTop} className="hl-plate-subtle hl-mid" />
              <path d={boxGeom.frontRims.notchInnerWall} className="hl-plate-subtle hl-mid" />
              <path d={boxGeom.frontRims.leftRim} className="hl-plate-subtle hl-mid" />
              <path d={boxGeom.frontRims.rightRim} className="hl-plate-subtle hl-mid" />
              <path d={boxGeom.frontWallFace} className="hl-plate hl-hi" />
              <path d={boxGeom.frontRims.notchEdge} className="hl-mid-line" />
              <path d={boxGeom.frontCornerCrease} className="hl-hi-line" />
              <path d={boxGeom.leftCornerCrease} className="hl-edge-line" />

              {/* Recessed front index label holder */}
              <path d={boxGeom.labelOuter} className="hl-plate-subtle hl-edge" />
              <path d={boxGeom.labelInner} className="hl-plate hl-lo" />
              <path d={boxGeom.labelLine1} className="hl-edge-line" />
              <path d={boxGeom.labelLine2} className="hl-lo-line" />
              <circle
                cx={r2(boxGeom.rivetLeft[0])}
                cy={r2(boxGeom.rivetLeft[1])}
                r={1.3}
                fill="var(--hairline-edge)"
              />
              <circle
                cx={r2(boxGeom.rivetRight[0])}
                cy={r2(boxGeom.rivetRight[1])}
                r={1.3}
                fill="var(--hairline-edge)"
              />
            </g>
          </svg>
        ) : (
          <div className="empty-state">No cards match the current filter.</div>
        )}
      </div>

      {/* Minimal drawer pagination below the 3D box */}
      <div className="box3d-controls">
        <span className="ds-section-label">
          {prompts.length > 0
            ? `${String(safeStart + 1).padStart(2, '0')}–${String(safeStart + trayCards.length).padStart(2, '0')} / ${String(prompts.length).padStart(2, '0')}`
            : `00 / ${String(totalCount).padStart(2, '0')}`}
        </span>
        {maxStart > 0 && (
          <div className="box3d-controls__nav">
            <button
              type="button"
              className="topbar__icon-btn"
              onClick={() => setWindowStart((prev) => clamp(prev - 1, 0, maxStart))}
              disabled={safeStart === 0}
              aria-label="Previous cards in tray"
            >
              <ChevronLeft size={14} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="topbar__icon-btn"
              onClick={() => setWindowStart((prev) => clamp(prev + 1, 0, maxStart))}
              disabled={safeStart >= maxStart}
              aria-label="Next cards in tray"
            >
              <ChevronRight size={14} strokeWidth={1.6} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
