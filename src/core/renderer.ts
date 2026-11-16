export interface TextStyle {
  size?: number
  color?: string
  weight?: number | string
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  family?: string
  lineHeight?: number
  maxWidth?: number
}

const FONT_STACK = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,sans-serif'

export class Renderer {
  constructor(
    public readonly ctx: CanvasRenderingContext2D,
    public w: number,
    public h: number,
  ) {}

  clear(color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(0, 0, this.w, this.h)
  }

  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }

  strokeRect(x: number, y: number, w: number, h: number, color: string, lw = 1) {
    this.ctx.strokeStyle = color
    this.ctx.lineWidth = lw
    this.ctx.strokeRect(x, y, w, h)
  }

  roundRect(x: number, y: number, w: number, h: number, r: number, color: string) {
    const ctx = this.ctx
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.arcTo(x + w, y, x + w, y + h, rr)
    ctx.arcTo(x + w, y + h, x, y + h, rr)
    ctx.arcTo(x, y + h, x, y, rr)
    ctx.arcTo(x, y, x + w, y, rr)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }

  circle(cx: number, cy: number, r: number, color: string) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }

  /** 线条光晕：小游戏里比 shadowBlur 便宜 */
  glowLine(x1: number, y1: number, x2: number, y2: number, color: string, lw = 1) {
    const ctx = this.ctx
    ctx.strokeStyle = color
    ctx.lineWidth = lw
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }

  text(str: string, x: number, y: number, style: TextStyle = {}) {
    const ctx = this.ctx
    const size = style.size ?? 14
    ctx.font = `${style.weight ?? 400} ${size}px ${style.family ?? FONT_STACK}`
    ctx.fillStyle = style.color ?? '#E6E9EF'
    ctx.textAlign = style.align ?? 'left'
    ctx.textBaseline = style.baseline ?? 'alphabetic'
    if (style.maxWidth !== undefined) ctx.fillText(str, x, y, style.maxWidth)
    else ctx.fillText(str, x, y)
  }

  /**
   * 中文按字断行，返回实际行数。
   * x 始终是文本框左边缘；居中对齐时内部换算成中心点，避免整段左溢。
   */
  wrapText(str: string, x: number, y: number, maxWidth: number, style: TextStyle = {}): number {
    const ctx = this.ctx
    const size = style.size ?? 14
    const lineHeight = style.lineHeight ?? size * 1.6
    const align = style.align ?? 'left'
    ctx.font = `${style.weight ?? 400} ${size}px ${style.family ?? FONT_STACK}`
    ctx.fillStyle = style.color ?? '#E6E9EF'
    ctx.textAlign = align
    ctx.textBaseline = style.baseline ?? 'top'

    const drawX = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x

    let line = ''
    let lines = 0
    for (const ch of str) {
      const test = line + ch
      if (ctx.measureText(test).width > maxWidth && line !== '') {
        ctx.fillText(line, drawX, y + lines * lineHeight)
        lines++
        line = ch
      } else {
        line = test
      }
    }
    if (line) {
      ctx.fillText(line, drawX, y + lines * lineHeight)
      lines++
    }
    return lines
  }

  measure(str: string, size: number, weight: number | string = 400): number {
    this.ctx.font = `${weight} ${size}px ${FONT_STACK}`
    return this.ctx.measureText(str).width
  }

  /** 确定性伪随机：同 seed 同结果，方便复现视觉效果 */
  static rand(seed: number): number {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
    return x - Math.floor(x)
  }
}
