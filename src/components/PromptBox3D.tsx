import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PromptCard, PromptCategory } from '../data/prompts'
import { getLocalizedPrompt, UI_MESSAGES, type Locale } from '../lib/i18n'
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

export const TRAY_WINDOW = 7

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
// Raised zWall (74) and tuned card height (82) + lean (-6.5deg) so cards sit inside the drawer
const BOX = {
  x0: -84,
  x1: 84,
  y0: -70,
  y1: 70,
  z0: 0,
  zFloor: 7, // zContact: inner cavity floor where all cards rest
  zWall: 74,
  wallT: 6,
  notchHalfW: 22,
  notchDepth: 14,
} as const

const CARD = {
  x0: -75,
  x1: 75,
  width: 150,
  height: 82,
  tabHeight: 12,
  tabWidth: 52,
  thickness: 1.6,
  leanRad: (-6.5 * Math.PI) / 180,
  hoverLift: 34,
  pullOutLift: 112,
} as const

const CAMERA_FRONT = { azDeg: 0, k: 0.24, scale: 1.82 } as const
const CAMERA_ANGLED = { azDeg: 30, k: 0.48, scale: 1.82 } as const

const VIEW_W = 620
const VIEW_H = 470

function buildCamera(azDeg: number, k: number) {
  const cam = createCamera({ azDeg, k, scale: CAMERA_ANGLED.scale })
  const bounds: Pt3[] = [
    [BOX.x0 - 4, BOX.y0 - 4, BOX.z0],
    [BOX.x1 + 20, BOX.y0 - 4, BOX.z0],
    [BOX.x0 - 4, BOX.y1 + 4, BOX.z0],
    [BOX.x1 + 20, BOX.y1 + 4, BOX.z0],
    [BOX.x0 - 4, BOX.y0 - 4, BOX.zFloor + CARD.height + CARD.tabHeight + CARD.hoverLift],
    [BOX.x1 + 4, BOX.y1 + 4, BOX.zWall],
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

function charVisualUnits(ch: string): number {
  return /[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1.85 : 1
}

/** Wrap text (English or CJK) into clean short lines that fit inside the 3D card surface */
function wrapPromptLines(text: string, maxUnits: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const lines: string[] = []
  let current = ''
  let currentUnits = 0

  const tokens = normalized.match(/[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\s\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]+|\s+/g) ?? []

  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      if (current && currentUnits + 1 <= maxUnits) {
        current += ' '
        currentUnits += 1
      }
      continue
    }

    let tokenUnits = 0
    for (const ch of token) tokenUnits += charVisualUnits(ch)

    if (currentUnits + tokenUnits <= maxUnits) {
      current += token
      currentUnits += tokenUnits
    } else {
      if (current.trim()) {
        lines.push(current.trimEnd())
        if (lines.length === maxLines) {
          lines[maxLines - 1] = `${truncateLine(lines[maxLines - 1], maxUnits - 1.5)}`
          return lines
        }
      }
      if (tokenUnits > maxUnits) {
        current = truncateLine(token, maxUnits)
        currentUnits = maxUnits
      } else {
        current = token
        currentUnits = tokenUnits
      }
    }
  }

  if (current.trim() && lines.length < maxLines) {
    lines.push(current.trimEnd())
  }
  return lines
}

function truncateLine(text: string, maxUnits: number): string {
  let units = 0
  let out = ''
  for (const ch of text) {
    const w = charVisualUnits(ch)
    if (units + w > maxUnits) {
      return `${out.trimEnd()}…`
    }
    out += ch
    units += w
  }
  return text
}

/** Build a card silhouette polygon with a staggered beveled index tab on top */
function buildCardOutline2D(tabSlot: number): {
  outline: Pt2[]
  tabFill: Pt2[]
  t0: number
  t1: number
} {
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
  const tabRaw: Pt2[] = [
    [t0 - bevel, H],
    [t0, H + TH],
    [t1, H + TH],
    [t1 + bevel, H],
  ]
  return {
    outline: fillet(raw, [2, 2, 3, 2, 2.5, 2.5, 2, 3], 3),
    tabFill: fillet(tabRaw, [0, 2.5, 2.5, 0], 3),
    t0,
    t1,
  }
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
  ]
  const steps = 16
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI
    const nx = Math.cos(a) * nw
    const nz = zWall - Math.sin(a) * nd
    pts.push(P(nx, yPlane, nz))
  }
  pts.push(P(xLeft, yPlane, zWall))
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
    P(-nw, y1, zWall),
    P(-nw, yIn, zWall),
    P(x0 + wallT, yIn, zWall),
  ])

  const rightRim = poly([
    P(nw, y1, zWall),
    P(x1, y1, zWall),
    P(x1 - wallT, yIn, zWall),
    P(nw, yIn, zWall),
  ])

  const frontCurve: Pt2[] = []
  const backCurve: Pt2[] = []
  const steps = 16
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
  collectionId: string
  boxTitle: string
  boxSubtitle: string
  prompts: PromptCard[]
  locale: Locale
  isAngled: boolean
  isHidden?: boolean
  hoveredId: string | null
  selectedId: string | null
  pullingCardId?: string | null
  extractedCardId?: string | null
  onBoxHover: (boxId: string | null) => void
  onBoxActivate: (boxId: string) => void
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}

export function PromptBox3D({
  collectionId,
  boxTitle,
  boxSubtitle,
  prompts,
  locale,
  isAngled,
  isHidden = false,
  hoveredId,
  selectedId,
  pullingCardId = null,
  extractedCardId = null,
  onBoxHover,
  onBoxActivate,
  onHover,
  onSelect,
}: PromptBox3DProps) {
  const t = UI_MESSAGES[locale]
  const [windowStart, setWindowStart] = useState(0)
  const [scrubIndex, setScrubIndex] = useState(0)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const leaveTimerRef = useRef<number>(0)

  const maxStart = Math.max(0, prompts.length - TRAY_WINDOW)
  const safeStart = clamp(windowStart, 0, maxStart)

  useEffect(() => {
    setWindowStart((prev) => clamp(prev, 0, Math.max(0, prompts.length - TRAY_WINDOW)))
  }, [prompts.length])

  // Auto-align tray window when a card inside this box is selected (e.g., from sidebar)
  useEffect(() => {
    if (!selectedId) return
    const idx = prompts.findIndex((p) => p.id === selectedId)
    if (idx < 0) return
    setScrubIndex(idx)
    setWindowStart((prev) => {
      if (idx >= prev && idx < prev + TRAY_WINDOW) return prev
      const centered = idx - Math.floor(TRAY_WINDOW / 2)
      return clamp(centered, 0, Math.max(0, prompts.length - TRAY_WINDOW))
    })
  }, [selectedId, prompts])

  // Sync scrubIndex when hoveredId changes via direct mouse hover
  useEffect(() => {
    if (!hoveredId || isScrubbing) return
    const idx = prompts.findIndex((p) => p.id === hoveredId)
    if (idx >= 0) setScrubIndex(idx)
  }, [hoveredId, prompts, isScrubbing])

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current)
    }
  }, [])

  const trayCards = useMemo(
    () => prompts.slice(safeStart, safeStart + TRAY_WINDOW),
    [prompts, safeStart],
  )

  const cardPositionsY = useMemo(() => {
    const count = trayCards.length
    if (count === 0) return []
    if (count === 1) return [0]
    const yStart = -42
    const yEnd = 46
    return trayCards.map((_, i) => yStart + (i / (count - 1)) * (yEnd - yStart))
  }, [trayCards])

  // Smooth exponential damping for 3D camera angle (front <-> angled) + card lifts + Y compaction + pull-out fade
  const [animState, setAnimState] = useState<{
    azDeg: number
    k: number
    lifts: Record<string, number>
    opacities: Record<string, number>
    yPositions: Record<string, number>
  }>(() => ({
    azDeg: isAngled ? CAMERA_ANGLED.azDeg : CAMERA_FRONT.azDeg,
    k: isAngled ? CAMERA_ANGLED.k : CAMERA_FRONT.k,
    lifts: {},
    opacities: {},
    yPositions: {},
  }))

  const animRef = useRef(animState)
  const prevSelectedRef = useRef<string | null>(selectedId)
  const rafRef = useRef<number>(0)

  useEffect(() => {
    const targetAz = isAngled ? CAMERA_ANGLED.azDeg : CAMERA_FRONT.azDeg
    const targetK = isAngled ? CAMERA_ANGLED.k : CAMERA_FRONT.k

    // When a previously extracted card is returned to the drawer, snap its opacity to 1
    // immediately at pullOutLift so it visibly drops straight down into its slot
    const prevSelected = prevSelectedRef.current
    if (prevSelected && prevSelected !== selectedId) {
      animRef.current = {
        ...animRef.current,
        opacities: { ...animRef.current.opacities, [prevSelected]: 1 },
      }
    }
    prevSelectedRef.current = selectedId

    // Compute target Y positions: when a card is extracted out of the drawer,
    // remaining front & back cards smoothly close in toward the vacated slot;
    // when returning/putting back, they smoothly part apart to reopen the slot.
    const targetYPositions: Record<string, number> = {}
    const extractedIdx = extractedCardId
      ? trayCards.findIndex((card) => card.id === extractedCardId)
      : -1

    if (extractedIdx >= 0 && trayCards.length >= 2) {
      const yStart = -42
      const yEnd = 46
      const baseStep = (yEnd - yStart) / (trayCards.length - 1)
      const margin = Math.min(10, baseStep * 0.45)
      const compactStart = yStart + margin
      const compactEnd = yEnd - margin
      const remainingCount = trayCards.length - 1
      let slot = 0

      trayCards.forEach((card, i) => {
        if (i === extractedIdx) {
          targetYPositions[card.id] = cardPositionsY[i]
        } else {
          targetYPositions[card.id] =
            remainingCount === 1
              ? 0
              : compactStart + (slot / (remainingCount - 1)) * (compactEnd - compactStart)
          slot += 1
        }
      })
    } else {
      trayCards.forEach((card, i) => {
        targetYPositions[card.id] = cardPositionsY[i]
      })
    }

    const targetLifts: Record<string, number> = {}
    const targetOpacities: Record<string, number> = {}
    for (const card of trayCards) {
      if (card.id === pullingCardId) {
        targetLifts[card.id] = CARD.pullOutLift
        targetOpacities[card.id] = 1
      } else if (card.id === selectedId) {
        targetLifts[card.id] = CARD.pullOutLift
        targetOpacities[card.id] = 0
      } else if (card.id === hoveredId && isAngled) {
        targetLifts[card.id] = CARD.hoverLift
        targetOpacities[card.id] = 1
      } else {
        targetLifts[card.id] = 0
        targetOpacities[card.id] = 1
      }
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced) {
      const snapped = {
        azDeg: targetAz,
        k: targetK,
        lifts: targetLifts,
        opacities: targetOpacities,
        yPositions: targetYPositions,
      }
      animRef.current = snapped
      setAnimState(snapped)
      return
    }

    let lastTime = 0
    const step = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
      lastTime = now
      const camRate = 1 - Math.exp(-13 * dt)
      const cardRate = 1 - Math.exp(-16 * dt)
      const slideRate = 1 - Math.exp(-12 * dt)

      let moving = false
      const cur = animRef.current

      let nextAz = cur.azDeg
      if (Math.abs(targetAz - cur.azDeg) > 0.05) {
        nextAz = cur.azDeg + (targetAz - cur.azDeg) * camRate
        moving = true
      } else {
        nextAz = targetAz
      }

      let nextK = cur.k
      if (Math.abs(targetK - cur.k) > 0.001) {
        nextK = cur.k + (targetK - cur.k) * camRate
        moving = true
      } else {
        nextK = targetK
      }

      const nextLifts: Record<string, number> = {}
      const nextOpacities: Record<string, number> = {}
      const nextYPositions: Record<string, number> = {}

      for (let i = 0; i < trayCards.length; i++) {
        const card = trayCards[i]
        const curLift = cur.lifts[card.id] ?? 0
        const tgtLift = targetLifts[card.id] ?? 0
        if (Math.abs(tgtLift - curLift) > 0.08) {
          nextLifts[card.id] = curLift + (tgtLift - curLift) * cardRate
          moving = true
        } else {
          nextLifts[card.id] = tgtLift
        }

        const curOp = cur.opacities[card.id] ?? 1
        const tgtOp = targetOpacities[card.id] ?? 1
        if (Math.abs(tgtOp - curOp) > 0.008) {
          nextOpacities[card.id] = curOp + (tgtOp - curOp) * cardRate
          moving = true
        } else {
          nextOpacities[card.id] = tgtOp
        }

        const curY = cur.yPositions[card.id] ?? cardPositionsY[i]
        const tgtY = targetYPositions[card.id] ?? cardPositionsY[i]
        if (Math.abs(tgtY - curY) > 0.06) {
          nextYPositions[card.id] = curY + (tgtY - curY) * slideRate
          moving = true
        } else {
          nextYPositions[card.id] = tgtY
        }
      }

      const nextState = {
        azDeg: nextAz,
        k: nextK,
        lifts: nextLifts,
        opacities: nextOpacities,
        yPositions: nextYPositions,
      }
      animRef.current = nextState
      setAnimState(nextState)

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
  }, [trayCards, cardPositionsY, hoveredId, selectedId, pullingCardId, extractedCardId, isAngled])

  const camera = useMemo(() => buildCamera(animState.azDeg, animState.k), [animState.azDeg, animState.k])
  const P = useMemo(() => proj(camera), [camera])

  // Dynamic 3D tray geometry derived from current camera angle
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

    // Front brass-style index label plate (sized to hold collection title + handle)
    const labelOuter = poly([
      P(-40, y1, 18),
      P(40, y1, 18),
      P(40, y1, 44),
      P(-40, y1, 44),
    ])
    const labelInner = poly([
      P(-36, y1, 21),
      P(36, y1, 21),
      P(36, y1, 41),
      P(-36, y1, 41),
    ])
    const rivetLeft = P(-37.8, y1, 31)
    const rivetRight = P(37.8, y1, 31)

    // Affine matrix for text projected onto the front label plate
    const labelOrigin = P(-36, y1, 41)
    const labelRight = P(-35, y1, 41)
    const labelDown = P(-36, y1, 40)
    const labelMatrix = planeMatrix(labelOrigin, labelRight, labelDown)

    const frontCornerCrease = seg(P(x1, y1, z0), P(x1, y1, zWall))
    const leftCornerCrease = seg(P(x0, y1, z0), P(x0, y1, zWall))

    // Isometric scrub rail aligned parallel to the bottom-right side of the drawer
    const scrubX = x1 + 15
    const scrubStart = P(scrubX, y0 + 2, z0)
    const scrubEnd = P(scrubX, y1 - 2, z0)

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
      labelMatrix,
      rivetLeft,
      rivetRight,
      frontCornerCrease,
      leftCornerCrease,
      scrubStart,
      scrubEnd,
    }
  }, [P])

  function scrubToIndex(nextIdx: number) {
    if (prompts.length === 0) return
    const clampedIdx = clamp(nextIdx, 0, prompts.length - 1)
    setScrubIndex(clampedIdx)

    // Slide the tray window smoothly so the scrubbed card stays visible
    setWindowStart((prev) => {
      if (maxStart <= 0) return 0
      if (clampedIdx < prev) return clampedIdx
      if (clampedIdx >= prev + TRAY_WINDOW) return clampedIdx - TRAY_WINDOW + 1
      return prev
    })

    const targetCard = prompts[clampedIdx]
    if (targetCard) {
      onBoxHover(collectionId)
      onHover(targetCard.id)
    }
  }

  function updateScrubFromPointer(clientX: number, clientY: number) {
    const svg = svgRef.current
    if (!svg || prompts.length <= 1) return

    // Convert viewport pointer coords into SVG viewBox coords
    let svgX = 0
    let svgY = 0
    const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
    if (ctm) {
      const inv = ctm.inverse()
      svgX = clientX * inv.a + clientY * inv.c + inv.e
      svgY = clientX * inv.b + clientY * inv.d + inv.f
    } else {
      const rect = svg.getBoundingClientRect()
      svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W
      svgY = ((clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H
    }

    const [ax, ay] = boxGeom.scrubStart
    const [bx, by] = boxGeom.scrubEnd
    const dx = bx - ax
    const dy = by - ay
    const lenSq = dx * dx + dy * dy || 1
    const t = clamp(((svgX - ax) * dx + (svgY - ay) * dy) / lenSq, 0, 1)
    const idx = Math.round(t * (prompts.length - 1))
    scrubToIndex(idx)
  }

  function handleScrubPointerDown(event: React.PointerEvent<SVGGElement>) {
    event.stopPropagation()
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    setIsScrubbing(true)
    updateScrubFromPointer(event.clientX, event.clientY)
  }

  function handleScrubPointerMove(event: React.PointerEvent<SVGGElement>) {
    if (!isScrubbing) return
    event.stopPropagation()
    updateScrubFromPointer(event.clientX, event.clientY)
  }

  function handleScrubPointerUp(event: React.PointerEvent<SVGGElement>) {
    if (!isScrubbing) return
    event.stopPropagation()
    if (
      typeof event.currentTarget.hasPointerCapture === 'function' &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setIsScrubbing(false)
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (!isAngled || maxStart <= 0) return
    if (Math.abs(event.deltaY) < 4) return
    event.preventDefault()
    const dir = event.deltaY > 0 ? 1 : -1
    const nextStart = clamp(safeStart + dir, 0, maxStart)
    setWindowStart(nextStart)
    const nextIdx = clamp(scrubIndex + dir, nextStart, nextStart + TRAY_WINDOW - 1)
    setScrubIndex(nextIdx)
  }

  function handleBoxMouseEnter() {
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = 0
    }
    onBoxHover(collectionId)
  }

  function handleBoxMouseLeave() {
    if (isScrubbing) return
    onHover(null)
    if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current)
    leaveTimerRef.current = window.setTimeout(() => {
      onBoxHover(null)
      leaveTimerRef.current = 0
    }, 150)
  }

  const showScrubBar = prompts.length > TRAY_WINDOW && isAngled
  const scrubT = prompts.length > 1 ? scrubIndex / (prompts.length - 1) : 0
  const showSideWall = animState.azDeg > 0.6

  const lerpPt = (a: Pt2, b: Pt2, t: number): Pt2 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ]
  const scrubThumbPt = lerpPt(boxGeom.scrubStart, boxGeom.scrubEnd, scrubT)

  return (
    <div
      className={`box3d-shell ${isAngled ? 'box3d-shell--angled' : 'box3d-shell--front'} ${isHidden ? 'box3d-shell--hidden' : ''}`}
      data-box-id={collectionId}
      data-view={isAngled ? 'angled' : 'front'}
      onWheel={handleWheel}
    >
      <div className="box3d-stage-row">
        <div
          className="box3d-canvas"
          onClick={(e) => {
            if (!isAngled) {
              e.stopPropagation()
              onBoxActivate(collectionId)
            }
          }}
        >
          {trayCards.length > 0 ? (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="box3d-svg"
              role="group"
              aria-label={t.boxSvgAria(boxTitle)}
            >
              {/* Ground registration guide */}
              <path
                d={boxGeom.groundOutline}
                fill="none"
                stroke="var(--hairline-lo)"
                strokeWidth={0.9}
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />

              {/* LAYER 1: Far tray walls & recessed cavity floor (Painter's back) */}
              <g
                className="box3d-far-walls"
                pointerEvents="visiblePainted"
                onMouseEnter={handleBoxMouseEnter}
                onMouseLeave={handleBoxMouseLeave}
              >
                <path d={boxGeom.backWallOuter} className="hl-plate hl-edge" />
                {showSideWall && <path d={boxGeom.leftWallOuter} className="hl-plate hl-edge" />}
                <path d={boxGeom.cavityFloor} className="hl-plate-subtle hl-lo" />
                <path d={boxGeom.backWallInner} className="hl-plate-subtle hl-lo" />
                {showSideWall && <path d={boxGeom.leftWallInner} className="hl-plate-subtle hl-lo" />}
                <path d={boxGeom.backWallTop} className="hl-plate hl-mid" />
                <path d={boxGeom.leftWallTop} className="hl-plate hl-mid" />
              </g>

              {/* LAYER 2: Leaning upright prompt index cards with surface-projected text */}
              <g
                className="box3d-cards"
                onMouseEnter={handleBoxMouseEnter}
                onMouseLeave={handleBoxMouseLeave}
              >
                {trayCards.map((card, i) => {
                  const globalIndex = safeStart + i
                  const yBase = animState.yPositions[card.id] ?? cardPositionsY[i]
                  const lift = animState.lifts[card.id] ?? 0
                  const cardOpacity = animState.opacities[card.id] ?? 1
                  const isHovered = card.id === hoveredId && isAngled
                  const isSelected = card.id === selectedId
                  const isFocused = isHovered || isSelected
                  const tabSlot = globalIndex % 3

                  const { outline: outline2D, tabFill: tabFill2D, t0, t1 } = buildCardOutline2D(tabSlot)
                  const frontPts = outline2D.map(([u, h]) => cardPoint(P, u, h, yBase, lift, 0))
                  const backPts = outline2D.map(([u, h]) =>
                    cardPoint(P, u, h, yBase, lift, -CARD.thickness),
                  )

                  const cardFrontPoly = poly(frontPts)
                  const cardBackPoly = poly(backPts)

                  const tabFillPoly = poly(
                    tabFill2D.map(([u, h]) => cardPoint(P, u, h, yBase, lift)),
                  )

                  const origin = cardPoint(P, CARD.x0, CARD.height, yBase, lift)
                  const rightStep = cardPoint(P, CARD.x0 + 1, CARD.height, yBase, lift)
                  const downStep = cardPoint(P, CARD.x0, CARD.height - 1, yBase, lift)
                  const faceMatrix = planeMatrix(origin, rightStep, downStep)

                  const tabCenterX = (t0 + t1) / 2 - CARD.x0
                  const localized = getLocalizedPrompt(card, locale)
                  const excerptLines = wrapPromptLines(localized.summary, 36, 3)
                  const clipId = `card-clip-${collectionId}-${card.id}`

                  return (
                    <g
                      key={card.id}
                      data-card-id={card.id}
                      role="button"
                      tabIndex={0}
                      aria-label={t.openCardAria(localized.title)}
                      aria-pressed={isSelected}
                      style={{
                        opacity: cardOpacity,
                        pointerEvents: isSelected && card.id !== pullingCardId ? 'none' : 'auto',
                      }}
                      className={`box3d-card ${isHovered ? 'box3d-card--hovered' : ''} ${isSelected ? 'box3d-card--active' : ''}`}
                      onMouseEnter={() => {
                        handleBoxMouseEnter()
                        onHover(card.id)
                      }}
                      onFocus={() => {
                        handleBoxMouseEnter()
                        onHover(card.id)
                      }}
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
                          <rect
                            x={0}
                            y={-CARD.tabHeight}
                            width={CARD.width}
                            height={CARD.height + CARD.tabHeight}
                          />
                        </clipPath>
                      </defs>

                      <g transform={faceMatrix} clipPath={`url(#${clipId})`} pointerEvents="none">
                        <text
                          x={r2(tabCenterX)}
                          y={-5.5}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="box3d-face__tab"
                          fill={CATEGORY_TEXT[card.category]}
                        >
                          {String(globalIndex + 1).padStart(2, '0')} · {localized.categoryLabel}
                        </text>

                        <text
                          x={9}
                          y={11}
                          className={`box3d-face__title ${isFocused ? 'box3d-face__title--active' : ''}`}
                        >
                          {truncateLine(localized.title, 26)}
                        </text>

                        <line
                          x1={9}
                          y1={16}
                          x2={CARD.width - 9}
                          y2={16}
                          stroke={isFocused ? 'var(--hairline-mid)' : 'var(--hairline-lo)'}
                          strokeWidth={0.5}
                        />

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

              {/* LAYER 3: Near opaque front & right walls with U-notch & source label plate */}
              <g
                className="box3d-near-walls"
                pointerEvents="visiblePainted"
                onMouseEnter={handleBoxMouseEnter}
                onMouseLeave={handleBoxMouseLeave}
              >
                {showSideWall && <path d={boxGeom.rightWallOuter} className="hl-plate hl-edge" />}
                <path d={boxGeom.rightWallTop} className="hl-plate-subtle hl-mid" />
                <path d={boxGeom.frontRims.notchInnerWall} className="hl-plate-subtle hl-mid" />
                <path d={boxGeom.frontRims.leftRim} className="hl-plate-subtle hl-mid" />
                <path d={boxGeom.frontRims.rightRim} className="hl-plate-subtle hl-mid" />
                <path d={boxGeom.frontWallFace} className="hl-plate hl-hi" />
                <path d={boxGeom.frontRims.notchEdge} className="hl-mid-line" />
                <path d={boxGeom.frontCornerCrease} className="hl-hi-line" />
                <path d={boxGeom.leftCornerCrease} className="hl-edge-line" />

                {/* Recessed front index label holder with collection source name */}
                <path d={boxGeom.labelOuter} className="hl-plate-subtle hl-edge" />
                <path d={boxGeom.labelInner} className="hl-plate hl-lo" />
                <g transform={boxGeom.labelMatrix}>
                  <text
                    x={36}
                    y={7.6}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="box3d-plate__title"
                  >
                    {truncateLine(boxTitle, 16)}
                  </text>
                  <text
                    x={36}
                    y={14.8}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="box3d-plate__sub"
                  >
                    {truncateLine(boxSubtitle, 18)}
                  </text>
                </g>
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

              {/* LAYER 4: Isometric side-aligned scrub bar (visible only in angled side view when cards > TRAY_WINDOW) */}
              {showScrubBar && (
                <g
                  role="slider"
                  tabIndex={0}
                  aria-label={t.scrubSliderAria(boxTitle)}
                  aria-orientation="horizontal"
                  aria-valuemin={1}
                  aria-valuemax={prompts.length}
                  aria-valuenow={scrubIndex + 1}
                  aria-valuetext={
                    prompts[scrubIndex] ? getLocalizedPrompt(prompts[scrubIndex], locale).title : ''
                  }
                  className={`box3d-iso-scrub ${isScrubbing ? 'box3d-iso-scrub--dragging' : ''}`}
                  pointerEvents="auto"
                  onMouseEnter={handleBoxMouseEnter}
                  onMouseLeave={handleBoxMouseLeave}
                  onPointerDown={handleScrubPointerDown}
                  onPointerMove={handleScrubPointerMove}
                  onPointerUp={handleScrubPointerUp}
                  onPointerCancel={handleScrubPointerUp}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                      e.preventDefault()
                      scrubToIndex(scrubIndex + 1)
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                      e.preventDefault()
                      scrubToIndex(scrubIndex - 1)
                    } else if (e.key === 'Home') {
                      e.preventDefault()
                      scrubToIndex(0)
                    } else if (e.key === 'End') {
                      e.preventDefault()
                      scrubToIndex(prompts.length - 1)
                    }
                  }}
                >
                  {/* Wide invisible hit target for easy dragging */}
                  <line
                    x1={r2(boxGeom.scrubStart[0])}
                    y1={r2(boxGeom.scrubStart[1])}
                    x2={r2(boxGeom.scrubEnd[0])}
                    y2={r2(boxGeom.scrubEnd[1])}
                    stroke="transparent"
                    strokeWidth={22}
                    strokeLinecap="round"
                  />
                  {/* Hairline track */}
                  <line
                    x1={r2(boxGeom.scrubStart[0])}
                    y1={r2(boxGeom.scrubStart[1])}
                    x2={r2(boxGeom.scrubEnd[0])}
                    y2={r2(boxGeom.scrubEnd[1])}
                    className="box3d-iso-scrub__rail"
                  />
                  {/* Draggable thumb */}
                  <circle
                    cx={r2(scrubThumbPt[0])}
                    cy={r2(scrubThumbPt[1])}
                    r={isScrubbing ? 6.2 : 5.2}
                    className="box3d-iso-scrub__thumb"
                  />
                </g>
              )}
            </svg>
          ) : (
            <div className="empty-state">{t.emptyBox}</div>
          )}
        </div>
      </div>

      {/* Minimal drawer footer below the 3D box */}
      <div
        className="box3d-controls"
        onMouseEnter={isAngled ? handleBoxMouseEnter : undefined}
        onMouseLeave={isAngled ? handleBoxMouseLeave : undefined}
      >
        <span className="ds-section-label">
          {prompts.length > 0
            ? `${String(safeStart + 1).padStart(2, '0')}–${String(safeStart + trayCards.length).padStart(2, '0')} / ${String(prompts.length).padStart(2, '0')}`
            : '00 / 00'}
        </span>
        {maxStart > 0 && (
          <div className="box3d-controls__nav">
            <button
              type="button"
              className="topbar__icon-btn"
              onClick={(e) => {
                e.stopPropagation()
                setWindowStart((prev) => clamp(prev - 1, 0, maxStart))
              }}
              disabled={safeStart === 0}
              aria-label={t.prevCards}
            >
              <ChevronLeft size={14} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="topbar__icon-btn"
              onClick={(e) => {
                e.stopPropagation()
                setWindowStart((prev) => clamp(prev + 1, 0, maxStart))
              }}
              disabled={safeStart >= maxStart}
              aria-label={t.nextCards}
            >
              <ChevronRight size={14} strokeWidth={1.6} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
