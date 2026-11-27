import { Renderer } from '../core/renderer'
import { Platform } from '../core/platform'
import { THEME, FONT } from '../ui/theme'
import { button, panel } from '../ui/kit'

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

/** 远山剪影：两层不同透明度，制造纵深，呼应修仙旅程。 */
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

  // 远山：先铺两层剪影，构建旅途开场的空间感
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
  r.text('寻找妹妹 · 修仙 · 灵械', cx, cy + 40 * s, {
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

const PROLOGUE = [
  {
    kicker: '原作第一章 · 异象现',
    title: '一个寻常清晨',
    body: '2018 年夏国，刚结束大学生活的陈听风乘车返乡。公交站台上，人们忽然看见一道从太阳方向延伸而来的金色裂隙。',
  },
  {
    kicker: '归途上的消息',
    title: '人人都在议论',
    body: '陈听风在返乡途中听到各种猜测，回到家后又看见新闻里的异象与各地混乱。眼前的光是真的，成因却无人知晓。',
  },
  {
    kicker: '回到家以后',
    title: '兄妹商量对策',
    body: '陈听雨拿手机问他怎么看天裂。兄妹谈起网上猜测，核对买好的物资，也记挂着远方父母。',
  },
  {
    kicker: '寻找陈听雨',
    title: '从修行走向灵械',
    body: '这是游戏对长篇旅程的方向性概括：寻找妹妹、走上修仙与机械飞升的道路，并面对虫族。具体事件顺序仍以小说原文为准。',
  },
] as const

/** 前三页依据第 1 章可读梗概转述；末页是获作者授权的主轴概括，不代表逐章原文。 */
export function renderChapter(r: Renderer, p: Platform, s: number, page: number, time: number, safeBottom = 0) {
  const ctx = r.ctx
  const w = p.width
  const h = p.height
  const cx = w * 0.63
  const skyY = h * 0.22
  const entry = PROLOGUE[Math.max(0, Math.min(PROLOGUE.length - 1, page))]
  const fade = easeOut(Math.min(1, Math.max(0, (time - 1) / 240)))

  // Canvas 天象占位：用一轮日光与断裂金线概括远处天裂，不呈现为陈听风亲眼目击镜头。
  const glow = ctx.createRadialGradient(cx, skyY, 1, cx, skyY, 82 * s)
  glow.addColorStop(0, 'rgba(255,220,155,0.18)')
  glow.addColorStop(0.35, 'rgba(232,193,112,0.10)')
  glow.addColorStop(1, 'rgba(232,193,112,0)')
  ctx.fillStyle = glow
  ctx.fillRect(cx - 86 * s, skyY - 86 * s, 172 * s, 172 * s)
  r.circle(cx, skyY, 13 * s, 'rgba(246,216,163,0.19)')
  r.circle(cx, skyY, 5 * s, 'rgba(255,231,181,0.72)')

  const fissure = [
    [cx + 2 * s, skyY - 94 * s],
    [cx - 5 * s, skyY - 49 * s],
    [cx + 7 * s, skyY - 18 * s],
    [cx - 9 * s, skyY + 14 * s],
    [cx + 4 * s, skyY + 40 * s],
    [cx - 3 * s, skyY + 74 * s],
  ]
  ctx.save()
  ctx.globalAlpha = 0.56 + 0.16 * Math.sin(time * 0.002)
  ctx.beginPath()
  fissure.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.strokeStyle = 'rgba(232,193,112,0.18)'
  ctx.lineWidth = 8 * s
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,226,168,0.78)'
  ctx.lineWidth = 1.2 * s
  ctx.stroke()
  ctx.restore()

  const hillY = h * 0.35
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0, hillY + 12 * s)
  ctx.lineTo(w * 0.18, hillY - 23 * s)
  ctx.lineTo(w * 0.34, hillY + 3 * s)
  ctx.lineTo(w * 0.55, hillY - 31 * s)
  ctx.lineTo(w * 0.79, hillY + 7 * s)
  ctx.lineTo(w, hillY - 12 * s)
  ctx.lineTo(w, h * 0.42)
  ctx.lineTo(0, h * 0.42)
  ctx.closePath()
  ctx.fillStyle = 'rgba(18,24,32,0.78)'
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.globalAlpha = fade
  const titleY = h * 0.405
  r.text(entry.kicker, w / 2, titleY - 31 * s, {
    size: FONT.small * s,
    color: THEME.text.gold,
    align: 'center',
    baseline: 'middle',
  })
  r.text(entry.title, w / 2, titleY + 2 * s, {
    size: FONT.h1 * s,
    color: THEME.text.primary,
    weight: 500,
    align: 'center',
    baseline: 'middle',
  })
  const cardW = Math.min(w - 36 * s, 360 * s)
  const cardH = Math.min(228 * s, h * 0.30)
  const cardX = (w - cardW) / 2
  const cardY = h * 0.472
  panel(r, cardX, cardY, cardW, cardH, 15 * s, {
    fill: 'rgba(18,24,32,0.94)',
    stroke: 'rgba(232,193,112,0.20)',
    shadow: false,
  })
  r.wrapText(entry.body, cardX + 20 * s, cardY + 27 * s, cardW - 40 * s, {
    size: 13 * s,
    color: THEME.text.secondary,
    lineHeight: 23 * s,
  })

  const progressY = cardY + cardH + 23 * s
  const dotGap = 18 * s
  for (let i = 0; i < PROLOGUE.length; i++) {
    const dx = w / 2 + (i - (PROLOGUE.length - 1) / 2) * dotGap
    r.circle(dx, progressY, i === page ? 3.5 * s : 2 * s, i === page ? THEME.text.gold : 'rgba(230,233,239,0.28)')
  }
  ctx.restore()

  const hintY = h - safeBottom - 56 * s
  const last = page >= PROLOGUE.length - 1
  if (last) {
    const bw = Math.min(w - 48 * s, 280 * s)
    button(r, (w - bw) / 2, hintY - 20 * s, bw, 46 * s, '开始寻妹之旅', {
      size: 13 * s,
    })
  } else {
    const pulse = 0.58 + 0.28 * (0.5 + 0.5 * Math.sin(time * 0.0024))
    r.text('轻触继续', w / 2, hintY, {
      size: 12 * s,
      color: `rgba(230,233,239,${pulse.toFixed(2)})`,
      align: 'center',
      baseline: 'middle',
    })
  }
}
