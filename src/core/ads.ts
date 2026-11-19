declare const wx: any

export type AdOutcome = 'rewarded' | 'skipped' | 'unavailable'

/**
 * 激励视频广告。
 *
 * 设计参考羊了个羊：只在玩家"主动需要"的时刻出现（复活、翻倍），
 * 不做强制插屏，避免劝退。
 *
 * 没有配置广告位 ID 时（未开通流量主），直接返回 rewarded 便于开发调试；
 * 真机上没有 ID 会返回 unavailable，调用方需要兜底提示。
 */
export class Ads {
  private cache = new Map<string, any>()

  /** 微信开发者工具里没有广告环境，按开发态处理 */
  private readonly devtools: boolean

  constructor(private readonly isWechat: boolean) {
    this.devtools =
      isWechat &&
      (() => {
        try {
          return wx.getSystemInfoSync().platform === 'devtools'
        } catch {
          return false
        }
      })()
  }

  /** 广告位 ID 从后台「流量主 → 广告位管理」获取，留空则走开发模式 */
  private unitId = ''

  setUnitId(id: string) {
    this.unitId = id
  }

  get ready(): boolean {
    return this.isWechat && this.unitId.length > 0
  }

  showRewarded(): Promise<AdOutcome> {
    // 浏览器与开发者工具：没有广告 SDK，直接放行保证功能可测
    if (!this.isWechat || this.devtools) return Promise.resolve('rewarded')
    // 真机未配置广告位 ID：不能白送双倍奖励，交给调用方兑底提示
    if (!this.unitId) return Promise.resolve('unavailable')

    let ad = this.cache.get(this.unitId)
    if (!ad) {
      try {
        ad = wx.createRewardedVideoAd({ adUnitId: this.unitId })
        this.cache.set(this.unitId, ad)
      } catch {
        return Promise.resolve('unavailable')
      }
    }

    return new Promise<AdOutcome>((resolve) => {
      const onClose = (res: any) => {
        try {
          ad.offClose(onClose)
        } catch {
          /* 忽略 */
        }
        resolve(res && res.isEnded ? 'rewarded' : 'skipped')
      }
      ad.onClose(onClose)
      ad.show().catch(() => {
        // 首次播放常因未预加载失败，重试一次
        ad.load()
          .then(() => ad.show())
          .catch(() => {
            try {
              ad.offClose(onClose)
            } catch {
              /* 忽略 */
            }
            resolve('unavailable')
          })
      })
    })
  }
}
