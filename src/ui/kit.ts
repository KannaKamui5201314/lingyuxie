/**
 * UI 组件层：把"底色 + 内高光 + 描边 + 强调色"这套层次收在一处，
 * 界面代码只描述语义（卡片/按钮/进度条），不各画各的圆角矩形。
 */
import { Renderer } from '../core/renderer'
import { THEME } from './theme'

export type Tone = 'ling' | 'xie' | 'gold' | 'danger' | 'neutral'

export const TONES: Record<Tone, { base: string; bright: string; dim: string; glow: string }> = {
  ling: { base: THEME.ling.base, bright: THEME.ling.bright, dim: THEME.ling.dim, glow: 'rgba(79,209,176,0.16)' },
  xie: { base: THEME.xie.base, bright: THEME.xie.bright, dim: THEME.xie.dim, glow: 'rgba(74,158,232,0.16)' },
  gold: { base: THEME.text.gold, bright: '#F6DCA6', dim: '#8A7038', glow: 'rgba(232,193,112,0.16)' },
  danger: { base: THEME.state.hp, bright: '#FF9A9A', dim: '#7C3232', glow: 'rgba(224,92,92,0.16)' },
  neutral: { base: THEME.bg.line, bright: THEME.text.primary, dim: THEME.text.muted, glow: 'rgba(255,255,255,0.06)' },
}

export const toneOf = (t: Tone) => TONES[t]

/** #RRGGBB → rgba() */
export function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  if (!Number.isFinite(n)) return `rgba(255,255,255,${a})`
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function rrPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  const rr = Math.max(0, Math.min(rad, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export function fillRR(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
  color: string | CanvasGradient,
) {
  if (w <= 0 || h <= 0) return
  rrPath(ctx, x, y, w, h, rad)
  ctx.fillStyle = color
  ctx.fill()
}

export function strokeRR(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
  color: string,
  lw = 1,
) {
  if (w <= 0 || h <= 0) return
  rrPath(ctx, x, y, w, h, rad)
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.stroke()
}

export interface PanelOpts {
  fill?: string
  stroke?: string
  /** 左侧强调色条 */
  accent?: Tone
  alpha?: number
  shadow?: boolean
  highlight?: boolean
}

/** 标准卡片：深色投影 + 主体 + 顶部内高光 + 1px 描边 */
export function panel(r: Renderer, x: number, y: number, w: number, h: number, rad = 12, o: PanelOpts = {}) {
  const ctx = r.ctx
  ctx.save()
  ctx.globalAlpha = o.alpha ?? 1
  if (o.shadow !== false) fillRR(ctx, x, y + 1.5, w, h, rad, 'rgba(0,0,0,0.26)')
  fillRR(ctx, x, y, w, h, rad, o.fill ?? THEME.bg.surface)
  if (o.highlight !== false && h > 20) {
    const g = ctx.createLinearGradient(0, y, 0, y + Math.min(h * 0.7, 48))
    g.addColorStop(0, 'rgba(255,255,255,0.055)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    fillRR(ctx, x, y, w, h, rad, g)
  }
  strokeRR(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, rad - 0.5), o.stroke ?? 'rgba(255,255,255,0.07)')
  if (o.accent) {
    const pad = Math.max(10, rad)
    fillRR(ctx, x + 1.5, y + pad, 2.5, h - pad * 2, 1.25, TONES[o.accent].base)
  }
  ctx.restore()
}

export interface BtnOpts {
  tone?: Tone
  radius?: number
  pressed?: boolean
  disabled?: boolean
  ghost?: boolean
  /** 第二行小字 */
  sub?: string
  size?: number
  /** 副标题透明度 */
  subColor?: string
}

/** 主按钮：渐变底 + 底部厚边 + 顶部高光，按下整体下沉 */
export function button(r: Renderer, x: number, y: number, w: number, h: number, label: string, o: BtnOpts = {}) {
  const ctx = r.ctx
  const t = TONES[o.tone ?? 'ling']
  const rad = o.radius ?? Math.min(14, h * 0.32)
  const dy = o.pressed ? 1.5 : 0

  if (o.ghost || o.disabled) {
    panel(r, x, y, w, h, rad, {
      fill: THEME.bg.raised,
      stroke: o.disabled ? 'rgba(255,255,255,0.05)' : rgba(t.base, 0.3),
      highlight: false,
    })
  } else {
    ctx.save()
    // 底部厚边：看起来像实体按键
    fillRR(ctx, x, y + 2.5, w, h, rad, rgba(t.base, 0.26))
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, rgba(t.base, 0.92))
    g.addColorStop(0.55, rgba(t.base, 0.62))
    g.addColorStop(1, rgba(t.dim, 0.85))
    fillRR(ctx, x, y, w, h, rad, g)
    const hi = ctx.createLinearGradient(0, y, 0, y + h * 0.55)
    hi.addColorStop(0, 'rgba(255,255,255,0.3)')
    hi.addColorStop(1, 'rgba(255,255,255,0)')
    fillRR(ctx, x, y, w, h, rad, hi)
    strokeRR(ctx, x + 0.5, y + 0.5, w - 1, h - 1, rad, 'rgba(255,255,255,0.22)')
    ctx.restore()
  }

  const color = o.disabled ? THEME.text.muted : o.ghost ? t.bright : '#FFFFFF'
  const size = o.size ?? 15
  if (o.sub) {
    r.text(label, x + w / 2, y + dy + h * 0.37, {
      size,
      color,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(o.sub, x + w / 2, y + dy + h * 0.72, {
      size: Math.max(8, size * 0.56),
      color: o.subColor ?? 'rgba(255,255,255,0.6)',
      align: 'center',
      baseline: 'middle',
    })
  } else {
    r.text(label, x + w / 2, y + dy + h / 2, {
      size,
      color,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
  }
}

export function chip(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  color: string,
  size = 10,
  fill?: string,
) {
  fillRR(r.ctx, x, y, w, h, h / 2, fill ?? rgba(color, 0.14))
  r.text(label, x + w / 2, y + h / 2 + 0.5, { size, color, align: 'center', baseline: 'middle' })
}

/** 进度条：轨道 + 渐变填充 + 顶部高光 */
export function bar(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
  track = THEME.bg.raised,
) {
  const ctx = r.ctx
  const rad = h / 2
  fillRR(ctx, x, y, w, h, rad, track)
  const rw = Math.max(0, Math.min(1, ratio)) * w
  if (rw < 0.5) return
  const g = ctx.createLinearGradient(x, 0, x + w, 0)
  g.addColorStop(0, rgba(color, 0.5))
  g.addColorStop(1, color)
  fillRR(ctx, x, y, Math.max(h, rw), h, rad, g)
  if (h >= 5) fillRR(ctx, x, y + 0.5, Math.max(h, rw), h * 0.42, rad, 'rgba(255,255,255,0.18)')
}

export type IconKind =
  | 'coin'
  | 'spark'
  | 'user'
  | 'book'
  | 'gear'
  | 'gate'
  | 'sword'
  | 'check'
  | 'play'
  | 'chevron'
  | 'lock'
  | 'calendar'
  | 'share'
  | 'wave'
  | 'star'

/** 矢量小图标：比图片省包体，颜色可随状态变 */
export function icon(
  r: Renderer,
  kind: IconKind,
  cx: number,
  cy: number,
  size: number,
  color: string,
  lw = 1.6,
) {
  const ctx = r.ctx
  const u = size / 2
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  switch (kind) {
    case 'coin':
      ctx.beginPath()
      ctx.arc(cx, cy, u, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, u * 0.42, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'spark':
      ctx.beginPath()
      ctx.moveTo(cx, cy - u * 0.95)
      ctx.quadraticCurveTo(cx + u * 0.16, cy - u * 0.16, cx + u * 0.95, cy)
      ctx.quadraticCurveTo(cx + u * 0.16, cy + u * 0.16, cx, cy + u * 0.95)
      ctx.quadraticCurveTo(cx - u * 0.16, cy + u * 0.16, cx - u * 0.95, cy)
      ctx.quadraticCurveTo(cx - u * 0.16, cy - u * 0.16, cx, cy - u * 0.95)
      ctx.fill()
      break
    case 'user':
      ctx.beginPath()
      ctx.arc(cx, cy - u * 0.34, u * 0.4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy + u * 0.92, u * 0.76, Math.PI * 1.12, Math.PI * 1.88)
      ctx.stroke()
      break
    case 'book':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.9, cy - u * 0.68)
      ctx.lineTo(cx - u * 0.12, cy - u * 0.52)
      ctx.lineTo(cx - u * 0.12, cy + u * 0.78)
      ctx.lineTo(cx - u * 0.9, cy + u * 0.62)
      ctx.closePath()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx + u * 0.9, cy - u * 0.68)
      ctx.lineTo(cx + u * 0.12, cy - u * 0.52)
      ctx.lineTo(cx + u * 0.12, cy + u * 0.78)
      ctx.lineTo(cx + u * 0.9, cy + u * 0.62)
      ctx.closePath()
      ctx.stroke()
      break
    case 'gear':
      ctx.beginPath()
      ctx.arc(cx, cy, u * 0.42, 0, Math.PI * 2)
      ctx.stroke()
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * u * 0.6, cy + Math.sin(a) * u * 0.6)
        ctx.lineTo(cx + Math.cos(a) * u * 0.96, cy + Math.sin(a) * u * 0.96)
        ctx.stroke()
      }
      break
    case 'gate':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.72, cy + u * 0.92)
      ctx.lineTo(cx - u * 0.72, cy - u * 0.18)
      ctx.quadraticCurveTo(cx, cy - u * 1.05, cx + u * 0.72, cy - u * 0.18)
      ctx.lineTo(cx + u * 0.72, cy + u * 0.92)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.95, cy + u * 0.92)
      ctx.lineTo(cx + u * 0.95, cy + u * 0.92)
      ctx.stroke()
      break
    case 'sword':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.6, cy + u * 0.72)
      ctx.lineTo(cx + u * 0.58, cy - u * 0.72)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.78, cy + u * 0.02)
      ctx.lineTo(cx - u * 0.06, cy + u * 0.74)
      ctx.stroke()
      break
    case 'check':
      ctx.lineWidth = lw * 1.2
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.6, cy + u * 0.02)
      ctx.lineTo(cx - u * 0.12, cy + u * 0.5)
      ctx.lineTo(cx + u * 0.65, cy - u * 0.5)
      ctx.stroke()
      break
    case 'play':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.42, cy - u * 0.62)
      ctx.lineTo(cx + u * 0.68, cy)
      ctx.lineTo(cx - u * 0.42, cy + u * 0.62)
      ctx.closePath()
      ctx.fill()
      break
    case 'chevron':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.28, cy - u * 0.55)
      ctx.lineTo(cx + u * 0.3, cy)
      ctx.lineTo(cx - u * 0.28, cy + u * 0.55)
      ctx.stroke()
      break
    case 'lock':
      ctx.beginPath()
      ctx.arc(cx, cy - u * 0.22, u * 0.42, Math.PI, 0)
      ctx.stroke()
      fillRR(ctx, cx - u * 0.58, cy - u * 0.08, u * 1.16, u * 0.8, u * 0.18, color)
      break
    case 'calendar':
      strokeRR(ctx, cx - u * 0.8, cy - u * 0.62, u * 1.6, u * 1.42, u * 0.24, color, lw)
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.8, cy - u * 0.12)
      ctx.lineTo(cx + u * 0.8, cy - u * 0.12)
      ctx.moveTo(cx - u * 0.34, cy - u * 0.88)
      ctx.lineTo(cx - u * 0.34, cy - u * 0.46)
      ctx.moveTo(cx + u * 0.34, cy - u * 0.88)
      ctx.lineTo(cx + u * 0.34, cy - u * 0.46)
      ctx.stroke()
      break
    case 'share':
      ctx.beginPath()
      ctx.arc(cx - u * 0.56, cy - u * 0.46, u * 0.26, 0, Math.PI * 2)
      ctx.arc(cx + u * 0.6, cy, u * 0.26, 0, Math.PI * 2)
      ctx.arc(cx - u * 0.56, cy + u * 0.52, u * 0.26, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.32, cy - u * 0.34)
      ctx.lineTo(cx + u * 0.38, cy - u * 0.1)
      ctx.moveTo(cx - u * 0.32, cy + u * 0.4)
      ctx.lineTo(cx + u * 0.38, cy + u * 0.12)
      ctx.stroke()
      break
    case 'wave':
      ctx.beginPath()
      ctx.moveTo(cx - u * 0.9, cy - u * 0.1)
      ctx.quadraticCurveTo(cx - u * 0.45, cy - u * 0.8, cx, cy - u * 0.1)
      ctx.quadraticCurveTo(cx + u * 0.45, cy + u * 0.6, cx + u * 0.9, cy - u * 0.1)
      ctx.stroke()
      break
    case 'star':
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a) * u, cy + Math.sin(a) * u)
      }
      ctx.stroke()
      break
  }
  ctx.restore()
}

export function ring(
  r: Renderer,
  cx: number,
  cy: number,
  rad: number,
  color: string,
  lw = 1,
  dash?: number[],
) {
  const ctx = r.ctx
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  if (dash) ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.arc(cx, cy, Math.max(0.1, rad), 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** 细分割线：比纯色矩形更轻 */
export function hairline(r: Renderer, x: number, y: number, w: number, color = 'rgba(255,255,255,0.06)') {
  r.rect(x, y, w, 1, color)
}

/** 顶部数量级数字，带内发光感 */
export function stat(
  r: Renderer,
  x: number,
  y: number,
  value: string,
  label: string,
  color: string,
  size = 20,
) {
  r.text(value, x, y, { size, color, weight: 500, align: 'center', baseline: 'middle' })
  r.text(label, x, y + size * 0.9, {
    size: 10,
    color: THEME.text.muted,
    align: 'center',
    baseline: 'middle',
  })
}
