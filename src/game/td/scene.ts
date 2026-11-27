import { Audio } from '../../core/audio'
import { Assets } from '../../core/assets'
import { Renderer } from '../../core/renderer'
import { LayoutNode, layout, node } from '../../core/layout'
import { THEME } from '../../ui/theme'
import { Shaker, clamp01, ease, press } from '../../ui/motion'
import { bar, button, chip, fillRR, icon, panel, ring, rgba } from '../../ui/kit'
import type { Tone } from '../../ui/kit'
import {
  MAPS,
  SHOP_ITEMS,
  TOWER_KINDS,
  TdState,
  TdWaveItem,
  TowerKind,
  RESONANCE_RANGE,
  ULT_COST,
  applyRelic,
  buildTower,
  buyShop,
  castUltimate,
  createTd,
  resonancePairs,
  shopCost,
  tickTd,
  ultimateReady,
  upgradeTower,
} from './core'

const TOWER_COST: Record<TowerKind, number> = { shen: 80, aruo: 70, tietou: 60 }
const TOWER_ROLE: Record<TowerKind, string> = { shen: '专克重甲', aruo: '范围输出', tietou: '减速快敌' }
const KIND_TONE: Record<TowerKind, Tone> = { shen: 'ling', aruo: 'xie', tietou: 'gold' }
const KIND_ORDER: TowerKind[] = ['shen', 'aruo', 'tietou']
const ACT_LABELS = ['寻妹修行', '灵械融合', '虫族战线']
/** 弹道颜色跟塔的定位走：灵修青碧、械修钢蓝、铁头金 */
const KIND_BEAM: Record<TowerKind, string> = {
  shen: 'rgba(123,240,208,0.85)',
  aruo: 'rgba(124,196,255,0.8)',
  tietou: 'rgba(232,193,112,0.8)',
}
/** 建塔预览用的参考射程（地图单位） */
const PREVIEW_RANGE = 92

function hit(n: { x: number; y: number; w: number; h: number }, x: number, y: number) {
  return x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h
}

export function createTdScene(
  p: any,
  r: Renderer,
  s: number,
  audio: Audio,
  assets: Assets,
  waves: TdWaveItem[],
  mapIndex = 0,
) {
  const W = p.width
  const H = p.height
  const map = MAPS[Math.max(0, Math.min(MAPS.length - 1, mapIndex))]
  let state: TdState = createTd(map)

  let phase: 'place' | 'run' | 'over' = 'place'
  let pickedSlot = -1
  /** 已选中的塔位：先看射程与升级价，点升级按钮才花灵石 */
  let selectedSlot = -1
  let shopOpen = false
  let toastText = ''
  let toastLife = 0
  /** 本局累计秒数：驱动符文旋转、路径流光与进场动画 */
  let clock = 0

  const floats: { x: number; y: number; t: number; max: number; text: string; color: string }[] = []
  /** 支援射线，短暂显示以表达“远处呼应” */
  const beams: {
    x1: number
    y1: number
    x2: number
    y2: number
    t: number
    max: number
    color: string
    dash: boolean
  }[] = []
  /** 敌人出生时间与受击闪白，按 id 记录 */
  const seen = new Map<string, number>()
  const flash = new Map<string, number>()
  const deaths: { x: number; y: number; t: number; boss: boolean }[] = []
  const shake = new Shaker()
  let gateFlash = 0
  let bannerText = ''
  let bannerSub = ''
  let bannerLife = 0
  let lastWave = -1
  let overAt = 0
  let choiceAt = 0
  let hadPending = false
  /** 连斩：短时间内的连续击杀，给额外灵石，鼓励把塔摆成一条链 */
  let combo = 0
  let comboT = 0
  /** 神通爆发的表现计时与命中点快照 */
  let ultFx = 0
  let ultCenters: { x: number; y: number }[] = []
  /** 撤退确认：避免误触把一局直接丢掉 */
  let confirmExit = false
  let confirmAt = 0
  /** 共鸣教学只提示一次 */
  let hintShown = false

  /** 场地里的浮尘：让静态背景有空气感 */
  const motes = Array.from({ length: 28 }, (_, i) => ({
    x: Renderer.rand(i * 5.31),
    y: Renderer.rand(i * 9.17),
    r: 0.6 + Renderer.rand(i * 3.71) * 1.2,
    ph: Renderer.rand(i * 7.13) * Math.PI * 2,
    speed: 0.25 + Renderer.rand(i * 11.9) * 0.5,
  }))

  let onExit: ((win: boolean) => void) | null = null
  let onAbort: (() => void) | null = null

  const root = node({ dir: 'column' })
  const topBar = node({ dir: 'row', h: 48 * s, pad: [0, 16 * s], align: 'center', gap: 10 * s })
  const gateCell = node({ grow: 1, h: 30 * s })
  const goldCell = node({ w: 92 * s, h: 30 * s })
  const startBtn = node({ w: 84 * s, h: 34 * s })
  topBar.children = [gateCell, goldCell, startBtn]

  const field = node({ grow: 1 })
  const bottom = node({ dir: 'row', h: 88 * s, pad: [0, 14 * s], align: 'center', gap: 8 * s })
  const pickCells: LayoutNode[] = []
  for (let i = 0; i < 3; i++) {
    const c = node({ grow: 1, h: 68 * s })
    pickCells.push(c)
    bottom.children = [...(bottom.children ?? []), c]
  }
  root.children = [topBar, field, bottom]
  // 刘海屏：顶栏和底栏都要让出安全区，否则防线血量会被状态栏挡住
  const insTop = p.safeTop || 0
  const insBottom = p.safeBottom || 0
  layout(root, 0, insTop, W, H - insTop - insBottom)

  /**
   * 地图路径与塔位按整屏高度设计，实际场地要扣掉顶栏和塔选择栏，
   * 所以按场地高度等比缩放并上下居中，避免防线和后半段路径跑到屏幕外。
   */
  let mapMinY = 0
  let mapMaxY = 1
  let mapTop = 0
  let mapKy = 1
  /** 路径分段长度，用于沿路径流动的光点 */
  const segLen: number[] = []
  let pathTotal = 1

  function fitMap() {
    const ys = state.map.path.concat(state.map.slots).map((pt) => pt.y)
    mapMinY = Math.min(...ys)
    mapMaxY = Math.max(...ys)
    const span = Math.max(1, mapMaxY - mapMinY)
    mapKy = Math.min(s, (field.h - 44 * s) / span)
    mapTop = field.y + (field.h - span * mapKy) / 2

    segLen.length = 0
    pathTotal = 0
    for (let i = 0; i < state.map.path.length - 1; i++) {
      const a = state.map.path[i]
      const b = state.map.path[i + 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      segLen.push(len)
      pathTotal += len
    }
  }

  function mapY(py: number) {
    return mapTop + (py - mapMinY) * mapKy
  }

  /** 路径上按弧长取点，返回屏幕坐标 */
  function pathPoint(dist: number): { x: number; y: number } {
    let rem = ((dist % pathTotal) + pathTotal) % pathTotal
    for (let i = 0; i < segLen.length; i++) {
      if (rem <= segLen[i]) {
        const a = state.map.path[i]
        const b = state.map.path[i + 1]
        const t = segLen[i] > 0 ? rem / segLen[i] : 0
        return { x: (a.x + (b.x - a.x) * t) * s, y: mapY(a.y + (b.y - a.y) * t) }
      }
      rem -= segLen[i]
    }
    const p = state.map.path[state.map.path.length - 1]
    return { x: p.x * s, y: mapY(p.y) }
  }

  fitMap()

  function toast(t: string) {
    toastText = t
    toastLife = 1.8
  }

  let waveList = waves

  function setWaves(list: TdWaveItem[]) {
    waveList = list
  }

  function setPower(mul: number) {
    state.powerMul = Math.max(0.6, mul)
  }

  /** 每次进入关卡都要重开一局：否则上一局的结算状态会让这一局开局即结算 */
  function reset() {
    const keepPower = state.powerMul
    state = createTd(map)
    state.powerMul = keepPower
    phase = 'place'
    pickedSlot = -1
    selectedSlot = -1
    combo = 0
    comboT = 0
    shopOpen = false
    toastText = ''
    toastLife = 0
    floats.length = 0
    beams.length = 0
    seen.clear()
    flash.clear()
    deaths.length = 0
    bannerText = ''
    bannerLife = 0
    lastWave = -1
    gateFlash = 0
    clock = 0
    hadPending = false
    ultFx = 0
    ultCenters = []
    confirmExit = false
    hintShown = false
    fitMap()
  }

  function setup(cb: (win: boolean) => void, abort?: () => void) {
    reset()
    onExit = cb
    onAbort = abort ?? null
  }

  function tapped(x: number, y: number) {
    // 撤退确认优先：两个按钮，点空白视为取消
    if (confirmExit) {
      const rc = confirmRects()
      if (hit(rc.yes, x, y)) {
        confirmExit = false
        onAbort?.()
      } else {
        if (hit(rc.no, x, y)) audio.play('tap', 0.5)
        confirmExit = false
      }
      return
    }

    // 三选一优先拦截
    if (state.pending) {
      const rects = choiceRects()
      for (let i = 0; i < rects.length; i++) {
        const rc = rects[i]
        if (x >= rc.x && x <= rc.x + rc.w && y >= rc.y && y <= rc.y + rc.h) {
          applyRelic(state, state.pending[i])
          state.pending = null
          audio.play('win', 0.72)
          p.vibrate(16)
          return
        }
      }
      return
    }

    if (shopOpen) {
      const items = shopRects()
      for (let i = 0; i < items.length; i++) {
        const rc = items[i]
        if (x >= rc.x && x <= rc.x + rc.w && y >= rc.y && y <= rc.y + rc.h) {
          const item = SHOP_ITEMS[i]
          if (buyShop(state, item)) {
            audio.play('shield', 0.7)
            p.vibrate(10)
          } else {
            toast('灵石不够')
          }
          return
        }
      }
      shopOpen = false
      return
    }

    if (phase === 'over') {
      onExit?.(state.win)
      return
    }
    // 神通按钮：能量满了才放得出去，没满给出剩余百分比
    if (phase === 'run' && hit(ultRect(), x, y)) {
      const out = castUltimate(state)
      if (!out) {
        toast(`神通未满 ${Math.floor(state.energy)}%`)
        return
      }
      ultFx = 0.6
      ultCenters = out.hits.map((h) => ({ x: h.x * s, y: mapY(h.y) }))
      for (const h of out.hits) {
        if (floats.length >= 80) break
        floats.push({
          x: h.x * s,
          y: mapY(h.y) - 16 * s,
          t: 0.8,
          max: 0.8,
          text: `-${h.dmg}`,
          color: THEME.ling.bright,
        })
      }
      for (const d of out.deaths) deaths.push({ x: d.x * s, y: mapY(d.y), t: 0.5, boss: d.boss })
      shake.kick(6 * s, 0.36)
      audio.play('win', 0.9)
      p.vibrate(24)
      return
    }
    if (hit(goldCell, x, y) && phase === 'run') {
      shopOpen = true
      audio.play('tap', 0.5)
      return
    }
    // 开始按钮：至少部署一位伙伴才能进入战斗，否则防线无人守护
    if (phase === 'place' && hit(startBtn, x, y)) {
      if (state.towers.length === 0) {
        toast('先点塔位部署一位伙伴，再开战')
        audio.play('hit', 0.5)
        return
      }
      phase = 'run'
      lastWave = -1
      // 开战后清掉布阵选择，避免部署提示一直挂在战场上
      pickedSlot = -1
      selectedSlot = -1
      audio.play('tap', 0.6)
      p.vibrate(10)
      return
    }
    // 开战后同一位置变成撤退（二次确认，不直接结算）
    if (phase === 'run' && hit(startBtn, x, y)) {
      confirmExit = true
      confirmAt = clock
      audio.play('tap', 0.5)
      return
    }
    // 底部塔选择
    if (pickedSlot >= 0) {
      for (let i = 0; i < pickCells.length; i++) {
        if (!hit(pickCells[i], x, y)) continue
        const kind = KIND_ORDER[i]
        const beforeLinks = resonancePairs(state).length
        if (buildTower(state, pickedSlot, kind, TOWER_COST[kind])) {
          audio.play('shield', 0.7)
          p.vibrate(12)
          selectedSlot = pickedSlot
          const sl = state.map.slots[pickedSlot]
          const gained = resonancePairs(state).length - beforeLinks
          floats.push({
            x: sl.x * s,
            y: mapY(sl.y) - 26 * s,
            t: 0.9,
            max: 0.9,
            text: gained > 0 ? `共鸣 +${gained}` : '布阵',
            color: gained > 0 ? THEME.text.gold : THEME.ling.bright,
          })
          if (gained > 0) {
            audio.play('win', 0.55)
            p.vibrate(14)
          } else if (!hintShown && state.towers.length >= 2) {
            // 只教一次：新玩家很容易全堆同一种塔，共鸣机制就完全感受不到
            hintShown = true
            toast('灵与械相邻布阵可共鸣增伤，别只堆同一种单位')
          }
          pickedSlot = -1
        } else {
          toast(state.gold < TOWER_COST[kind] ? '灵石不够' : '这里已经有阵了')
        }
        return
      }
    }
    // 已选中的塔：升级按钮优先，避免误触直接花掉灵石
    if (selectedSlot >= 0) {
      const rc = upgradeRect(selectedSlot)
      if (hit(rc, x, y)) {
        const tower = state.towers.find((t) => t.slot === selectedSlot)
        if (!tower) {
          selectedSlot = -1
          return
        }
        const cost = 50 * tower.level
        if (upgradeTower(state, selectedSlot, cost)) {
          audio.play('win', 0.6)
          p.vibrate(10)
          const sl = state.map.slots[selectedSlot]
          floats.push({
            x: sl.x * s,
            y: mapY(sl.y) - 20 * s,
            t: 0.8,
            max: 0.8,
            text: `Lv${tower.level}`,
            color: THEME.text.gold,
          })
        } else {
          toast(tower.level >= 5 ? '已至极致' : '灵石不够')
        }
        return
      }
    }

    // 场地上：点塔位。空位进入建造选择，已有塔先选中看射程
    for (let i = 0; i < state.map.slots.length; i++) {
      const sl = state.map.slots[i]
      if (Math.hypot(sl.x * s - x, mapY(sl.y) - y) > 26 * s) continue
      const tower = state.towers.find((t) => t.slot === i)
      if (tower) {
        selectedSlot = selectedSlot === i ? -1 : i
        pickedSlot = -1
      } else {
        pickedSlot = pickedSlot === i ? -1 : i
        selectedSlot = -1
      }
      audio.play('tap', 0.45)
      return
    }
    pickedSlot = -1
    selectedSlot = -1
  }

  function tick(dt: number) {
    const dtSec = dt / 1000
    clock += dtSec
    shake.tick(dtSec)
    if (toastLife > 0) toastLife -= dtSec
    if (bannerLife > 0) bannerLife -= dtSec
    if (ultFx > 0) ultFx = Math.max(0, ultFx - dtSec)
    if (gateFlash > 0) gateFlash = Math.max(0, gateFlash - dtSec)
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].t -= dtSec
      if (floats[i].t <= 0) floats.splice(i, 1)
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].t -= dtSec
      if (beams[i].t <= 0) beams.splice(i, 1)
    }
    for (let i = deaths.length - 1; i >= 0; i--) {
      deaths[i].t -= dtSec
      if (deaths[i].t <= 0) deaths.splice(i, 1)
    }
    for (const [id, v] of flash) {
      const nv = v - dtSec
      if (nv <= 0) flash.delete(id)
      else flash.set(id, nv)
    }

    if (phase !== 'run') return

    // 波次横幅：换波时从顶部滑入
    if (state.waveIndex !== lastWave) {
      lastWave = state.waveIndex
      const w = waveList[state.waveIndex]
      bannerText = `${ACT_LABELS[Math.min(ACT_LABELS.length - 1, mapIndex)]} · 第 ${state.waveIndex + 1} 波`
      bannerSub = w ? `${w.name}${w.boss ? ' · 首领' : ''}` : ''
      bannerLife = 1.7
    }

    const res = tickTd(state, dtSec, waveList)
    if (state.enemies.length === 0) seen.clear()
    for (const h of res.hits) {
      flash.set(h.id ?? '', 0.16)
      if (floats.length < 70) {
        floats.push({
          x: h.x * s,
          y: mapY(h.y) - 14 * s,
          t: 0.72,
          max: 0.72,
          text: `-${h.dmg}`,
          color: h.splash ? THEME.xie.bright : THEME.state.hp,
        })
      }
      // 每发都画一条弹道：玩家能看懂是哪个塔在打谁
      if (beams.length < 48) {
        const life = h.support ? 0.22 : 0.14
        beams.push({
          x1: h.from.x * s,
          y1: mapY(h.from.y),
          x2: h.x * s,
          y2: mapY(h.y),
          t: life,
          max: life,
          color: h.support ? 'rgba(123,240,208,0.7)' : KIND_BEAM[h.kind],
          dash: h.support,
        })
      }
    }
    for (const d of res.deaths) {
      deaths.push({ x: d.x * s, y: mapY(d.y), t: 0.45, boss: d.boss })
      if (d.boss) shake.kick(5 * s, 0.32)
    }
    if (deaths.length > 24) deaths.splice(0, deaths.length - 24)

    // 连斩：2.2 秒内继续击杀就算一串，串越长灵石越多
    if (res.killed > 0) {
      combo += res.killed
      comboT = 2.2
      if (combo >= 3) {
        const bonus = Math.min(30, Math.round(combo * 1.1))
        state.gold += bonus
        const last = res.deaths[res.deaths.length - 1]
        if (last && floats.length < 76) {
          floats.push({
            x: last.x * s,
            y: mapY(last.y) - 30 * s,
            t: 0.95,
            max: 0.95,
            text: `连斩 ×${combo}  +${bonus}`,
            color: THEME.text.gold,
          })
        }
      }
    }
    if (comboT > 0) {
      comboT -= dtSec
      if (comboT <= 0) combo = 0
    }
    if (res.leaked > 0) {
      combo = 0
      comboT = 0
      audio.play('hit', 0.7)
      p.vibrate(16)
      shake.kick(4 * s, 0.24)
      gateFlash = 0.35
    }
    if (state.pending && !hadPending) choiceAt = clock
    hadPending = !!state.pending
    if (state.over) {
      phase = 'over'
      overAt = clock
      audio.play(state.win ? 'win' : 'lose', 0.85)
    }
  }

  /** 神通按钮：压在战场左下角——右侧塔位密集，放左边不会挡住塔位点击 */
  function ultRect() {
    const size = 56 * s
    return { x: 14 * s, y: field.y + field.h - size - 12 * s, w: size, h: size }
  }

  function confirmRects() {
    const w = 118 * s
    const h = 40 * s
    const cy = H / 2 + 42 * s
    return {
      no: { x: W / 2 - w - 6 * s, y: cy, w, h },
      yes: { x: W / 2 + 6 * s, y: cy, w, h },
    }
  }

  /** 选中塔上方的升级按钮 */
  function upgradeRect(slot: number) {
    const sl = state.map.slots[slot]
    const w = 84 * s
    const h = 24 * s
    return { x: sl.x * s - w / 2, y: mapY(sl.y) - 44 * s, w, h }
  }

  /** 射程圈：地图纵向被压扁，所以画成离心率匹配的椭圆 */
  function drawRangeRing(cx: number, cy: number, rangeMap: number, color: string) {
    const ctx = r.ctx
    const ky = mapKy / Math.max(0.001, s)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, ky)
    ctx.beginPath()
    ctx.arc(0, 0, Math.max(2, rangeMap * s), 0, Math.PI * 2)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2 * s
    ctx.setLineDash([4 * s, 6 * s])
    ctx.stroke()
    ctx.restore()
  }

  function choiceRects() {
    const w = 280 * s
    const h = 96 * s
    const gap = 12 * s
    const total = h * 3 + gap * 2
    const top = H / 2 - total / 2
    return Array.from({ length: 3 }, (_, i) => ({
      x: W / 2 - w / 2,
      y: top + i * (h + gap),
      w,
      h,
    }))
  }

  function shopRects() {
    const w = 288 * s
    const h = 66 * s
    const gap = 10 * s
    const total = h * SHOP_ITEMS.length + gap * (SHOP_ITEMS.length - 1)
    const top = H / 2 - total / 2 + 10 * s
    return SHOP_ITEMS.map((_, i) => ({
      x: W / 2 - w / 2,
      y: top + i * (h + gap),
      w,
      h,
    }))
  }

  function drawChoice() {
    if (!state.pending) return
    const ctx = r.ctx
    const ea = clamp01((clock - choiceAt) / 0.22)
    const k = 0.92 + 0.08 * ease.outBack(ea)
    r.rect(0, 0, W, H, 'rgba(8,10,14,0.88)')
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(k, k)
    ctx.translate(-W / 2, -H / 2)

    r.text('择一门传承', W / 2, H / 2 - 204 * s, {
      size: 20 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(`第 ${state.waveIndex} 波已破 · 选一项立即生效`, W / 2, H / 2 - 178 * s, {
      size: 11 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })

    const rects = choiceRects()
    state.pending.forEach((rel, i) => {
      const rc = rects[i]
      const held = press.holding(rc)
      const tone: Tone = rel.kind === 'gold' || rel.kind === 'instant' ? 'gold' : rel.kind === 'gate' ? 'ling' : 'xie'
      panel(r, rc.x, rc.y, rc.w, rc.h, 14 * s, {
        fill: held ? 'rgba(32,42,50,1)' : THEME.bg.surface,
        accent: tone,
        stroke: rgba(tone === 'gold' ? THEME.text.gold : tone === 'ling' ? THEME.ling.base : THEME.xie.base, held ? 0.5 : 0.22),
      })
      icon(r, rel.kind === 'gate' ? 'gate' : rel.kind === 'speed' ? 'star' : 'spark', rc.x + 32 * s, rc.y + rc.h / 2, 17 * s, tone === 'gold' ? THEME.text.gold : tone === 'ling' ? THEME.ling.bright : THEME.xie.bright, 1.5)
      r.text(rel.name, rc.x + 54 * s, rc.y + 36 * s, {
        size: 16 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(rel.desc, rc.x + 54 * s, rc.y + 62 * s, {
        size: 11.5 * s,
        color: THEME.text.gold,
        baseline: 'middle',
        maxWidth: rc.w - 84 * s,
      })
      r.text('选择 ›', rc.x + rc.w - 18 * s, rc.y + rc.h / 2, {
        size: 11 * s,
        color: held ? THEME.ling.bright : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    })
    ctx.restore()
  }

  function drawShop() {
    if (!shopOpen) return
    r.rect(0, 0, W, H, 'rgba(8,10,14,0.88)')
    r.text('淬炼阵法', W / 2, H / 2 - 194 * s, {
      size: 19 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(`灵石 ${state.gold}`, W / 2, H / 2 - 168 * s, {
      size: 12 * s,
      color: THEME.text.gold,
      align: 'center',
      baseline: 'middle',
    })
    const rects = shopRects()
    SHOP_ITEMS.forEach((item, i) => {
      const rc = rects[i]
      const cost = shopCost(state, item)
      const afford = state.gold >= cost
      const held = press.holding(rc)
      panel(r, rc.x, rc.y, rc.w, rc.h, 12 * s, {
        fill: held && afford ? 'rgba(32,42,50,1)' : THEME.bg.surface,
        stroke: afford ? 'rgba(74,158,232,0.24)' : undefined,
      })
      icon(r, 'gear', rc.x + 26 * s, rc.y + rc.h / 2, 14 * s, afford ? THEME.xie.bright : THEME.text.muted, 1.4)
      r.text(item.name, rc.x + 46 * s, rc.y + 26 * s, {
        size: 14 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(item.desc, rc.x + 46 * s, rc.y + 46 * s, {
        size: 10.5 * s,
        color: THEME.text.secondary,
        baseline: 'middle',
      })
      chip(r, rc.x + rc.w - 74 * s, rc.y + rc.h / 2 - 10 * s, 62 * s, 20 * s, `${cost} 灵石`, afford ? THEME.text.gold : THEME.text.muted, 10 * s)
    })
    r.text('点击空白处关闭', W / 2, H / 2 + 194 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })
  }

  /** 灵械共鸣：异派塔之间拉出一条牵引光弧，中间有灵光往来 */
  function drawResonance() {
    const pairs = resonancePairs(state)
    const ctx = r.ctx
    for (const pr of pairs) {
      const a = state.map.slots[pr.a]
      const b = state.map.slots[pr.b]
      if (!a || !b) continue
      const ax = a.x * s
      const ay = mapY(a.y)
      const bx = b.x * s
      const by = mapY(b.y)
      const mx = (ax + bx) / 2
      const my = (ay + by) / 2 - 20 * s
      const pulse = 0.5 + 0.5 * Math.sin(clock * 3.1 + pr.a * 0.9)
      ctx.save()
      ctx.strokeStyle = `rgba(150,230,214,${(0.13 + pulse * 0.17).toFixed(3)})`
      ctx.lineWidth = (0.9 + pulse * 0.9) * s
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.quadraticCurveTo(mx, my, bx, by)
      ctx.stroke()
      // 一颗灵光沿弧往来，表示两条气息在互相牵引
      const t = (clock * 0.6 + pr.a * 0.23) % 1
      const u = 1 - t
      const qx = u * u * ax + 2 * u * t * mx + t * t * bx
      const qy = u * u * ay + 2 * u * t * my + t * t * by
      r.circle(qx, qy, (1.4 + pulse * 0.7) * s, 'rgba(226,255,248,0.8)')
      ctx.restore()
    }
  }

  function drawUltimateButton() {
    const rc = ultRect()
    const cx = rc.x + rc.w / 2
    const cy = rc.y + rc.h / 2
    const rad = rc.w / 2
    const ratio = clamp01(state.energy / ULT_COST)
    const ready = ultimateReady(state)
    const pulse = 0.5 + 0.5 * Math.sin(clock * (ready ? 5.4 : 2.2))
    const ctx = r.ctx

    r.circle(cx, cy, rad, ready ? 'rgba(79,209,176,0.16)' : 'rgba(14,19,25,0.78)')
    if (ready) r.circle(cx, cy, rad * (0.6 + pulse * 0.1), 'rgba(79,209,176,0.2)')
    ctx.save()
    ctx.lineCap = 'round'
    ctx.strokeStyle = ready
      ? `rgba(140,248,222,${(0.65 + pulse * 0.35).toFixed(3)})`
      : 'rgba(123,240,208,0.55)'
    ctx.lineWidth = 3 * s
    ctx.beginPath()
    ctx.arc(cx, cy, rad - 2.5 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio)
    ctx.stroke()
    ctx.restore()
    ring(r, cx, cy, rad, ready ? `rgba(123,240,208,${(0.35 + pulse * 0.45).toFixed(3)})` : 'rgba(255,255,255,0.12)', 1 * s)
    icon(r, 'spark', cx, cy - 6 * s, 15 * s, ready ? THEME.ling.bright : 'rgba(150,180,185,0.55)', 1.6)
    r.text(ready ? '天倾' : `${Math.floor(state.energy)}%`, cx, cy + 14 * s, {
      size: 9.5 * s,
      color: ready ? THEME.text.gold : THEME.text.muted,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
  }

  /** 天倾演出：全屏青光一拍，再在每个敌人处扩散冲击波 */
  function drawUltFx() {
    if (ultFx <= 0) return
    const k = 1 - ultFx / 0.6
    const a = (1 - k) * 0.75
    const ctx = r.ctx
    ctx.save()
    ctx.globalAlpha = a * 0.55
    const g = ctx.createLinearGradient(0, field.y, 0, field.y + field.h)
    g.addColorStop(0, 'rgba(160,255,238,0.5)')
    g.addColorStop(0.5, 'rgba(79,209,176,0.18)')
    g.addColorStop(1, 'rgba(74,158,232,0.4)')
    ctx.fillStyle = g
    ctx.fillRect(0, field.y, W, field.h)
    ctx.restore()
    for (const c of ultCenters) {
      ring(r, c.x, c.y, (8 + k * 46) * s, `rgba(210,255,246,${a.toFixed(3)})`, (2.4 - k * 1.6) * s)
      ring(r, c.x, c.y, (4 + k * 26) * s, `rgba(123,240,208,${(a * 0.7).toFixed(3)})`, 1.4 * s)
    }
  }

  function drawConfirm() {
    if (!confirmExit) return
    const ctx = r.ctx
    const ea = clamp01((clock - confirmAt) / 0.18)
    const k = 0.92 + 0.08 * ease.outBack(ea)
    r.rect(0, 0, W, H, 'rgba(8,10,14,0.86)')
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(k, k)
    ctx.translate(-W / 2, -H / 2)
    const cardW = 280 * s
    const cardH = 180 * s
    const cx = W / 2 - cardW / 2
    const cy = H / 2 - cardH / 2
    panel(r, cx, cy, cardW, cardH, 16 * s, { stroke: 'rgba(232,193,112,0.28)' })
    r.text('结束当前关卡？', W / 2, cy + 40 * s, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text('本局进度不结算，也不发奖励', W / 2, cy + 66 * s, {
      size: 11 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })
    r.text(`已守 ${state.waveIndex + 1}/${waveList.length} 波 · 击杀 ${state.killed}`, W / 2, cy + 92 * s, {
      size: 11 * s,
      color: THEME.text.secondary,
      align: 'center',
      baseline: 'middle',
    })
    const rc = confirmRects()
    button(r, rc.no.x, rc.no.y, rc.no.w, rc.no.h, '继续守', {
      ghost: true,
      size: 13 * s,
      pressed: press.holding(rc.no),
    })
    button(r, rc.yes.x, rc.yes.y, rc.yes.w, rc.yes.h, '确认撤退', {
      tone: 'danger',
      size: 13 * s,
      pressed: press.holding(rc.yes),
    })
    ctx.restore()
  }

  function drawField() {
    const ctx = r.ctx
    const f = field

    // 背景
    const bg = assets.get(state.map.bg)
    if (bg && bg.width > 0) {
      const bs = Math.max(f.w / bg.width, f.h / bg.height)
      ctx.save()
      ctx.globalAlpha = 0.42
      ctx.drawImage(bg, f.x + (f.w - bg.width * bs) / 2, f.y + (f.h - bg.height * bs) / 2, bg.width * bs, bg.height * bs)
      ctx.restore()
      ctx.fillStyle = 'rgba(11,14,19,0.55)'
      ctx.fillRect(f.x, f.y, f.w, f.h)
    }

    // 暗角：把视线收到屏幕中央的战场
    const vg = ctx.createRadialGradient(f.x + f.w / 2, f.y + f.h * 0.45, Math.min(f.w, f.h) * 0.12, f.x + f.w / 2, f.y + f.h * 0.45, Math.max(f.w, f.h) * 0.78)
    vg.addColorStop(0, 'rgba(11,14,19,0)')
    vg.addColorStop(1, 'rgba(11,14,19,0.72)')
    ctx.fillStyle = vg
    ctx.fillRect(f.x, f.y, f.w, f.h)

    // 浮尘：一层几乎看不清的微粒，让背景不“死”
    for (const m of motes) {
      const mx = f.x + m.x * f.w + Math.cos(clock * m.speed * 0.7 + m.ph) * 5 * s
      const my = f.y + m.y * f.h + Math.sin(clock * m.speed + m.ph) * 7 * s
      const a = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(clock * 1.6 + m.ph))
      r.circle(mx, my, m.r * s, `rgba(190,220,235,${a.toFixed(3)})`)
    }

    // 路径：外发光 + 内芯，再叠一层沿路径流动的光点
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(130,160,180,0.055)'
    ctx.lineWidth = 20 * s
    ctx.beginPath()
    ctx.moveTo(state.map.path[0].x * s, mapY(state.map.path[0].y))
    for (let i = 1; i < state.map.path.length; i++) ctx.lineTo(state.map.path[i].x * s, mapY(state.map.path[i].y))
    ctx.stroke()
    // 中心虚线：像一条引灵轨迹，比整条灰色路面轻
    ctx.strokeStyle = 'rgba(123,240,208,0.12)'
    ctx.lineWidth = 1.2 * s
    ctx.setLineDash([2 * s, 12 * s])
    ctx.stroke()
    ctx.restore()

    // 流光点：告诉玩家敌人会往哪走
    const dotCount = 14
    for (let i = 0; i < dotCount; i++) {
      const pt = pathPoint((clock * 24 + (i * pathTotal) / dotCount) % pathTotal)
      const a = 0.10 + 0.10 * Math.sin(clock * 2 + i)
      r.circle(pt.x, pt.y, 2.2 * s, `rgba(160,215,230,${a.toFixed(3)})`)
    }

    // 共鸣光弧：画在路径之上、塔之下，视线不被挡
    drawResonance()

    // 防线终点：漏怪时闪红
    const end = state.map.path[state.map.path.length - 1]
    const ex = end.x * s
    const ey = mapY(end.y)
    const gateRatio = state.gateHp / Math.max(1, state.gateMax)
    const gf = gateFlash > 0 ? gateFlash / 0.35 : 0
    const gateColor = gateRatio < 0.4 || gf > 0 ? THEME.state.hp : THEME.ling.base
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.4)
    r.circle(ex, ey, (22 + pulse * 4) * s, rgba(gateColor, 0.1 + gf * 0.25))
    ring(r, ex, ey, 16 * s, rgba(gateColor, 0.55 + gf * 0.4), 1.6 * s)
    icon(r, 'gate', ex, ey - 1 * s, 15 * s, gateColor, 1.5)
    r.text('防线', ex, ey + 24 * s, {
      size: 9.5 * s,
      color: rgba(gateColor, 0.9),
      align: 'center',
      baseline: 'middle',
    })

    // 出怪口：一道缓慢旋转的裂隙，告诉玩家敌人从哪进来
    const sp0 = state.map.path[0]
    const spx = sp0.x * s
    const spy = mapY(sp0.y)
    const spawnPulse = 0.5 + 0.5 * Math.sin(clock * 2.6)
    r.circle(spx, spy, (16 + spawnPulse * 3) * s, 'rgba(122,92,232,0.12)')
    ring(r, spx, spy, 13 * s, `rgba(160,130,255,${(0.3 + spawnPulse * 0.3).toFixed(3)})`, 1.4 * s, [3 * s, 4 * s])
    r.circle(spx, spy, 3.5 * s, 'rgba(198,178,255,0.8)')

    // 塔位
    for (let i = 0; i < state.map.slots.length; i++) {
      const sl = state.map.slots[i]
      const tower = state.towers.find((t) => t.slot === i)
      const cx = sl.x * s
      const cy = mapY(sl.y)
      // 选中空位时先看一圈参考射程，再决定摆谁
      if (!tower && pickedSlot === i) drawRangeRing(cx, cy, PREVIEW_RANGE, 'rgba(232,193,112,0.26)')
      if (tower) {
        const lvl = tower.level
        const schoolCol = tower.school === 'ling' ? THEME.ling.bright : THEME.xie.bright
        r.circle(cx, cy, 17 * s, rgba(schoolCol, 0.13))
        ring(r, cx, cy, 13 * s, rgba(schoolCol, 0.5), 1.2 * s)
        r.circle(cx, cy, 10 * s, THEME.bg.surface)
        // 旋转符文环：不同流派不同颜色，一眼看出这条线上是灵还是械
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(clock * (tower.school === 'ling' ? 0.9 : -0.9))
        ctx.strokeStyle = rgba(schoolCol, 0.75)
        ctx.lineWidth = 1.2 * s
        ctx.beginPath()
        for (let q = 0; q < 4; q++) {
          const aq = (q * Math.PI) / 2
          ctx.moveTo(Math.cos(aq) * 7.5 * s, Math.sin(aq) * 7.5 * s)
          ctx.lineTo(Math.cos(aq + 0.5) * 11 * s, Math.sin(aq + 0.5) * 11 * s)
        }
        ctx.stroke()
        ctx.restore()
        // 中心的兵种图标：沈砚剑、阿箬波、铁头齿轮
        icon(r, tower.kind === 'shen' ? 'sword' : tower.kind === 'aruo' ? 'wave' : 'gear', cx, cy, 10 * s, schoolCol, 1.3)
        // 共鸣塔加一圈金色细环，和普通塔区分开
        if (tower.links.length > 0) {
          ring(r, cx, cy, 16 * s, `rgba(232,193,112,${(0.25 + 0.18 * Math.sin(clock * 3)).toFixed(3)})`, 1 * s, [2.5 * s, 3.5 * s])
        }
        for (let k = 0; k < lvl; k++) {
          r.circle(cx - 8 * s + k * 4 * s, cy + 15 * s, 1.4 * s, THEME.text.gold)
        }
      } else {
        const active = pickedSlot === i
        if (active) {
          const p2 = 0.5 + 0.5 * Math.sin(clock * 5)
          ring(r, cx, cy, (90 + p2 * 6) * s, 'rgba(232,193,112,0.18)', 1 * s, [5 * s, 6 * s])
          ring(r, cx, cy, 15 * s, rgba(THEME.text.gold, 0.7), 1.6 * s)
          r.circle(cx, cy, 15 * s, 'rgba(232,193,112,0.12)')
        } else {
          ring(r, cx, cy, 13 * s, 'rgba(255,255,255,0.14)', 1 * s, [3 * s, 4 * s])
        }
        icon(r, 'spark', cx, cy, 9 * s, active ? THEME.text.gold : 'rgba(255,255,255,0.28)', 1.2)
      }
    }

    // 选中已有塔：画射程圈和升级按钮
    if (selectedSlot >= 0) {
      const tower = state.towers.find((t) => t.slot === selectedSlot)
      if (tower) {
        const sl = state.map.slots[selectedSlot]
        drawRangeRing(sl.x * s, mapY(sl.y), tower.range * state.rangeMul, 'rgba(123,240,208,0.34)')
        const rc = upgradeRect(selectedSlot)
        const maxed = tower.level >= 5
        const cost = 50 * tower.level
        const afford = !maxed && state.gold >= cost
        const held = press.holding(rc)
        panel(r, rc.x, rc.y, rc.w, rc.h, rc.h / 2, {
          fill: maxed ? 'rgba(255,255,255,0.05)' : held && afford ? 'rgba(79,209,176,0.28)' : 'rgba(24,34,38,0.94)',
          stroke: maxed ? 'rgba(255,255,255,0.1)' : rgba(THEME.ling.base, afford ? 0.5 : 0.22),
          shadow: false,
          highlight: false,
        })
        r.text(maxed ? 'Lv5 · 极致' : `升级 ${cost}`, rc.x + rc.w / 2, rc.y + rc.h / 2, {
          size: 10.5 * s,
          color: maxed ? THEME.text.muted : afford ? THEME.ling.bright : THEME.text.secondary,
          align: 'center',
          baseline: 'middle',
        })
      }
    }

    // 敌人
    for (const e of state.enemies) {
      const cx = e.x * s
      const cy = mapY(e.y)
      const rad = (e.boss ? 15 : 9) * s
      const born = seen.get(e.id)
      if (born === undefined) seen.set(e.id, clock)
      const grow = ease.outBack(clamp01((clock - (born ?? clock)) / 0.26))
      const rr = rad * (0.55 + 0.45 * grow)
      const body = e.boss ? '#9A6BE0' : e.armor > 0 ? '#C77F54' : e.slow > 0 ? '#5FB2D6' : THEME.xie.base

      // 朝向尾迹：沿当前路段方向拖一串淡影，圆点也有“行军感”
      const pa2 = state.map.path[Math.min(e.seg, state.map.path.length - 2)] ?? state.map.path[0]
      const pb2 = state.map.path[Math.min(e.seg + 1, state.map.path.length - 1)] ?? pa2
      const dl = Math.max(0.001, Math.hypot(pb2.x - pa2.x, pb2.y - pa2.y))
      let ndx = (pb2.x - pa2.x) / dl
      let ndy = ((pb2.y - pa2.y) / dl) * (mapKy / Math.max(0.001, s))
      const nl = Math.max(0.001, Math.hypot(ndx, ndy))
      ndx /= nl
      ndy /= nl
      for (let k2 = 3; k2 >= 1; k2--) {
        r.circle(cx - ndx * rr * 1.5 * k2, cy - ndy * rr * 1.5 * k2, rr * (0.78 - k2 * 0.17), rgba(body, 0.07))
      }

      r.circle(cx, cy, rr * 1.85, rgba(body, 0.09))
      if (e.armor > 0) {
        // 甲壳靶使用硬边六角轮廓，与圆形快靶区分；不依赖额外图片素材。
        ctx.save()
        ctx.beginPath()
        for (let side = 0; side < 6; side++) {
          const angle = (Math.PI / 3) * side - Math.PI / 6
          const px = cx + Math.cos(angle) * (rr + 2.5 * s)
          const py = cy + Math.sin(angle) * (rr + 2.5 * s)
          if (side === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.fillStyle = rgba(body, 0.9)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,211,164,0.9)'
        ctx.lineWidth = 1.5 * s
        ctx.stroke()
        ctx.restore()
      } else {
        // 快速目标用细菱形剪影，方向朝向其前进路线。
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(Math.atan2(ndy, ndx))
        ctx.beginPath()
        ctx.moveTo(rr + 2 * s, 0)
        ctx.lineTo(-rr * 0.55, -rr * 0.72)
        ctx.lineTo(-rr * 0.25, 0)
        ctx.lineTo(-rr * 0.55, rr * 0.72)
        ctx.closePath()
        ctx.fillStyle = rgba(body, 0.88)
        ctx.fill()
        ctx.strokeStyle = rgba(body, 0.66)
        ctx.lineWidth = 1 * s
        ctx.stroke()
        ctx.restore()
      }
      r.circle(cx - rr * 0.2, cy - rr * 0.22, rr * 0.3, 'rgba(255,255,255,0.4)')

      if (e.boss) ring(r, cx, cy, rr + 5 * s, 'rgba(178,123,255,0.55)', 1.4 * s)
      if (e.armor > 0) ring(r, cx, cy, rr + 4 * s, 'rgba(231,157,99,0.82)', 1.5 * s)
      if (e.slow > 0) ring(r, cx, cy, rr + 4 * s, 'rgba(120,200,240,0.6)', 1 * s, [3 * s, 3 * s])

      const fl = flash.get(e.id) ?? 0
      if (fl > 0) {
        r.circle(cx, cy, rr * 1.05, `rgba(255,255,255,${((fl / 0.16) * 0.5).toFixed(3)})`)
      }

      // 血条：满血小怪不画，画面更干净；首领始终显示
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp))
      if (ratio < 0.999 || e.boss) {
        const bw = rad * 2.3
        const hy = cy - rad - 8 * s
        fillRR(ctx, cx - bw / 2, hy, bw, 3.5 * s, 1.75 * s, 'rgba(0,0,0,0.55)')
        const hpColor = e.boss ? '#B27BFF' : e.armor > 0 ? '#E79D63' : ratio < 0.34 ? THEME.state.warning : THEME.state.hp
        fillRR(ctx, cx - bw / 2, hy, Math.max(1.5 * s, bw * ratio), 3.5 * s, 1.75 * s, hpColor)
      }
    }

    // 击杀：扩散环 + 火星
    for (const d of deaths) {
      const k = 1 - d.t / 0.45
      const a = (1 - k) * 0.85
      ring(r, d.x, d.y, (6 + k * 22) * s, `rgba(255,214,160,${a.toFixed(3)})`, (2 - k) * s)
      const n = d.boss ? 7 : 4
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + k * 1.4
        const dist = (4 + k * 20) * s
        r.circle(d.x + Math.cos(ang) * dist, d.y + Math.sin(ang) * dist, (1.6 - k) * s, `rgba(255,200,140,${a.toFixed(3)})`)
      }
    }

    // 弹道：支援是虚线，自家攻击是实线，并在炮口留一点火星
    for (const b of beams) {
      const a = Math.max(0, b.t / b.max)
      ctx.save()
      ctx.globalAlpha = a * 0.85
      ctx.strokeStyle = b.color
      ctx.lineWidth = (b.dash ? 1.4 : 1.8) * s
      if (b.dash) {
        ctx.setLineDash([5 * s, 4 * s])
        ctx.lineDashOffset = -clock * 40
      }
      ctx.beginPath()
      ctx.moveTo(b.x1, b.y1)
      ctx.lineTo(b.x2, b.y2)
      ctx.stroke()
      ctx.restore()
      if (!b.dash) r.circle(b.x1, b.y1, 2.2 * s * a, b.color)
    }

    // 飘字：先弹一下再上浮淡出
    for (const f2 of floats) {
      const k = 1 - f2.t / f2.max
      const pop = k < 0.18 ? 1 + (1 - k / 0.18) * 0.45 : 1
      const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
      ctx.save()
      ctx.globalAlpha = Math.max(0, a)
      r.text(f2.text, f2.x, f2.y - k * 22 * s, {
        size: 12 * s * pop,
        color: f2.color,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      ctx.restore()
    }

    // 塔选择提示 + 共鸣预演：告诉玩家"摆在这里会跟谁连上"
    if (pickedSlot >= 0) {
      const sl = state.map.slots[pickedSlot]
      const px = sl.x * s
      const py = mapY(sl.y)
      r.text('选一位伙伴驻守', px, py - 40 * s, {
        size: 11 * s,
        color: THEME.text.gold,
        align: 'center',
        baseline: 'middle',
      })
      r.text('异派相邻即共鸣', px, py - 27 * s, {
        size: 8.5 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      for (const t of state.towers) {
        const os = state.map.slots[t.slot]
        if (!os) continue
        const dist = Math.hypot(os.x - sl.x, os.y - sl.y)
        if (dist > RESONANCE_RANGE) continue
        const ox = os.x * s
        const oy = mapY(os.y)
        const col = t.school === 'ling' ? THEME.ling.bright : THEME.xie.bright
        ctx.save()
        ctx.strokeStyle = rgba(col, 0.45)
        ctx.lineWidth = 1.2 * s
        ctx.setLineDash([4 * s, 5 * s])
        ctx.lineDashOffset = -clock * 18
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(ox, oy)
        ctx.stroke()
        ctx.restore()
        ring(r, ox, oy, 19 * s, rgba(col, 0.55), 1.2 * s)
      }
    }

    // 共鸣计数：让玩家一眼看到这套摆法连出了几条灵械回路
    const linkCount = resonancePairs(state).length
    if (linkCount > 0) {
      const label = `共鸣 ×${linkCount}`
      const cw2 = r.measure(label, 10 * s, 500) + 22 * s
      chip(r, W - cw2 - 12 * s, f.y + 12 * s, cw2, 20 * s, label, THEME.ling.bright, 10 * s, 'rgba(79,209,176,0.12)')
    }

    // 波次横幅：从顶部滑入，1.7s 后淡出
    if (bannerLife > 0 && phase === 'run') {
      const t = 1 - bannerLife / 1.7
      const inA = clamp01(t / 0.16)
      const outA = clamp01((1 - t) / 0.22)
      const a = Math.min(inA, outA)
      const y = field.y + 22 * s + (1 - ease.outCubic(inA)) * -20 * s
      ctx.save()
      ctx.globalAlpha = a
      const bwid = 240 * s
      panel(r, W / 2 - bwid / 2, y, bwid, 46 * s, 12 * s, {
        fill: 'rgba(18,24,32,0.92)',
        stroke: 'rgba(232,193,112,0.3)',
      })
      r.text(bannerText, W / 2, y + 18 * s, {
        size: 13 * s,
        color: THEME.text.gold,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(`${bannerSub}${bannerSub.includes('重甲') || bannerSub.includes('装甲') || bannerSub.includes('甲壳') ? ' · 灵剑破甲' : bannerSub.includes('迅行') || bannerSub.includes('侦行') ? ' · 缚灵弩减速' : ''}`, W / 2, y + 33 * s, {
        size: 9.5 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
      ctx.restore()
    }

    // 连斩提示：左下角，不挡中间的波次横幅
    if (phase === 'run' && combo >= 3) {
      const a = clamp01(comboT / 0.7)
      const label = `连斩 ×${combo}`
      const tw = r.measure(label, 12 * s, 500) + 30 * s
      const bx = 14 * s
      const byy = f.y + 12 * s
      ctx.save()
      ctx.globalAlpha = a
      panel(r, bx, byy, tw, 26 * s, 13 * s, {
        fill: 'rgba(30,24,15,0.92)',
        stroke: 'rgba(232,193,112,0.42)',
        shadow: false,
        highlight: false,
      })
      icon(r, 'spark', bx + 14 * s, byy + 13 * s, 9 * s, THEME.text.gold, 1.4)
      r.text(label, bx + 26 * s, byy + 13 * s, {
        size: 12 * s,
        color: THEME.text.gold,
        weight: 500,
        baseline: 'middle',
      })
      fillRR(ctx, bx + 12 * s, byy + 21 * s, (tw - 24 * s) * clamp01(comboT / 2.2), 1.5 * s, 0.75, 'rgba(232,193,112,0.55)')
      ctx.restore()
    }

    // 布阵阶段先告诉玩家这一关有多少波、首波是什么
    if (phase === 'place' && waveList.length > 0) {
      const w0 = waveList[0]
      const hasBoss = waveList.some((w) => w.boss)
      const label = `${ACT_LABELS[Math.min(ACT_LABELS.length - 1, mapIndex)]} · 共 ${waveList.length} 波${hasBoss ? ' · 首领' : ''}`
      const sub = w0.mix
        ? `首波 ${w0.count} 只混编 · 注意不同目标特性`
        : `首波 ${w0.name} ×${w0.count}`
      const cw = 216 * s
      const cyy = f.y + 14 * s
      panel(r, W / 2 - cw / 2, cyy, cw, 58 * s, 12 * s, {
        fill: 'rgba(18,24,32,0.9)',
        stroke: 'rgba(232,193,112,0.26)',
        shadow: false,
      })
      r.text(label, W / 2, cyy + 15 * s, {
        size: 12 * s,
        color: THEME.text.gold,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(sub, W / 2, cyy + 30 * s, {
        size: 9.5 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
      // 开局就把满星条件说清楚，否则结算给三星也没人知道是怎么来的
      r.text('满星：防线无损', W / 2, cyy + 44 * s, {
        size: 9 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }
  }

  /** 底栏底色：让塔卡片落在一块实体上，而不是浮在黑底上 */
  function drawBottomBar() {
    const ctx = r.ctx
    const g = ctx.createLinearGradient(0, bottom.y, 0, H)
    g.addColorStop(0, '#121820')
    g.addColorStop(1, THEME.bg.deep)
    ctx.fillStyle = g
    ctx.fillRect(0, bottom.y, W, H - bottom.y)
    r.rect(0, bottom.y, W, 1, 'rgba(255,255,255,0.05)')
  }

  function drawTopBar() {
    const ctx = r.ctx
    const bottom = topBar.y + topBar.h
    const bg = ctx.createLinearGradient(0, 0, 0, bottom)
    bg.addColorStop(0, '#141A22')
    bg.addColorStop(1, THEME.bg.base)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, bottom)
    r.rect(0, bottom, W, 1, 'rgba(255,255,255,0.04)')

    // 防线耐久
    const ratio = Math.max(0, state.gateHp / Math.max(1, state.gateMax))
    const hpColor = ratio < 0.4 ? THEME.state.hp : THEME.ling.base
    r.text(`防线 ${state.gateHp}/${state.gateMax}`, gateCell.x, gateCell.y + 8 * s, {
      size: 12.5 * s,
      color: ratio < 0.4 ? THEME.state.hp : THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    bar(r, gateCell.x, gateCell.y + 17 * s, Math.min(110 * s, gateCell.w), 5 * s, ratio, hpColor)
    // 波次点：已过的波次亮起
    const wcount = waveList.length
    for (let i = 0; i < wcount; i++) {
      const on = i < state.waveIndex
      r.circle(gateCell.x + 122 * s + i * 9 * s, gateCell.y + 19 * s, 2.2 * s, on ? THEME.ling.bright : 'rgba(255,255,255,0.12)')
    }

    // 灵石：开战后点开淬炼商店；布阵阶段也显示，方便规划造塔
    const canShop = phase === 'run'
    const held = canShop && (press.holding(goldCell) || press.flash(goldCell))
    panel(r, goldCell.x, goldCell.y + 2 * s, goldCell.w, 24 * s, 12 * s, {
      fill: held ? 'rgba(232,193,112,0.14)' : 'rgba(255,255,255,0.04)',
      stroke: canShop ? 'rgba(232,193,112,0.22)' : 'rgba(255,255,255,0.06)',
      shadow: false,
      highlight: false,
    })
    icon(r, 'coin', goldCell.x + 13 * s, goldCell.y + 14 * s, 11 * s, canShop ? THEME.text.gold : THEME.text.secondary, 1.4)
    r.text(`${state.gold}`, goldCell.x + goldCell.w - 10 * s, goldCell.y + 14 * s, {
      size: 12 * s,
      color: canShop ? THEME.text.gold : THEME.text.secondary,
      weight: 500,
      align: 'right',
      baseline: 'middle',
    })
    const wave = waveList[state.waveIndex]
    r.text(wave ? `第 ${state.waveIndex + 1}/${waveList.length} 波` : '已清空', goldCell.x + goldCell.w, goldCell.y + 30 * s, {
      size: 9.5 * s,
      color: THEME.text.muted,
      align: 'right',
      baseline: 'middle',
    })

    if (phase === 'place') {
      button(r, startBtn.x, startBtn.y, startBtn.w, startBtn.h, '开战', {
        size: 13 * s,
        pressed: press.holding(startBtn) || press.flash(startBtn),
      })
    } else if (phase === 'run') {
      const held = press.holding(startBtn) || press.flash(startBtn)
      panel(r, startBtn.x, startBtn.y, startBtn.w, startBtn.h, startBtn.h / 2, {
        fill: held ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)',
        stroke: 'rgba(255,255,255,0.1)',
        shadow: false,
        highlight: false,
      })
      r.text('撤退', startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2, {
        size: 11.5 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
    }
  }

  function drawPicker() {
    const picking = pickedSlot >= 0
    for (let i = 0; i < 3; i++) {
      const c = pickCells[i]
      const kind = KIND_ORDER[i]
      const k = TOWER_KINDS[kind]
      const cost = TOWER_COST[kind]
      const afford = state.gold >= cost
      const tone = KIND_TONE[kind]
      const held = press.holding(c) || press.flash(c)
      panel(r, c.x, c.y, c.w, c.h, 11 * s, {
        fill: picking && afford ? 'rgba(24,32,40,1)' : THEME.bg.raised,
        accent: picking ? tone : undefined,
        stroke: picking && afford ? rgba(tone === 'ling' ? THEME.ling.base : tone === 'xie' ? THEME.xie.base : THEME.text.gold, held ? 0.55 : 0.3) : undefined,
        shadow: false,
      })
      const col = afford ? (tone === 'ling' ? THEME.ling.bright : tone === 'xie' ? THEME.xie.bright : THEME.text.gold) : THEME.text.muted
      icon(r, kind === 'shen' ? 'sword' : kind === 'aruo' ? 'wave' : 'gear', c.x + 20 * s, c.y + 22 * s, 13 * s, col, 1.5)
      r.text(k.name, c.x + 34 * s, c.y + 21 * s, {
        size: 12 * s,
        color: afford ? THEME.text.primary : THEME.text.muted,
        weight: 500,
        baseline: 'middle',
      })
      // 流派标签：共鸣只看这个，必须在卡片上写清楚
      r.text(k.school === 'ling' ? '灵' : '械', c.x + c.w - 13 * s, c.y + 21 * s, {
        size: 9 * s,
        color: afford ? rgba(col, 0.9) : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
      chip(r, c.x + 12 * s, c.y + 34 * s, 62 * s, 16 * s, `${cost} 灵石`, afford ? THEME.text.gold : THEME.text.muted, 9 * s)
      r.text(`${TOWER_ROLE[kind]} · ${k.desc}`, c.x + 12 * s, c.y + 58 * s, {
        size: 8 * s,
        color: THEME.text.muted,
        baseline: 'middle',
        maxWidth: c.w - 20 * s,
      })
    }
  }

  /** 五角星：结算评价用，比 icon('star') 的四角闪更"成绩感" */
  function starShape(cx: number, cy: number, rad: number, color: string) {
    const ctx = r.ctx
    ctx.save()
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 === 0 ? rad : rad * 0.44
      const x = cx + Math.cos(a) * rr
      const y = cy + Math.sin(a) * rr
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
  }

  function drawOver() {
    const k = 0.9 + 0.1 * ease.outBack(clamp01((clock - overAt) / 0.32))
    const ctx = r.ctx
    const win = state.win
    const accent = win ? THEME.ling.bright : THEME.state.hp
    const cardW = 280 * s
    const cardH = 272 * s
    const cx = W / 2 - cardW / 2
    const cy = H / 2 - cardH / 2

    r.rect(0, 0, W, H, 'rgba(8,10,14,0.86)')
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(k, k)
    ctx.translate(-W / 2, -H / 2)
    panel(r, cx, cy, cardW, cardH, 18 * s, {
      fill: '#141A22',
      stroke: rgba(win ? THEME.ling.base : THEME.state.hp, 0.32),
    })

    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.2)
    r.circle(W / 2, cy + 54 * s, 26 * s, rgba(win ? THEME.ling.base : THEME.state.hp, 0.1 + pulse * 0.06))
    icon(r, win ? 'check' : 'gate', W / 2, cy + 54 * s, 24 * s, accent, 2)

    r.text(win ? '守 住 了' : '演 练 失 守', W / 2, cy + 100 * s, {
      size: 25 * s,
      color: accent,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(win ? '战线暂稳 · 本段演练完成' : '防线失守 · 调整布阵后再试', W / 2, cy + 128 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })

    // 三星评价：防线无损为满星，鼓励优化布阵
    const stars = !win ? 0 : state.gateHp >= state.gateMax ? 3 : state.gateHp >= Math.ceil(state.gateMax * 0.6) ? 2 : 1
    for (let i = 0; i < 3; i++) {
      const sx2 = W / 2 + (i - 1) * 26 * s
      const on = i < stars
      const pop = on ? 1 + 0.05 * Math.sin(clock * 2.6 + i * 1.1) : 1
      starShape(sx2, cy + 154 * s, 10 * s * pop, on ? THEME.text.gold : 'rgba(255,255,255,0.12)')
    }
    if (win) {
      r.text(stars === 3 ? '防线无损 · 完美守阵' : stars === 2 ? '守住阵线 · 尚可更稳' : '勉力守住 · 险象环生', W / 2, cy + 172 * s, {
        size: 9.5 * s,
        color: stars === 3 ? THEME.text.gold : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }

    // 三项战报
    const stats = [
      { l: '击杀', v: String(state.killed) },
      { l: '波次', v: `${Math.min(state.waveIndex + 1, waveList.length)}/${waveList.length}` },
      { l: '防线', v: `${state.gateHp}/${state.gateMax}` },
    ]
    const colW = (cardW - 32 * s) / 3
    stats.forEach((st, i) => {
      const sx = cx + 16 * s + colW * i + colW / 2
      r.text(st.v, sx, cy + 204 * s, {
        size: 17 * s,
        color: THEME.text.primary,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(st.l, sx, cy + 222 * s, {
        size: 9 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    })

    r.text('点任意处继续旅程', W / 2, cy + 250 * s, {
      size: 10.5 * s,
      color: THEME.text.secondary,
      align: 'center',
      baseline: 'middle',
    })
    ctx.restore()
  }

  function draw() {
    r.clear(THEME.bg.deep)
    const ctx = r.ctx

    ctx.save()
    ctx.translate(shake.x, shake.y)
    drawTopBar()
    drawField()
    drawUltFx()
    drawBottomBar()
    drawPicker()
    if (phase === 'run' && !state.pending) drawUltimateButton()

    if (toastLife > 0) {
      const textW = r.measure(toastText, 11.5 * s, 500)
      const tw = Math.min(W - 48 * s, textW + 36 * s)
      const ty = field.y + field.h - 34 * s
      panel(r, W / 2 - tw / 2, ty, tw, 28 * s, 14 * s, {
        fill: 'rgba(18,24,32,0.94)',
        stroke: 'rgba(255,255,255,0.1)',
        shadow: false,
      })
      r.text(toastText, W / 2, ty + 14 * s, {
        size: 11.5 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
        maxWidth: tw - 20 * s,
      })
    }
    ctx.restore()

    drawChoice()
    drawShop()
    drawConfirm()
    if (phase === 'over') drawOver()
  }

  return {
    draw,
    tick,
    tapped,
    setup,
    reset,
    get state() {
      return state
    },
    setWaves,
    setPower,
    /** 调试/自动化用：暴露按钮位置，便于无头点按验证 */
    get ultRect() {
      return ultRect()
    },
  }
}
