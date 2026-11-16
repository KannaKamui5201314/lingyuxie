declare const wx: any
declare const Image: any

/**
 * 图片资源池：小游戏用 wx.createImage，浏览器用 Image。
 * 加载是异步的，未就绪时 get() 返回 null，调用方跳过绘制即可。
 */
export class Assets {
  private images = new Map<string, any>()
  private ready = new Set<string>()

  constructor(
    private readonly isWechat: boolean,
    private readonly base: string,
  ) {}

  load(name: string, file: string) {
    if (this.images.has(name)) return
    const src = `${this.base}${file}`
    const img = this.isWechat ? wx.createImage() : new Image()
    img.onload = () => this.ready.add(name)
    img.onerror = () => {
      /* 缺图不影响玩法 */
    }
    img.src = src
    this.images.set(name, img)
  }

  get(name: string): any | null {
    return this.ready.has(name) ? this.images.get(name) ?? null : null
  }

  has(name: string): boolean {
    return this.ready.has(name)
  }
}
