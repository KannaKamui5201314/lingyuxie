declare const wx: any

export interface Point {
  x: number
  y: number
}

export interface TapEvent extends Point {
  duration: number
}

type TapHandler = (e: TapEvent) => void
type PointHandler = (e: Point) => void

/**
 * 把微信触摸和浏览器指针统一成 tap。
 * 判定：位移 < 12px 且时长 < 350ms，避免滑动误触。
 */
export class Input {
  private downAt = 0
  private downX = 0
  private downY = 0
  private handlers: TapHandler[] = []
  private downHandlers: PointHandler[] = []
  private upHandlers: PointHandler[] = []
  private active = false

  constructor(isWechat: boolean, target?: any) {
    if (isWechat) {
      wx.onTouchStart((e: any) => {
        const t = e.touches[0]
        if (!t) return
        this.press(t.clientX, t.clientY)
      })
      wx.onTouchEnd((e: any) => {
        const t = e.changedTouches[0]
        if (!t) return
        this.release(t.clientX, t.clientY)
      })
    } else {
      const el = target ?? window
      el.addEventListener('pointerdown', (e: PointerEvent) => this.press(e.clientX, e.clientY))
      el.addEventListener('pointerup', (e: PointerEvent) => this.release(e.clientX, e.clientY))
      el.addEventListener('pointercancel', () => {
        this.active = false
      })
    }
  }

  private press(x: number, y: number) {
    this.active = true
    this.downAt = Date.now()
    this.downX = x
    this.downY = y
    for (const h of this.downHandlers) h({ x, y })
  }

  private release(x: number, y: number) {
    if (!this.active) return
    this.active = false
    for (const h of this.upHandlers) h({ x, y })
    const dx = x - this.downX
    const dy = y - this.downY
    const dist = Math.sqrt(dx * dx + dy * dy)
    const duration = Date.now() - this.downAt
    if (dist > 12 || duration > 350) return
    for (const h of this.handlers) h({ x, y, duration })
  }

  onTap(h: TapHandler) {
    this.handlers.push(h)
    return () => {
      this.handlers = this.handlers.filter((x) => x !== h)
    }
  }

  /** 按下即触发：给按钮/卡片做实时按压反馈 */
  onDown(h: PointHandler) {
    this.downHandlers.push(h)
    return () => {
      this.downHandlers = this.downHandlers.filter((x) => x !== h)
    }
  }

  onUp(h: PointHandler) {
    this.upHandlers.push(h)
    return () => {
      this.upHandlers = this.upHandlers.filter((x) => x !== h)
    }
  }
}
