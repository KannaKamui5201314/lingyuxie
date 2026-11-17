import { Audio } from '../../core/audio'
import { Assets } from '../../core/assets'
import { Renderer } from '../../core/renderer'
import { LayoutNode, layout, node } from '../../core/layout'
import { THEME } from '../../ui/theme'
import {
  MAPS,
  SHOP_ITEMS,
  TOWER_KINDS,
  TdState,
  TdWaveItem,
  TowerKind,
  applyRelic,
  buildTower,
  buyShop,
  createTd,
  shopCost,
  tickTd,
  upgradeTower,
} from './core'

const TOWER_COST: Record<TowerKind, number> = { shen: 80, aruo: 70, tietou: 60 }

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
  const state: TdState = createTd(map)

  let phase: 'place' | 'run' | 'over' = 'place'
  let pickedSlot = -1
  let shopOpen = false
  let toastText = ''
  let toastLife = 0
  const floats: { x: number; y: number; t: number; text: string; color: string }[] = []
  /** 支援射线，短暂显示以表达“远处呼应” */
  const beams: { x1: number; y1: number; x2: number; y2: number; t: number }[] = []
  let onExit: ((win: boolean) => void) | null = null

  const root = node({ dir: 'column' })
  const topBar = node({ dir: 'row', h: 48 * s, pad: [0, 16 * s], align: 'center', gap: 10 * s })
  const gateCell = node({ grow: 1, h: 24 * s })
  const goldCell = node({ w: 92 * s, h: 24 * s })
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
  layout(root, 0, 0, W, H)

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

  function setup(cb: (win: boolean) => void) {
    onExit = cb
  }

  function tapped(x: number, y: number) {
    // 三选一优先拦截
    if (state.pending) {
      const rects = choiceRects()
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i]
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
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
    if (hit(goldCell, x, y) && phase === 'run') {
      shopOpen = true
      audio.play('tap', 0.5)
      return
    }
    // 开始按钮
    if (phase === 'place' && hit(startBtn, x, y)) {
      phase = 'run'
      audio.play('tap', 0.6)
      return
    }
    // 底部塔选择
    if (pickedSlot >= 0) {
      for (let i = 0; i < pickCells.length; i++) {
        if (!hit(pickCells[i], x, y)) continue
        const kind = (['shen', 'aruo', 'tietou'] as TowerKind[])[i]
        if (buildTower(state, pickedSlot, kind, TOWER_COST[kind])) {
          audio.play('shield', 0.7)
          p.vibrate(12)
          pickedSlot = -1
        } else {
          toast(state.gold < TOWER_COST[kind] ? '灵石不够' : '这里已经有阵了')
        }
        return
      }
    }
    // 场地上：点塔位
    for (let i = 0; i < state.map.slots.length; i++) {
      const sl = state.map.slots[i]
      if (Math.hypot(sl.x * s - x, sl.y * s - y) > 26 * s) continue
      const tower = state.towers.find((t) => t.slot === i)
      if (tower) {
        const cost = 50 * tower.level
        if (upgradeTower(state, i, cost)) {
          audio.play('win', 0.6)
          p.vibrate(10)
          floats.push({ x: sl.x * s, y: sl.y * s - 20 * s, t: 0.8, text: `Lv${tower.level}`, color: THEME.text.gold })
        } else {
          toast(tower.level >= 5 ? '已至极致' : '灵石不够')
        }
      } else {
        pickedSlot = i
        audio.play('tap', 0.5)
      }
      return
    }
    pickedSlot = -1
  }

  function tick(dt: number) {
    if (toastLife > 0) toastLife -= dt / 1000
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].t -= dt / 1000
      if (floats[i].t <= 0) floats.splice(i, 1)
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].t -= dt / 1000
      if (beams[i].t <= 0) beams.splice(i, 1)
    }
    if (phase !== 'run') return
    const res = tickTd(state, dt / 1000, waveList)
    for (const h of res.hits) {
      floats.push({ x: h.x * s, y: h.y * s - 14 * s, t: 0.7, text: `-${h.dmg}`, color: h.splash ? THEME.xie.bright : THEME.state.hp })
      if (h.support && h.from) {
        beams.push({ x1: h.from.x * s, y1: h.from.y * s, x2: h.x * s, y2: h.y * s, t: 0.22 })
      }
    }
    if (res.leaked > 0) {
      audio.play('hit', 0.7)
      p.vibrate(16)
    }
    if (state.over) {
      phase = 'over'
      audio.play(state.win ? 'win' : 'lose', 0.85)
    }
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
    r.rect(0, 0, W, H, 'rgba(8,10,14,0.88)')
    r.text('择一门传承', W / 2, H / 2 - 200 * s, {
      size: 20 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(`第 ${state.waveIndex} 波已破 · 选一项立即生效`, W / 2, H / 2 - 174 * s, {
      size: 11 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })
    const rects = choiceRects()
    state.pending.forEach((rel, i) => {
      const rc = rects[i]
      r.roundRect(rc.x, rc.y, rc.w, rc.h, 12 * s, THEME.bg.surface)
      r.text(rel.name, rc.x + 20 * s, rc.y + 30 * s, {
        size: 16 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(rel.desc, rc.x + 20 * s, rc.y + 58 * s, {
        size: 11.5 * s,
        color: THEME.text.gold,
        baseline: 'middle',
      })
      r.text('点击选择 ›', rc.x + rc.w - 18 * s, rc.y + rc.h / 2, {
        size: 11 * s,
        color: THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    })
  }

  function drawShop() {
    if (!shopOpen) return
    r.rect(0, 0, W, H, 'rgba(8,10,14,0.88)')
    r.text('淬炼阵法', W / 2, H / 2 - 190 * s, {
      size: 19 * s,
      color: THEME.text.primary,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
    r.text(`灵石 ${state.gold}`, W / 2, H / 2 - 164 * s, {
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
      r.roundRect(rc.x, rc.y, rc.w, rc.h, 11 * s, THEME.bg.surface)
      r.text(item.name, rc.x + 18 * s, rc.y + 24 * s, {
        size: 14 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(item.desc, rc.x + 18 * s, rc.y + 45 * s, {
        size: 10.5 * s,
        color: THEME.text.secondary,
        baseline: 'middle',
      })
      r.text(`${cost} 灵石`, rc.x + rc.w - 18 * s, rc.y + rc.h / 2, {
        size: 12 * s,
        color: afford ? THEME.text.gold : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    })
    r.text('点击空白处关闭', W / 2, H / 2 + 190 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })
  }

  function drawField(time: number) {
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
      ctx.globalAlpha = 0.55
      ctx.fillStyle = THEME.bg.base
      ctx.fillRect(f.x, f.y, f.w, f.h)
      ctx.globalAlpha = 1
    }

    // 路径
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(120,150,170,0.10)'
    ctx.lineWidth = 22 * s
    ctx.beginPath()
    ctx.moveTo(state.map.path[0].x * s, state.map.path[0].y * s)
    for (let i = 1; i < state.map.path.length; i++) ctx.lineTo(state.map.path[i].x * s, state.map.path[i].y * s)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(160,200,220,0.055)'
    ctx.lineWidth = 17 * s
    ctx.stroke()
    ctx.restore()

    // 终点：山门
    const end = state.map.path[state.map.path.length - 1]
    r.circle(end.x * s, end.y * s, 16 * s, 'rgba(79,209,176,0.22)')
    r.text('山门', end.x * s, end.y * s, {
      size: 10 * s,
      color: THEME.ling.bright,
      align: 'center',
      baseline: 'middle',
    })

    // 塔位
    for (let i = 0; i < state.map.slots.length; i++) {
      const sl = state.map.slots[i]
      const tower = state.towers.find((t) => t.slot === i)
      const cx = sl.x * s
      const cy = sl.y * s
      if (tower) {
        r.circle(cx, cy, 17 * s, 'rgba(79,209,176,0.18)')
        r.circle(cx, cy, 13 * s, THEME.bg.surface)
        r.text(tower.name.slice(0, 1), cx, cy - 2 * s, {
          size: 12 * s,
          color: THEME.ling.bright,
          align: 'center',
          baseline: 'middle',
        })
        r.text(`Lv${tower.level}`, cx, cy + 9 * s, {
          size: 7.5 * s,
          color: THEME.text.gold,
          align: 'center',
          baseline: 'middle',
        })
      } else {
        const active = pickedSlot === i
        r.circle(cx, cy, 15 * s, active ? 'rgba(232,193,112,0.3)' : 'rgba(255,255,255,0.07)')
        r.circle(cx, cy, 15 * s, active ? THEME.text.gold : 'rgba(255,255,255,0.16)')
      }
    }

    // 敌人
    for (const e of state.enemies) {
      const cx = e.x * s
      const cy = e.y * s
      const rad = (e.boss ? 15 : 9) * s
      r.circle(cx, cy, rad, e.boss ? 'rgba(178,123,255,0.9)' : e.slow > 0 ? 'rgba(120,200,240,0.9)' : THEME.xie.base)
      const ratio = Math.max(0, e.hp / e.maxHp)
      const bw = rad * 2
      r.rect(cx - rad, cy - rad - 7 * s, bw, 3 * s, 'rgba(0,0,0,0.55)')
      r.rect(cx - rad, cy - rad - 7 * s, bw * ratio, 3 * s, THEME.state.hp)
    }

    // 支援射线
    for (const b of beams) {
      const a = Math.max(0, b.t / 0.22)
      ctx.save()
      ctx.globalAlpha = a * 0.75
      ctx.strokeStyle = 'rgba(123,240,208,0.9)'
      ctx.lineWidth = 1.4 * s
      ctx.setLineDash([5 * s, 4 * s])
      ctx.beginPath()
      ctx.moveTo(b.x1, b.y1)
      ctx.lineTo(b.x2, b.y2)
      ctx.stroke()
      ctx.restore()
    }

    // 飘字
    for (const f2 of floats) {
      r.text(f2.text, f2.x, f2.y, {
        size: 12 * s,
        color: f2.color,
        align: 'center',
        baseline: 'middle',
      })
    }

    // 塔选择浮层
    if (pickedSlot >= 0) {
      const sl = state.map.slots[pickedSlot]
      r.text('选一位弟子驻守', sl.x * s, sl.y * s - 34 * s, {
        size: 11 * s,
        color: THEME.text.gold,
        align: 'center',
        baseline: 'middle',
      })
    }

    void time
  }

  function draw() {
    r.clear(THEME.bg.base)

    // 顶栏
    const ratio = state.gateHp / state.gateMax
    r.text(`山门 ${state.gateHp}/${state.gateMax}`, gateCell.x, gateCell.y + 12 * s, {
      size: 13 * s,
      color: ratio < 0.4 ? THEME.state.hp : THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    const barW = 110 * s
    r.roundRect(gateCell.x, gateCell.y + 22 * s, barW, 5 * s, 2.5 * s, THEME.bg.raised)
    if (ratio > 0) r.roundRect(gateCell.x, gateCell.y + 22 * s, barW * ratio, 5 * s, 2.5 * s, THEME.ling.base)

    r.text(`灵石 ${state.gold}`, goldCell.x + goldCell.w, goldCell.y + 12 * s, {
      size: 12 * s,
      color: THEME.text.gold,
      align: 'right',
      baseline: 'middle',
    })
    const wave = waveList[state.waveIndex]
    r.text(wave ? `第 ${state.waveIndex + 1}/${waveList.length} 波` : '全部波次已清', goldCell.x + goldCell.w, goldCell.y + 26 * s, {
      size: 10 * s,
      color: THEME.text.muted,
      align: 'right',
      baseline: 'middle',
    })

    if (phase === 'place') {
      r.roundRect(startBtn.x, startBtn.y, startBtn.w, startBtn.h, 8 * s, 'rgba(79,209,176,0.5)')
      r.text('开战', startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2, {
        size: 13 * s,
        color: THEME.ling.bright,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
    }

    drawField(0)

    // 底部塔选择
    const kinds: TowerKind[] = ['shen', 'aruo', 'tietou']
    for (let i = 0; i < 3; i++) {
      const c = pickCells[i]
      const k = TOWER_KINDS[kinds[i]]
      const cost = TOWER_COST[kinds[i]]
      const afford = state.gold >= cost
      r.roundRect(c.x, c.y, c.w, c.h, 9 * s, pickedSlot >= 0 ? THEME.bg.surface : THEME.bg.raised)
      r.text(k.name, c.x + c.w / 2, c.y + 18 * s, {
        size: 12 * s,
        color: afford ? THEME.text.primary : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      r.text(`${cost} 灵石`, c.x + c.w / 2, c.y + 34 * s, {
        size: 10 * s,
        color: afford ? THEME.text.gold : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      r.text(k.desc, c.x + c.w / 2, c.y + 51 * s, {
        size: 8 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }

    if (toastLife > 0) {
      r.text(toastText, W / 2, field.y + field.h - 30 * s, {
        size: 11.5 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
    }

    drawChoice()
    drawShop()

    if (phase === 'over') {
      r.rect(0, 0, W, H, 'rgba(8,10,14,0.86)')
      r.text(state.win ? '守 住 了' : '山 门 失 守', W / 2, H / 2 - 30 * s, {
        size: 30 * s,
        color: state.win ? THEME.ling.bright : THEME.state.hp,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(`击杀 ${state.killed} · 剩余 ${state.gateHp}/${state.gateMax}`, W / 2, H / 2 + 12 * s, {
        size: 12 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
      r.text('点任意处返回', W / 2, H / 2 + 44 * s, {
        size: 11 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }
  }

  return { draw, tick, tapped, setup, state, setWaves, setPower }
}
