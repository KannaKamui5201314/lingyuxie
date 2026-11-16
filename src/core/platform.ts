declare const wx: any

export interface Platform {
  canvas: any
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  dpr: number
  safeTop: number
  safeBottom: number
  isWechat: boolean
  requestFrame: (cb: (now: number) => void) => void
  storageGet: <T>(key: string, fallback: T) => T
  storageSet: (key: string, value: unknown) => void
  vibrate: (ms?: number) => void
}

const IS_WECHAT = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function'

function applySize(canvas: any, ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) {
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  // 改 width/height 会重置变换矩阵，必须重新 scale
  ctx.scale(dpr, dpr)
}

function createWechatPlatform(): Platform {
  const canvas = wx.createCanvas()
  const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
  const width: number = info.windowWidth
  const height: number = info.windowHeight
  const dpr: number = Math.min(info.pixelRatio || 1, 3)
  const safe = info.safeArea
  const safeTop: number = safe ? safe.top : 0
  const safeBottom: number = safe ? Math.max(0, height - safe.bottom) : 0

  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  applySize(canvas, ctx, width, height, dpr)

  return {
    canvas,
    ctx,
    width,
    height,
    dpr,
    safeTop,
    safeBottom,
    isWechat: true,
    requestFrame: (cb) => {
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: any) => setTimeout(() => f(Date.now()), 16)
      raf(cb)
    },
    storageGet: <T,>(key: string, fallback: T): T => {
      try {
        const v = wx.getStorageSync(key)
        return v === '' || v === undefined || v === null ? fallback : (v as T)
      } catch {
        return fallback
      }
    },
    storageSet: (key, value) => {
      try {
        wx.setStorageSync(key, value)
      } catch {
        /* 存储配额满或隐私限制，忽略 */
      }
    },
    vibrate: (ms = 12) => {
      try {
        wx.vibrateShort({ type: ms > 20 ? 'heavy' : 'light' })
      } catch {
        /* 部分机型不支持 */
      }
    },
  }
}

function createWebPlatform(): Platform {
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#0E1116;touch-action:none'
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'display:block;width:100vw;height:100vh'
  document.body.appendChild(canvas)

  let width = window.innerWidth
  let height = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  applySize(canvas, ctx, width, height, dpr)

  window.addEventListener('resize', () => {
    width = window.innerWidth
    height = window.innerHeight
    applySize(canvas, ctx, width, height, dpr)
  })

  return {
    canvas,
    ctx,
    get width() {
      return width
    },
    get height() {
      return height
    },
    dpr,
    safeTop: 0,
    safeBottom: 0,
    isWechat: false,
    requestFrame: (cb) => {
      requestAnimationFrame(cb)
    },
    storageGet: <T,>(key: string, fallback: T): T => {
      try {
        const raw = localStorage.getItem(key)
        return raw === null ? fallback : (JSON.parse(raw) as T)
      } catch {
        return fallback
      }
    },
    storageSet: (key, value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        /* 忽略 */
      }
    },
    vibrate: () => {
      navigator.vibrate?.(10)
    },
  }
}

export function createPlatform(): Platform {
  return IS_WECHAT ? createWechatPlatform() : createWebPlatform()
}
