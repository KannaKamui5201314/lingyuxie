import { MAPS, TowerKind, applyRelic, buildTower, buildWaves, buyShop, createTd, SHOP_ITEMS, tickTd, upgradeTower } from '../game/td/core'

declare const console: { log(...a: unknown[]): void }

const COST: Record<TowerKind, number> = { shen: 80, aruo: 70, tietou: 60 }
const PLANS: Record<string, TowerKind[]> = {
  '同塔速铺': ['aruo', 'aruo', 'aruo', 'aruo', 'aruo', 'aruo', 'aruo'],
  '灵械混编': ['shen', 'tietou', 'aruo', 'shen', 'tietou', 'aruo', 'shen'],
  '减速优先': ['tietou', 'tietou', 'aruo', 'tietou', 'aruo', 'shen', 'tietou'],
}

function seedRandom(seed: number) {
  let state = seed >>> 0
  Math.random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function chooseRelic(s: ReturnType<typeof createTd>) {
  const rank = ['damage', 'speed', 'range', 'slow', 'mixed', 'instant', 'gold', 'gate']
  const selected = s.pending?.slice().sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind))[0]
  if (selected) applyRelic(s, selected)
  s.pending = null
}

function simulate(stage: number, plan: TowerKind[], seed: number) {
  seedRandom(seed)
  const mapIndex = stage < 6 ? 0 : stage < 12 ? 1 : 2
  const s = createTd(MAPS[mapIndex])
  const power = (1 + (stage * 14) / 150) * 1.09 // 两门已学功法 + 一件已造机关
  const multiplier = (0.7 + (stage / 17) * 2.3) * (stage >= 12 ? 0.88 : 1)
  s.powerMul = power
  const theme = stage < 6 ? 'practice' : stage < 12 ? 'machine' : 'insect'
  const waves = buildWaves(multiplier, theme)
  let slot = 0
  let guard = 0

  while (!s.over && guard++ < 50000) {
    if (s.pending) chooseRelic(s)
    tickTd(s, 1 / 30, waves)

    while (slot < Math.min(s.map.slots.length, plan.length) && s.gold >= COST[plan[slot]]) {
      if (buildTower(s, slot, plan[slot], COST[plan[slot]])) slot++
      else break
    }
    if (slot >= Math.min(s.map.slots.length, plan.length)) {
      let bought = false
      for (const item of SHOP_ITEMS) {
        if (buyShop(s, item)) {
          bought = true
          break
        }
      }
      if (!bought) {
        for (const tower of s.towers) {
          if (upgradeTower(s, tower.slot, 50 * tower.level)) break
        }
      }
    }
  }
  return s
}

const TRIALS = 30
for (const [label, plan] of Object.entries(PLANS)) {
  let totalWins = 0
  let stageRates: number[] = []
  for (let stage = 0; stage < 18; stage++) {
    let wins = 0
    let remaining = 0
    for (let trial = 0; trial < TRIALS; trial++) {
      const result = simulate(stage, plan, stage * 1000 + trial + 1)
      if (result.win) wins++
      remaining += result.gateHp
    }
    totalWins += wins
    stageRates.push(Math.round((wins / TRIALS) * 100))
    if (label === '灵械混编') {
      console.log(`第${String(stage + 1).padStart(2)}关 ×${((0.7 + (stage / 17) * 2.3) * (stage >= 12 ? 0.88 : 1)).toFixed(2)} 图${stage < 6 ? 0 : stage < 12 ? 1 : 2}  守成 ${stageRates[stage].toFixed(0).padStart(3)}%  余血 ${(remaining / TRIALS).toFixed(1)}/12`)
    }
  }
  console.log(`${label.padEnd(6)} 全局守成 ${(totalWins / (18 * TRIALS) * 100).toFixed(1)}% · 单关守成 ${stageRates.join('/')}%`)
}
