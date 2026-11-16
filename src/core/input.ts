declare const wx: any

export interface Point {
  x: number
  y: number
}

export interface TapEvent extends Point {
  duration: number
}

type TapHandler = (e: TapEvent) => void

/**
 * 把微信触摸和浏览器指针统一成 tap。
 * 判定：位移 < 12px 且时长 < 350ms，避免滑动误触。
 */
export class Input {
  private downAt = 0
  private downX = 0
  private downY = 0
  private handlers: TapHandler[] = []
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
  }

  private release(x: number, y: number) {
    if (!this.active) return
    this.active = false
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
}
