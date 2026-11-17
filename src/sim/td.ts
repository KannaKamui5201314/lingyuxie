import { SLOTS, TdWaveItem, applyRelic, buildTower, createTd, tickTd, upgradeTower } from '../game/td/core'
import { TowerKind } from '../game/td/core'

declare const console: { log(...a: unknown[]): void }

export const WAVES: TdWaveItem[] = [
  { name: '青铜机傀', hp: 212, speed: 34, count: 6, gap: 1.0 },
  { name: '游猎机傀', hp: 174, speed: 54, count: 8, gap: 0.78 },
  { name: '重装机傀', hp: 531, speed: 26, count: 4, gap: 1.5 },
  { name: '铸主', hp: 2150, speed: 22, count: 1, gap: 0, boss: true },
]

const COST: Record<TowerKind, number> = { shen: 80, aruo: 70, tietou: 60 }


function ai(s: ReturnType<typeof createTd>) {
  // 优先铺满 5 个位置（真人会拿击杀金币继续建塔），再回头升级
  const built = new Set(s.towers.map((t) => t.slot))
  if (s.towers.length < 5) {
    for (let i = 0; i < SLOTS.length; i++) {
      if (built.has(i)) continue
      const kinds: TowerKind[] = ['aruo', 'shen', 'tietou']
      for (const k of kinds) {
        if (buildTower(s, i, k, COST[k])) return
      }
    }
  } else {
    for (const t of s.towers) {
      if (upgradeTower(s, t.slot, 50 * t.level)) return
    }
  }
}

function run() {
  const s = createTd()
  let guard = 0
  while (!s.over && guard++ < 30000) {
    if (s.pending) {
      applyRelic(s, s.pending[0])
      s.pending = null
    }
    tickTd(s, 1 / 30, WAVES)
    ai(s)
  }
  return s
}

let win = 0
let gate = 0
let killed = 0
let towers = 0
const N = 40
for (let i = 0; i < N; i++) {
  const s = run()
  if (s.win) win++
  gate += s.gateHp
  killed += s.killed
  towers += s.towers.length
}
console.log(
  `守门成功 ${((win / N) * 100).toFixed(0)}%  平均剩余 ${(gate / N).toFixed(1)}/12  击杀 ${(killed / N).toFixed(1)}  塔数 ${(towers / N).toFixed(1)}`,
)
