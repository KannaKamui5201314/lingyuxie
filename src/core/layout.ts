/**
 * 极简布局引擎：row / column + gap / padding / grow / justify / align。
 * 不追求完整 flex（无 wrap、无绝对定位），只覆盖游戏 UI 需要的部分。
 * 输出：每个节点的绝对坐标写回自身 x / y / w / h。
 */

export type Dim = number | string | undefined

export interface LayoutStyle {
  dir?: 'row' | 'column'
  w?: Dim
  h?: Dim
  pad?: number | number[]
  gap?: number
  grow?: number
  justify?: 'start' | 'center' | 'end' | 'between' | 'around'
  /** 本节点在父容器交叉轴上的对齐，覆盖父容器的 align */
  selfAlign?: 'start' | 'center' | 'end' | 'stretch'
  /** 本节点的子节点在交叉轴上如何对齐 */
  align?: 'start' | 'center' | 'end' | 'stretch'
}

export interface LayoutNode {
  style?: LayoutStyle
  children?: LayoutNode[]
  x: number
  y: number
  w: number
  h: number
}

function pad4(p?: number | number[]): [number, number, number, number] {
  if (p === undefined) return [0, 0, 0, 0]
  if (typeof p === 'number') return [p, p, p, p]
  if (p.length === 2) return [p[0], p[1], p[0], p[1]]
  return [p[0], p[1], p[2] ?? p[0], p[3] ?? p[1]]
}

function resolve(d: Dim, base: number): number | undefined {
  if (d === undefined) return undefined
  if (typeof d === 'number') return d
  if (d.endsWith('%')) return (parseFloat(d) / 100) * base
  const n = parseFloat(d)
  return Number.isFinite(n) ? n : undefined
}

export function node(style?: LayoutStyle, children?: LayoutNode[]): LayoutNode {
  return { style, children, x: 0, y: 0, w: 0, h: 0 }
}

export function layout(root: LayoutNode, x: number, y: number, w: number, h: number) {
  run(root, x, y, w, h)
}

function run(n: LayoutNode, x: number, y: number, w: number, h: number) {
  const st = n.style ?? {}
  const [pt, pr, pb, pl] = pad4(st.pad)
  n.x = x
  n.y = y
  n.w = w
  n.h = h

  const kids = n.children
  if (!kids || kids.length === 0) return

  const isRow = st.dir === 'row'
  const innerW = Math.max(0, w - pl - pr)
  const innerH = Math.max(0, h - pt - pb)
  const mainSize = isRow ? innerW : innerH
  const crossSize = isRow ? innerH : innerW
  const gap = st.gap ?? 0
  const count = kids.length
  const totalGap = gap * (count - 1)

  const declared = kids.map((k) => resolve(isRow ? k.style?.w : k.style?.h, mainSize))
  const used = declared.reduce<number>((sum, d) => sum + (d ?? 0), 0) + totalGap
  const remaining = Math.max(0, mainSize - used)

  const grows = kids.map((k) => k.style?.grow ?? 0)
  const growSum = grows.reduce((a, b) => a + b, 0)
  const autoCount = declared.filter((d) => d === undefined).length

  const sizes = declared.map((d, i) => {
    if (d !== undefined) return d
    if (growSum > 0) return (remaining * grows[i]) / growSum
    if (autoCount > 0) return remaining / autoCount
    return 0
  })

  const contentMain = sizes.reduce((a, b) => a + b, 0) + totalGap
  const free = Math.max(0, mainSize - contentMain)

  let start = 0
  let step = gap
  const justify = st.justify ?? 'start'
  if (justify === 'center') start = free / 2
  else if (justify === 'end') start = free
  else if (justify === 'between' && count > 1) step = gap + free / (count - 1)
  else if (justify === 'around' && count > 0) {
    step = gap + free / count
    start = (step - gap) / 2
  }

  let cursor = start
  for (let i = 0; i < count; i++) {
    const k = kids[i]
    const ks = k.style ?? {}
    const m = sizes[i]

    const crossDecl = resolve(isRow ? ks.h : ks.w, crossSize)
    // 只认父容器的 align（align-items）或子节点显式的 selfAlign，绝不读子节点自己的 align
    const align = ks.selfAlign ?? st.align ?? 'stretch'
    let c = crossDecl
    if (c === undefined) c = align === 'stretch' ? crossSize : 0

    let crossOffset = 0
    if (align === 'center') crossOffset = (crossSize - c) / 2
    else if (align === 'end') crossOffset = crossSize - c

    if (isRow) {
      run(k, x + pl + cursor, y + pt + crossOffset, m, c)
    } else {
      run(k, x + pl + crossOffset, y + pt + cursor, c, m)
    }
    cursor += m + step
  }
}
