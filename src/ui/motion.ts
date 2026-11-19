/**
 * 动效基础：缓动、补间、滚数、屏幕震动、全局按压态。
 * 不用动画库，小游戏里每帧多一层开销都心疼。
 */

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const ease = {
  linear: (t: number) => t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  outQuint: (t: number) => 1 - Math.pow(1 - t, 5),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  /** 轻微回弹，弹窗进场用 */
  outBack: (t: number) => {
    const c = 1.70158
    const x = t - 1
    return 1 + (c + 1) * x * x * x + c * x * x
  },
  /** 呼吸，返回 0~1 */
  breathe: (t: number, speed = 1) => 0.5 + 0.5 * Math.sin(t * speed),
}

/** 数值补间：set 目标后逐帧逼近 */
export class Anim {
  value: number
  private from: number
  private to: number
  private t = 1
  private dur = 0.2
  private fn: (t: number) => number = ease.outCubic

  constructor(value = 0) {
    this.value = value
    this.from = value
    this.to = value
  }

  get target() {
    return this.to
  }

  set(to: number, durSec = 0.25, fn = ease.outCubic) {
    if (Math.abs(to - this.to) < 1e-4) return this
    this.from = this.value
    this.to = to
    this.t = 0
    this.dur = Math.max(0.001, durSec)
    this.fn = fn
    return this
  }

  snap(v: number) {
    this.value = v
    this.from = v
    this.to = v
    this.t = 1
    return this
  }

  tick(dtSec: number) {
    if (this.t >= 1) return this.value
    this.t = Math.min(1, this.t + dtSec / this.dur)
    this.value = lerp(this.from, this.to, this.fn(this.t))
    return this.value
  }

  get running() {
    return this.t < 1
  }
}

/** 资源数字滚动：显示值追着目标值走 */
export class Counter {
  private anim: Anim

  constructor(v = 0) {
    this.anim = new Anim(v)
  }

  get target() {
    return Math.round(this.anim.target)
  }

  get display() {
    return Math.round(this.anim.value)
  }

  set(v: number) {
    this.anim.set(v, 0.42, ease.outQuint)
  }

  snap(v: number) {
    this.anim.snap(v)
  }

  tick(dtSec: number) {
    return this.anim.tick(dtSec)
  }
}

/** 屏幕震动：受击、漏怪时给一点物理反馈 */
export class Shaker {
  x = 0
  y = 0
  private t = 0
  private dur = 0.001
  private mag = 0
  private ph = 0

  kick(mag = 4, durSec = 0.26) {
    this.mag = Math.max(this.mag, mag)
    this.dur = Math.max(this.dur, durSec)
    this.t = this.dur
  }

  tick(dtSec: number) {
    if (this.t <= 0) {
      this.x = 0
      this.y = 0
      return
    }
    this.ph += dtSec * 52
    this.t = Math.max(0, this.t - dtSec)
    const k = this.t / Math.max(0.001, this.dur)
    const a = this.mag * k * k
    this.x = Math.cos(this.ph * 1.7) * a
    this.y = Math.sin(this.ph * 2.3) * a * 0.7
    if (this.t <= 0) this.mag = 0
  }
}

interface Rectish {
  x: number
  y: number
  w: number
  h: number
}

/**
 * 全局按压态：手指按下时按钮就该有反应，不等抬起。
 * 场景只读，不持有输入设备，避免把 Input 传遍所有构造函数。
 */
export const press = {
  active: false,
  x: 0,
  y: 0,
  at: 0,
  liftedAt: -1e9,

  begin(x: number, y: number) {
    this.active = true
    this.x = x
    this.y = y
    this.at = Date.now()
  },

  end() {
    if (!this.active) return
    this.active = false
    this.liftedAt = Date.now()
  },

  /** 一次有效 tap：供点击闪光用 */
  tap(x: number, y: number) {
    this.x = x
    this.y = y
    this.liftedAt = Date.now()
    this.active = false
  },

  inside(rc: Rectish) {
    return this.x >= rc.x && this.x <= rc.x + rc.w && this.y >= rc.y && this.y <= rc.y + rc.h
  },

  /** 手指仍按在该区域上 */
  holding(rc: Rectish) {
    return this.active && this.inside(rc)
  },

  /** 刚点过（默认 160ms 内），用于点击高亮 */
  flash(rc: Rectish, ms = 160) {
    return Date.now() - this.liftedAt < ms && this.inside(rc)
  },
}
