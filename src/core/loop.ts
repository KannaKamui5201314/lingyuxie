/**
 * 固定步长主循环：逻辑按 step 稳定推进，渲染跟帧。
 * RPG 不需要 60Hz 逻辑，30Hz 足够且省电；战斗结算依赖固定步长保证可复现。
 */
export class Loop {
  private last = 0
  private acc = 0
  private running = false

  constructor(
    private readonly step: number,
    private readonly update: (dt: number, elapsed: number) => void,
    private readonly render: (alpha: number, elapsed: number) => void,
    private readonly raf: (cb: (now: number) => void) => void,
    private readonly maxFrameMs = 100,
  ) {}

  start() {
    if (this.running) return
    this.running = true
    this.last = 0
    this.acc = 0
    this.raf(this.tick)
  }

  stop() {
    this.running = false
  }

  private tick = (now: number) => {
    if (!this.running) return
    if (this.last === 0) this.last = now
    let delta = now - this.last
    this.last = now
    // 切后台回来会有巨大 delta，钳制避免一次补上百帧
    if (delta > this.maxFrameMs) delta = this.maxFrameMs

    this.acc += delta
    while (this.acc >= this.step) {
      this.update(this.step, now)
      this.acc -= this.step
    }
    this.render(this.acc / this.step, now)
    this.raf(this.tick)
  }
}
