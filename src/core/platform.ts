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
  /** 静态资源根路径：小游戏是包根，浏览器预览多一层 dist/ */
  assetBase: string
  requestFrame: (cb: (now: number) => void) => void
  storageGet: <T>(key: string, fallback: T) => T
  storageSet: (key: string, value: unknown) => boolean
  /** 切后台 / 关闭页面时触发，用于保存进度 */
  onHide: (cb: () => void) => void
  /** 主动分享给好友；微信不提供成功回调，调用即可 */
  share: (title: string, query?: string) => void
  /** 开启右上角“转发”菜单，并设置默认分享内容 */
  enableShareMenu: (title: string) => void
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
    assetBase: '',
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
        return true
      } catch {
        return false
      }
    },
    onHide: (cb) => {
      try {
        wx.onHide(cb)
      } catch {
        /* 基础库过低时忽略 */
      }
    },
    share: (title, query) => {
      try {
        wx.shareAppMessage({ title, query: query ?? '' })
      } catch {
        /* 分享失败不阻断流程 */
      }
    },
    enableShareMenu: (title) => {
      try {
        wx.showShareMenu({ withShareTicket: false })
        wx.onShareAppMessage(() => ({ title }))
      } catch {
        /* 忽略 */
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
    assetBase: './dist/',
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
        return true
      } catch {
        return false
      }
    },
    onHide: (cb) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') cb()
      })
    },
    share: () => {
      /* 浏览器无分享面板 */
    },
    enableShareMenu: () => {
      /* 同上 */
    },
    vibrate: () => {
      navigator.vibrate?.(10)
    },
  }
}

export function createPlatform(): Platform {
  return IS_WECHAT ? createWechatPlatform() : createWebPlatform()
}
