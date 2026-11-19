import { Renderer } from '../core/renderer'
import { Platform } from '../core/platform'
import { THEME, FONT } from '../ui/theme'

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)

export function renderTitle(r: Renderer, p: Platform, s: number, time: number) {
  const enter = easeOut(Math.min(1, time / 900))
  const titleSize = FONT.title * s
  const chars = [
    { c: '灵', color: THEME.ling.bright },
    { c: '与', color: THEME.text.muted },
    { c: '械', color: THEME.xie.bright },
  ]
  const gap = 4 * s
  let total = 0
  for (const ch of chars) total += r.measure(ch.c, titleSize, 500)
  total += gap * (chars.length - 1)

  const cy = p.height * 0.42
  let cx = p.width / 2 - total / 2

  const ctx = r.ctx
  // 标题背后的灵械辉光：青碧与钢蓝在中心叠出一点白，像灵脉与机械相接
  const glow = ctx.createRadialGradient(p.width / 2, cy, 8 * s, p.width / 2, cy, 170 * s)
  glow.addColorStop(0, `rgba(120,220,205,${(0.10 * enter).toFixed(3)})`)
  glow.addColorStop(0.55, `rgba(74,158,232,${(0.06 * enter).toFixed(3)})`)
  glow.addColorStop(1, 'rgba(11,14,19,0)')
  ctx.save()
  ctx.fillStyle = glow
  ctx.fillRect(0, cy - 170 * s, p.width, 340 * s)
  ctx.restore()

  chars.forEach((ch, i) => {
    const w = r.measure(ch.c, titleSize, 500)
    // 逐字错时升起，比整块淡入更耐看
    const a = easeOut(Math.min(1, time / 900 + i * 0.06))
    ctx.globalAlpha = a
    r.text(ch.c, cx, cy + 4 * s + (1 - a) * 12 * s, {
      size: titleSize,
      color: ch.color,
      weight: 500,
      align: 'left',
      baseline: 'middle',
    })
    cx += w + gap
  })
  ctx.globalAlpha = enter

  const subAlpha = Math.max(0, enter - 0.35) / 0.65
  if (subAlpha > 0.01) {
    ctx.globalAlpha = subAlpha
    r.text('修仙 · 科技 · 虚空', p.width / 2, cy + 36 * s, {
      size: FONT.small * s,
      color: THEME.text.secondary,
      align: 'center',
      baseline: 'middle',
    })
  }
  ctx.globalAlpha = 1

  const seamProgress = easeOut(Math.min(1, time / 700))
  const half = p.width * 0.3 * seamProgress
  const gapHalf = 9 * s * seamProgress
  const y = cy + 76 * s
  r.glowLine(p.width / 2 - gapHalf - half, y, p.width / 2 - gapHalf, y, 'rgba(79,209,176,0.34)', 1)
  r.glowLine(p.width / 2 + gapHalf, y, p.width / 2 + gapHalf + half, y, 'rgba(74,158,232,0.34)', 1)
  r.circle(p.width / 2 - gapHalf, y, 1.6, THEME.ling.bright)
  r.circle(p.width / 2 + gapHalf, y, 1.6, THEME.xie.bright)

  const hintAlpha = Math.min(1, Math.max(0, (time - 600) / 600)) * (0.5 + 0.5 * (0.5 + 0.5 * Math.sin(time * 0.0022)))
  if (hintAlpha > 0.01) {
    const hy = p.height - p.safeBottom - 54 * s
    const pillW = 96 * s
    ctx.globalAlpha = hintAlpha * 0.9
    r.roundRect(p.width / 2 - pillW / 2, hy - 15 * s, pillW, 30 * s, 15 * s, 'rgba(255,255,255,0.035)')
    r.text('轻触入山', p.width / 2, hy, {
      size: FONT.small * s,
      color: THEME.text.secondary,
      align: 'center',
      baseline: 'middle',
    })
    ctx.globalAlpha = 1
  }
}

export function renderChapter(r: Renderer, p: Platform, s: number, progress: number) {
  const a = easeOut(progress)
  const ctx = r.ctx
  const cy = p.height * 0.4
  ctx.globalAlpha = a

  r.text('第一幕', p.width / 2, cy - 28 * s, {
    size: FONT.small * s,
    color: THEME.text.muted,
    align: 'center',
    baseline: 'middle',
  })
  r.text('灵潮将至', p.width / 2, cy + 6 * s, {
    size: FONT.h1 * s,
    color: THEME.ling.bright,
    weight: 500,
    align: 'center',
    baseline: 'middle',
  })

  const lineW = 44 * s * a
  r.glowLine(p.width / 2 - lineW, cy + 40 * s, p.width / 2 + lineW, cy + 40 * s, 'rgba(232,193,112,0.38)', 1)

  ctx.globalAlpha = a * 0.85
  r.wrapText(
    '灵脉枯竭的第三百年，第一台会呼吸的机关在昆仑山下睁开了眼。',
    p.width * 0.14,
    cy + 68 * s,
    p.width * 0.72,
    { size: FONT.body * s, color: THEME.text.secondary, align: 'center', lineHeight: 24 * s },
  )
  ctx.globalAlpha = 1
}
