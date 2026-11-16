declare const wx: any

export type Clip = 'tap' | 'hit' | 'heal' | 'shield' | 'charge' | 'win' | 'lose'

/**
 * 音效层：小游戏用 InnerAudioContext，浏览器用 Audio 元素。
 * 素材是脚本合成的 wav（scripts/gen-audio.mjs），总大小约 100KB。
 */
export class Audio {
  private enabled = true
  private active = 0

  constructor(
    private readonly isWechat: boolean,
    private readonly base: string,
  ) {}

  setEnabled(v: boolean) {
    this.enabled = v
  }

  isEnabled() {
    return this.enabled
  }

  play(name: Clip, volume = 1) {
    if (!this.enabled) return
    // 同屏叠太多层会糊，限制并发
    if (this.active > 6) return
    const src = `${this.base}audio/${name}.wav`

    try {
      if (this.isWechat) {
        const ctx = wx.createInnerAudioContext()
        ctx.src = src
        ctx.volume = volume
        this.active++
        const done = () => {
          this.active = Math.max(0, this.active - 1)
          try {
            ctx.destroy()
          } catch {
            /* 已销毁 */
          }
        }
        ctx.onEnded(done)
        ctx.onError(done)
        ctx.play()
      } else {
        const el = new window.Audio(src)
        el.volume = volume
        this.active++
        const done = () => {
          this.active = Math.max(0, this.active - 1)
        }
        el.addEventListener('ended', done, { once: true })
        el.addEventListener('error', done, { once: true })
        el.play().catch(done)
      }
    } catch {
      this.active = Math.max(0, this.active - 1)
    }
  }
}
