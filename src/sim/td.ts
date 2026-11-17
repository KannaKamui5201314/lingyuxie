import { MAPS, TdWaveItem, applyRelic, buildTower, buyShop, createTd, SHOP_ITEMS, tickTd, upgradeTower } from '../game/td/core'
import { TowerKind } from '../game/td/core'

declare const console: { log(...a: unknown[]): void }

function buildWaves(mul: number): TdWaveItem[] {
  const m = (v: number) => Math.round(v * mul)
  return [
    { name: '杂兵', hp: m(212), speed: 34, count: 6, gap: 1.0 },
    { name: '疾行者', hp: m(174), speed: 54, count: 8, gap: 0.78 },
    { name: '重甲', hp: m(531), speed: 26, count: 4, gap: 1.5 },
    { name: '首领', hp: m(2150), speed: 22, count: 1, gap: 0, boss: true },
  ]
}

const COST: Record<TowerKind, number> = { shen: 80, aruo: 70, tietou: 60 }

function ai(s: ReturnType<typeof createTd>) {
  const built = new Set(s.towers.map((t) => t.slot))
  if (s.towers.length < s.map.slots.length) {
    for (let i = 0; i < s.map.slots.length; i++) {
      if (built.has(i)) continue
      for (const k of ['aruo', 'shen', 'tietou'] as TowerKind[]) {
        if (buildTower(s, i, k, COST[k])) return
      }
    }
  } else {
    for (const item of SHOP_ITEMS) {
      if (buyShop(s, item)) return
    }
    for (const t of s.towers) {
      if (upgradeTower(s, t.slot, 50 * t.level)) return
    }
  }
}

function run(mul: number, mapIndex: number, powerMul: number) {
  const s = createTd(MAPS[mapIndex])
  s.powerMul = powerMul
  const waves = buildWaves(mul)
  let guard = 0
  while (!s.over && guard++ < 40000) {
    if (s.pending) {
      // 模拟“选第一张”，不优化
      applyRelic(s, s.pending[0])
      s.pending = null
    }
    tickTd(s, 1 / 30, waves)
    ai(s)
  }
  return s
}

const N = 30
let total = 0
for (let i = 0; i < 18; i++) {
  const mul = (0.7 + (i / 17) * 2.0) * (i >= 12 ? 0.88 : 1)
  const map = i < 6 ? 0 : i < 12 ? 1 : 2
  let win = 0
  let gate = 0
  for (let k = 0; k < N; k++) {
    const s = run(mul, map, 1 + (i * 14) / 150)
    if (s.win) win++
    gate += s.gateHp
  }
  const rate = (win / N) * 100
  total += rate
  console.log(`第${String(i + 1).padStart(2)}关 ×${mul.toFixed(2)} 图${map}  守成 ${rate.toFixed(0).padStart(3)}%  余血 ${(gate / N).toFixed(1)}/12`)
}
console.log(`\n平均守成率 ${(total / 18).toFixed(1)}%`)
