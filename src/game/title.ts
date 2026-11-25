import { Renderer } from '../core/renderer'
import { Platform } from '../core/platform'
import { THEME, FONT } from '../ui/theme'

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)
const easeOutBack = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2)
}

export interface TitleProgress {
  cleared: number
  total: number
}

/** 远山剪影：两层不同透明度，制造纵深，比纯星空更有“昆仑”味 */
function ridge(
  r: Renderer,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  color: string,
  time: number,
  seed: number,
  drift: number,
) {
  const ctx = r.ctx
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(-2, h)
  ctx.lineTo(-2, baseY)
  for (let x = -2; x <= w + 12; x += 6) {
    const k = x * 0.0065 + seed + time * 0.00011 * drift
    // 两个频率叠出山脊：低频定山形，高频出棱角，不是一片软包
    const peak = Math.abs(Math.sin(k))
    const rough = 0.62 + 0.38 * Math.sin(x * 0.023 + seed * 3.1)
    const y = baseY - amp * (0.28 + 0.72 * Math.pow(peak, 0.75)) * rough
    ctx.lineTo(x, y)
  }
  ctx.lineTo(w + 2, baseY)
  ctx.lineTo(w + 2, h)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

/** 中央灵械印：左右两半环对应灵与械，反向旋转，中间留一道缝 */
function emblem(r: Renderer, cx: number, cy: number, rad: number, time: number, k: number) {
  const ctx = r.ctx
  const spin = time * 0.00022
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(k, k)

  // 底光
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, rad * 1.5)
  glow.addColorStop(0, 'rgba(150,232,220,0.16)')
  glow.addColorStop(0.55, 'rgba(74,158,232,0.09)')
  glow.addColorStop(1, 'rgba(11,14,19,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, 0, rad * 1.5, 0, Math.PI * 2)
  ctx.fill()

  // 外环：灵在左、械在右，各画半圈，中间断开
  const gap = 0.16
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.4
  ctx.strokeStyle = 'rgba(123,240,208,0.5)'
  ctx.beginPath()
  ctx.arc(0, 0, rad, Math.PI / 2 + gap + spin, Math.PI * 1.5 - gap + spin)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(124,196,255,0.5)'
  ctx.beginPath()
  ctx.arc(0, 0, rad, -Math.PI / 2 + gap - spin, Math.PI / 2 - gap - spin)
  ctx.stroke()

  // 内环：反向旋转的细虚线，像一圈刻度
  ctx.setLineDash([2.5, 6])
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(230,233,239,0.22)'
  ctx.beginPath()
  ctx.arc(0, 0, rad * 0.72, -spin * 2, Math.PI * 2 - spin * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // 顶点刻度：四个方位的小方块，呼应“阵”
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + spin
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.fillStyle = i % 2 === 0 ? 'rgba(123,240,208,0.75)' : 'rgba(124,196,255,0.75)'
    ctx.fillRect(-1.5, -1.5, 3, 3)
    ctx.restore()
  }

  // 中间：菱形 + 一道竖缝，灵与械在此相接
  ctx.strokeStyle = 'rgba(230,233,239,0.5)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  const d = rad * 0.34
  ctx.moveTo(0, -d)
  ctx.lineTo(d * 0.72, 0)
  ctx.lineTo(0, d)
  ctx.lineTo(-d * 0.72, 0)
  ctx.closePath()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.beginPath()
  ctx.moveTo(0, -rad * 0.9)
  ctx.lineTo(0, -d)
  ctx.moveTo(0, d)
  ctx.lineTo(0, rad * 0.9)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `500 ${Math.round(rad * 0.3)}px "PingFang SC","Microsoft YaHei",sans-serif`
  ctx.fillStyle = 'rgba(123,240,208,0.8)'
  ctx.fillText('灵', -rad * 0.42, 0)
  ctx.fillStyle = 'rgba(124,196,255,0.8)'
  ctx.fillText('械', rad * 0.42, 0)

  ctx.restore()
}

export function renderTitle(r: Renderer, p: Platform, s: number, time: number, progress?: TitleProgress) {
  const ctx = r.ctx
  const enter = easeOut(Math.min(1, time / 1100))
  const cx = p.width / 2
  const cy = p.height * 0.44

  // 远山：先铺两层剪影，标题才有“站在山门前”的空间感
  ridge(r, p.width, p.height, p.height * 0.6, 46 * s, 'rgba(24,33,44,0.45)', time, 0.7, 0.8)
  ridge(r, p.width, p.height, p.height * 0.68, 62 * s, 'rgba(18,25,33,0.8)', time, 2.1, 1.2)
  ridge(r, p.width, p.height, p.height * 0.76, 44 * s, 'rgba(11,15,20,0.96)', time, 3.9, 1.8)

  // 上升的灵尘：从山脚往天上飘，生命感来自这一层
  for (let i = 0; i < 22; i++) {
    const sp = 0.14 + Renderer.rand(i * 3.7) * 0.22
    const t = (time * 0.0001 * sp + Renderer.rand(i * 5.1)) % 1
    const x = Renderer.rand(i * 7.3) * p.width + Math.sin(t * 6.2 + i) * 8 * s
    const y = p.height * (0.78 - t * 0.62)
    const a = Math.sin(t * Math.PI) * 0.3 * enter
    const rad = (0.7 + Renderer.rand(i * 9.9) * 1.3) * s
    r.circle(x, y, rad, `rgba(178,230,220,${a.toFixed(3)})`)
  }

  // 灵械印
  const eScale = 0.6 + 0.4 * easeOutBack(Math.min(1, time / 850))
  emblem(r, cx, cy - 96 * s, 46 * s, time, eScale)

  // 标题
  const titleSize = FONT.title * s
  const chars = [
    { c: '灵', color: THEME.ling.bright },
    { c: '与', color: THEME.text.muted },
    { c: '械', color: THEME.xie.bright },
  ]
  const gap = 5 * s
  let total = 0
  for (const ch of chars) total += r.measure(ch.c, titleSize, 500)
  total += gap * (chars.length - 1)

  // 标题背后的双色辉光
  const glow = ctx.createRadialGradient(cx, cy, 8 * s, cx, cy, 180 * s)
  glow.addColorStop(0, `rgba(120,220,205,${(0.1 * enter).toFixed(3)})`)
  glow.addColorStop(0.55, `rgba(74,158,232,${(0.06 * enter).toFixed(3)})`)
  glow.addColorStop(1, 'rgba(11,14,19,0)')
  ctx.save()
  ctx.fillStyle = glow
  ctx.fillRect(0, cy - 180 * s, p.width, 360 * s)
  ctx.restore()

  let tx = cx - total / 2
  chars.forEach((ch, i) => {
    const w = r.measure(ch.c, titleSize, 500)
    const a = easeOut(Math.min(1, time / 900 + i * 0.07))
    ctx.save()
    ctx.globalAlpha = a
    r.text(ch.c, tx, cy + 4 * s + (1 - a) * 14 * s, {
      size: titleSize,
      color: ch.color,
      weight: 500,
      align: 'left',
      baseline: 'middle',
    })
    ctx.restore()
    tx += w + gap
  })

  const subAlpha = Math.max(0, enter - 0.3) / 0.7
  ctx.save()
  ctx.globalAlpha = subAlpha
  r.text('修 仙 · 科 技 · 虚 空', cx, cy + 40 * s, {
    size: 10.5 * s,
    color: THEME.text.secondary,
    align: 'center',
    baseline: 'middle',
  })

  // 进度：让老玩家一进来就知道自己走到哪
  if (progress && progress.total > 0 && progress.cleared > 0) {
    const label = `已破 ${progress.cleared} / ${progress.total} 相`
    const w = r.measure(label, 10 * s, 500) + 24 * s
    const y = cy + 66 * s
    r.roundRect(cx - w / 2, y - 11 * s, w, 22 * s, 11 * s, 'rgba(232,193,112,0.1)')
    r.text(label, cx, y, {
      size: 10 * s,
      color: THEME.text.gold,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
  }
  ctx.restore()

  // 灵械接缝：两条线从中间往两侧展开
  const seamProgress = easeOut(Math.min(1, time / 700))
  const half = p.width * 0.3 * seamProgress
  const gapHalf = 9 * s * seamProgress
  const y = cy + 98 * s
  r.glowLine(cx - gapHalf - half, y, cx - gapHalf, y, 'rgba(79,209,176,0.34)', 1)
  r.glowLine(cx + gapHalf, y, cx + gapHalf + half, y, 'rgba(74,158,232,0.34)', 1)
  r.circle(cx - gapHalf, y, 1.6, THEME.ling.bright)
  r.circle(cx + gapHalf, y, 1.6, THEME.xie.bright)

  // 轻触入山
  const hintAlpha =
    Math.min(1, Math.max(0, (time - 600) / 700)) * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.0022)))
  if (hintAlpha > 0.01) {
    const hy = p.height - p.safeBottom - 54 * s
    const pillW = 108 * s
    ctx.save()
    ctx.globalAlpha = hintAlpha
    r.roundRect(cx - pillW / 2, hy - 16 * s, pillW, 32 * s, 16 * s, 'rgba(255,255,255,0.035)')
    r.text('轻触入山', cx, hy, {
      size: 12 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    // 呼吸的小箭头
    const ay = hy + 22 * s + Math.sin(time * 0.003) * 2 * s
    r.glowLine(cx - 4 * s, ay, cx, ay + 4 * s, 'rgba(155,166,181,0.7)', 1.2)
    r.glowLine(cx, ay + 4 * s, cx + 4 * s, ay, 'rgba(155,166,181,0.7)', 1.2)
    ctx.restore()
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
